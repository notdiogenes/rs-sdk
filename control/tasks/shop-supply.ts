import type { ActivityExplanation } from '../activity-explanation-contract';
import { countItems, MAX_SHOP_ACTION_QUANTITY } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { travel, type QuestContext } from './quests/shared';

export type ShopSupply = {
    id: string;
    npc: RegExp;
    /** Pin the exact NPC when merchants share a display name. */
    npcId?: number;
    level?: number;
    tile: readonly [number, number];
    itemId: number;
    /** A stack needs one slot only if the player does not already carry it. */
    stackable?: boolean;
    /** Default shelf count from the merchant inventory, before any sales. */
    baseStock?: number;
    /** NPC shop_delta when it differs from the client default. shop_haggle
     * is not transmitted, unlike shop_sell and shop_buy. */
    shopDelta?: number;
    tolerance?: number;
    /** Some merchants only open a stock row through quest-specific dialogue. */
    open?: (ctx: QuestContext) => Promise<void>;
};

type FailureReason = 'unreachable' | 'shop-unavailable' | 'missing-row' | 'zero-stock' | 'invalid-price' |
    'price-limit' | 'no-space' | 'insufficient-coins' | 'no-effect';

export class ShopSupplyError extends Error {
    constructor(readonly reason: FailureReason, message: string, options?: ErrorOptions) {
        super(message, options);
    }
}

type PurchaseReceipt = {
    requested: number;
    quantity: number;
    acquired: number;
    coinsSpent: number;
    stock: number;
    price: number;
    message: string;
};

export type PurchaseFunding = {
    /** Called with the total balance needed after the shop closes. */
    fund: (targetCoins: number) => Promise<void>;
    /** Leave this much of the carried balance available to the parent goal. */
    reserveCoins?: number;
};

type PurchaseOptions = Partial<PurchaseFunding> & {
    explanation?: ActivityExplanation;
    /** Fund the affordable shelf up to the order and budget before sending a partial purchase. */
    fundFullOrder?: boolean;
    /** Limit the order using the observed unit price. The receipt records the actual spend. */
    budget?: number;
    maxUnitPrice?: number;
    auditFamily?: 'tool' | 'food';
    onPurchase?: (receipt: PurchaseReceipt) => void;
};

const noPurchase: PurchaseReceipt = {
    requested: 0, quantity: 0, acquired: 0, coinsSpent: 0, stock: 0, price: 0, message: '',
};

