import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { travel, type QuestContext } from './quests/shared';

type FoodShop = { id: string; npc: RegExp; tile: readonly [number, number]; itemId: number };

/** One transaction. The caller replans from the actual inventory even on a short fill. */
export async function buyFood(ctx: QuestContext, shop: FoodShop, deficit: () => number) {
    const { sdk, bot } = ctx;
    const { id: source, itemId } = shop;
    const life = sdk.getState()?.player?.lifeId;
    function current() {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead || state.player.lifeId !== life || sdk.getStateAge() > 10_000) {
            throw new Error('Lost fresh player state while buying food.');
        }
        return state;
    }
    if (!deficit()) return;
    await travel(ctx, ...shop.tile, 3);
    current();
    try {
        const opened = await bot.openShop(shop.npc);
        if (!current().shop.isOpen) throw new Error(opened.message || 'Food shop did not open.');
        const stock = current().shop.shopItems.find(item => item.id === itemId);
        const coins = countItems(current().inventory, 995);
        const requested = deficit();
        auditEvent('check', 'food-shop-stock', { source, itemId, rowPresent: !!stock, stock: stock?.count,
            price: stock?.buyPrice, coins, requested, state: auditFrame(current()) });
        if (!requested) return;
        if (!stock) throw new Error('Missing shop row for ' + itemId);
        if (stock.count <= 0) throw new Error('Zero stock for ' + itemId);
        if (!Number.isSafeInteger(stock.buyPrice) || stock.buyPrice <= 0) throw new Error('Invalid price for ' + itemId);
        const quantity = Math.min(requested, stock.count, Math.floor(coins / stock.buyPrice), 28 - current().inventory.length);
        if (quantity < 1) throw new Error('Insufficient coins or space for ' + itemId);
        const before = countItems(current().inventory, itemId);
        const bought = await bot.buyFromShop(stock, quantity);
        const acquired = countItems(current().inventory, itemId) - before;
        auditEvent(acquired === requested ? 'milestone' : 'setback', 'food-shop-purchase', {
            source, itemId, before, requested, quantity, acquired, coinsSpent: coins - countItems(current().inventory, 995),
            message: bought.message, state: auditFrame(current()),
        });
        if (acquired < requested) throw new Error(`Short fill for ${itemId}: received ${acquired} of ${requested}.`);
    } finally {
        if (current().shop.isOpen) await bot.closeShop();
    }
}