export async function buyShopSupply(ctx: QuestContext, shop: ShopSupply, deficit: () => number,
    { fund, budget, fundFullOrder, reserveCoins = 0, maxUnitPrice, auditFamily, onPurchase, explanation }: PurchaseOptions = {}): Promise<PurchaseReceipt> {
    const { sdk, bot } = ctx;
    const { id: source, itemId } = shop;
    const life = sdk.getState()?.player?.lifeId;
    const auditPrefix = auditFamily ? auditFamily + '-shop' : 'supply-shop';

    function current() {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead || state.player.lifeId !== life || sdk.getStateAge() > 10_000) {
            throw new Error(auditFamily === 'tool' ? 'Tool purchase requires fresh state from the same living player.'
                : auditFamily === 'food' ? 'Lost fresh player state while buying food.'
                    : 'Shop purchase requires fresh state from the same living player.');
        }
        return state;
    }

    function needed() {
        const quantity = deficit();
        if (!Number.isSafeInteger(quantity) || quantity < 0) throw new Error('Invalid purchase quantity for ' + itemId);
        return quantity;
    }

    for (const [name, value] of [['budget', budget], ['unit price limit', maxUnitPrice], ['coin reserve', reserveCoins]] as const) {
        if (value !== undefined && (!Number.isSafeInteger(value) || value < 0)) throw new Error('Invalid shop ' + name);
    }

    const count = (id: number) => countItems(current().inventory, id);
    const close = async () => {
        if (!current().shop.isOpen) return;
        const closed = await bot.closeShop();
        if (current().shop.isOpen) throw new Error(closed?.message || 'Could not close the supply shop.');
    };

    let funded = 0;
    while (needed()) {
        await close();
        try {
            await travel(ctx, ...shop.tile, shop.tolerance ?? 3, shop.level ?? 0);
        } catch (error) {
            current();
            if (!(error instanceof Error) || !error.message.startsWith('Could not travel to ')) throw error;
            throw new ShopSupplyError('unreachable', error.message, { cause: error });
        }
        current();
        let cost: number;
        try {
            const live = current();
            if (shop.level !== undefined && live.player?.level !== shop.level)
                throw new ShopSupplyError('unreachable', 'Wrong floor for ' + source);
            let openMessage: string | undefined;
            if (shop.open) {
                await shop.open(ctx);
            } else {
                const vendor = shop.npcId === undefined ? shop.npc : live.nearbyNpcs?.find(n =>
                    n.id === shop.npcId && shop.npc.test(n.name) && n.reachable !== false &&
                    !n.inCombat && n.hp !== 0 && n.optionsWithIndex.some(op => /^trade$/i.test(op.text)));
                if (!vendor) throw new ShopSupplyError('shop-unavailable', 'Requested merchant is no longer available.');
                openMessage = (await bot.openShop(vendor)).message;
            }
            const state = current();
            if (!state.shop.isOpen) {
                const label = auditFamily === 'food' ? 'Food' : auditFamily === 'tool' ? 'Tool' : 'Supply';
                throw new ShopSupplyError('shop-unavailable', openMessage || label + ' shop did not open.');
            }
            const row = state.shop.shopItems.find(item => item.id === itemId);
            const requested = needed(), coins = count(995);
            // Both game clients publish buyPrice at normal stock. The shop
            // script prices each successive unit against the remaining shelf.
            const config = state.shop.shopConfig;
            const base = shop.baseStock;
            const unitPrice = (index: number) => {
                if (!row || !config || base === undefined) return row?.buyPrice ?? 0;
                const delta = Math.min(1000, Math.max(-5000, (row.count - index - base) * (shop.shopDelta ?? config.haggle)));
                return Math.max(1, Math.floor(row.baseCost * Math.max(100, config.sellMultiplier - delta) / 1000));
            };
            const price = unitPrice(0);
            auditEvent('check', auditPrefix + '-stock', { source, itemId, rowPresent: !!row, stock: row?.count,
                price, displayed: row?.buyPrice, baseStock: base, shopDelta: shop.shopDelta ?? config?.haggle, requested, coins, state: auditFrame(current()) });
            if (!requested) return noPurchase;
            if (!row) throw new ShopSupplyError('missing-row', 'Missing shop row for ' + itemId);
            if (row.count <= 0) throw new ShopSupplyError('zero-stock', 'Zero stock for ' + itemId);
            if (!Number.isSafeInteger(price) || price <= 0) {
                throw new ShopSupplyError('invalid-price', 'Invalid price for ' + itemId);
            }
            if (maxUnitPrice !== undefined && price > maxUnitPrice) {
                throw new ShopSupplyError('price-limit', 'Price exceeds the limit for ' + itemId);
            }
            const inventory = current().inventory;
            const before = countItems(inventory, itemId);
            const free = Math.max(0, 28 - inventory.length);
            const capacity = shop.stackable && (free > 0 || before > 0) ? MAX_SHOP_ACTION_QUANTITY : free;
            if (!capacity) throw new ShopSupplyError('no-space', 'No space for ' + itemId);
            let total = 0, quantity = 0;
            for (let i = 0; i < Math.min(requested, row.count, capacity); i++) {
                const unit = unitPrice(i);
                if (unit > (maxUnitPrice ?? Infinity) || total + unit > (budget ?? Infinity)) break;
                total += unit;
                if (total <= coins - reserveCoins) quantity++;
            }
            if (!total) throw new ShopSupplyError('price-limit', 'Budget is insufficient to buy ' + itemId);
            if (quantity > 0 && (!fundFullOrder || !fund || total <= coins - reserveCoins)) {
                const stock = row.count;
                const bought = await bot.buyFromShop(row, quantity);
                // The shop and inventory can publish different halves of the
                // receipt on successive frames. A debit alone must never send
                // the resolver to a second merchant.
                const incomplete = () => (count(itemId) > before) !== (count(995) < coins);
                if (incomplete() && sdk.waitForCondition) {
                    await sdk.waitForCondition(s => !s.inGame || !s.player || s.player.lifeId !== life ||
                        s.player.isDead || (countItems(s.inventory, itemId) > before && countItems(s.inventory, 995) < coins));
                    current();
                }
                const acquired = count(itemId) - before;
                const coinsSpent = coins - count(995);
                const receipt = { requested, quantity, acquired, coinsSpent, stock, price, message: bought.message };
                auditEvent(acquired === requested ? 'milestone' : 'setback', auditPrefix + '-purchase', {
                    source, itemId, before, requested, quantity, acquired, coinsSpent, explanation, message: bought.message,
                    state: auditFrame(current()),
                });
                if (acquired < 1) {
                    if (auditFamily === 'food') return receipt;
                    throw new ShopSupplyError('no-effect', 'No purchase effect for ' + itemId + ': ' + bought.message);
                }
                onPurchase?.(receipt);
                return receipt;
            }
            cost = total + reserveCoins;
        } finally {
            await close();
        }
        if (!fund || funded === 2) throw new ShopSupplyError('insufficient-coins', 'Insufficient coins for ' + itemId);
        await fund(cost);
        funded++;
        if (count(995) < cost) throw new ShopSupplyError('insufficient-coins', 'Funding did not cover ' + itemId);
    }
    return noPurchase;
}
