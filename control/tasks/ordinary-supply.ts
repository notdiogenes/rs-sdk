import { desertSupplies } from '../../sdk/desert-supplies';
import { ensureDesertSupply, ensureWaterskins } from './desert-supply';
import { itemCount } from '../../sdk/item-requirements';
import type { ScriptContext } from '../../sdk/runner';
import { pickUpArtisanKnife } from './artisan-tools';
import { acquireLimpwurtRoots } from './limpwurt-roots';
import { ensureMerlinTool } from './merlin-tools';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { onKaramja } from './bread-merchants';
import { buyShopSupply, ShopSupplyError, type PurchaseFunding, type ShopSupply } from './shop-supply';
import { requireFreshSupply } from './supply-freshness';
import { resolveItemSupply, type ItemSupplySource } from './supply-sources';
import type { TaskCheckpoint } from './update-checkpoint';

type Merchant = Omit<ShopSupply, 'itemId' | 'baseStock'>;
const thessalia: Merchant = { id: 'thessalia', npc: /^Thessalia$/i, tile: [3204, 3417], shopDelta: 10 };
const jatix: Merchant = { id: 'jatix', npc: /^Jatix$/i, tile: [2899, 3427], shopDelta: 30 };

// Stock bases and deltas come from the matching .inv and .npc definitions.
export const ordinaryShops = new Map<number, [string, Merchant, number]>([
    [36, ['Candle', { id: 'candle-maker', npc: /^Candle maker$/i, tile: [2800, 3439], shopDelta: 30 }, 10]],
    [1978, ['Cup of tea', { id: 'tea-seller', npc: /^Tea seller$/i, tile: [3271, 3411], shopDelta: 20 }, 20]],
    [229, ['Vial', jatix, 800]],
    [233, ['Pestle and mortar', jatix, 3]],
    [1059, ['Leather gloves', thessalia, 10]],
    [1061, ['Leather boots', thessalia, 10]],
]);

const emptyVial = 229, waterVial = 227;
const adventurers: ShopSupply = {
    id: 'ardougne-water-vial', npc: /^(?:Aemad|Kortan)$/i, tile: [2613, 3295],
    itemId: waterVial, baseStock: 500, shopDelta: 20,
};
const jungleVials: ShopSupply = {
    id: 'jiminua', npc: /^Jiminua$/i, tile: [2767, 3122],
    itemId: emptyVial, baseStock: 10, shopDelta: 20,
};

function recoverMerchant(error: unknown) {
    // Only shelf/access failures are safe to fall through. Do not repeat an
    // ambiguous purchase, invalid inventory state, or interrupted action.
    return error instanceof ShopSupplyError &&
        ['unreachable', 'shop-unavailable', 'missing-row', 'zero-stock'].includes(error.reason);
}

function vialSources(ctx: ScriptContext, target: number, funding: PurchaseFunding): ItemSupplySource[] {
    const { sdk } = ctx;
    const count = (id: number) => itemCount(sdk.getInventory(), id);
    const missing = () => Math.max(0, target - count(emptyVial));
    const shop = (merchant: ShopSupply): ItemSupplySource => ({
        id: merchant.id, repeatPartial: true, recover: recoverMerchant,
        acquire: () => buyShopSupply(ctx, merchant, missing, funding),
    });
    const [, merchant, baseStock] = ordinaryShops.get(emptyVial)!;
    return [
        {
            ...shop(jungleVials),
            unavailable: () => onKaramja(ctx) ? undefined : 'Not already on Karamja',
        },
        shop({ ...merchant, itemId: emptyVial, baseStock }),
        {
            id: adventurers.id, repeatPartial: true, recover: recoverMerchant,
            async acquire() {
                const life = sdk.getState()?.player?.lifeId;
                const current = () => {
                    throwIfExecutionAborted();
                    const state = sdk.getState();
                    if (!state?.inGame || !state.player || state.player.isDead || state.player.lifeId !== life) {
                        throw new Error('Vial conversion requires the same living player.');
                    }
                    requireFreshSupply(sdk.getStateAge(), 'Vial conversion requires fresh player state.');
                    return state;
                };
                current();
                // Preserve any water vials already carried by the parent.
                const heldWater = count(waterVial);
                const receipt = await buyShopSupply(ctx, adventurers, missing, funding);
                current();
                if (count(waterVial) - heldWater !== receipt.acquired || receipt.acquired > missing()) {
                    throw new Error('Unconfirmed water vial purchase for empty vial supply.');
                }
                for (let i = 0; i < receipt.acquired; i++) {
                    const inventory = current().inventory;
                    const item = inventory.find(row => row.id === waterVial && row.optionsWithIndex.some(op => /^Empty$/i.test(op.text)));
                    const option = item?.optionsWithIndex.find(op => /^Empty$/i.test(op.text));
                    if (!item || !option) throw new Error('Missing Empty option on purchased water vial.');
                    const beforeEmpty = count(emptyVial), beforeWater = count(waterVial);
                    const action = await sdk.sendUseItem(item.slot, option.opIndex);
                    await sdk.waitForCondition(state => !state.inGame || !state.player || state.player.isDead ||
                        state.player.lifeId !== life || (itemCount(state.inventory, emptyVial) === beforeEmpty + 1 &&
                        itemCount(state.inventory, waterVial) === beforeWater - 1), 5000);
                    current();
                    if (count(emptyVial) !== beforeEmpty + 1 || count(waterVial) !== beforeWater - 1) {
                        throw new Error('Unconfirmed empty vial conversion: ' + action.message);
                    }
                    auditEvent('milestone', 'vial-conversion', {
                        source: adventurers.id, itemId: emptyVial, inputItemId: waterVial,
                        before: beforeEmpty, after: beforeEmpty + 1, acquired: 1,
                        state: auditFrame(current()),
                    });
                }
            },
        },
    ];
}

export async function acquireOrdinaryDeficit(ctx: ScriptContext, itemId: number, target: number,
    funding: PurchaseFunding, checkpoint?: TaskCheckpoint) {
    const { bot, sdk } = ctx;
    const count = () => itemCount(sdk.getInventory(), itemId);
    const stock = sdk.getState()?.bank;
    if (sdk.isBankOpen()) {
        const closed = await bot.closeBank();
        if (sdk.isBankOpen()) throw new Error(closed.message);
    }
    if (itemId === 225) return acquireLimpwurtRoots(ctx, target, checkpoint);
    if (itemId === 1925 || itemId === 590) {
        const result = await ensureMerlinTool(ctx, itemId, { target, checkpoint, keep: /.*/,
            stock: () => stock?.isOpen ? new Map(stock.items.map(i => [i.id, i.count])) : undefined });
        return { count: count(), source: result.source };
    }
    if (itemId === 1823) return ensureWaterskins(ctx, target, funding);
    const desert = desertSupplies.get(itemId);
    if (desert) return ensureDesertSupply(ctx, { id: itemId, name: desert.name }, target, funding);
    const shop = ordinaryShops.get(itemId);
    if (!shop && itemId !== 946) throw new Error('Missing source for item ' + itemId);
    const result = await resolveItemSupply(ctx, { itemId, target, count, checkpoint, name: shop?.[0] ?? 'Knife',
        sources: itemId === emptyVial ? vialSources(ctx, target, funding) : shop ? [{
            id: shop[1].id, repeatPartial: true,
            acquire: () => buyShopSupply(ctx, { ...shop[1], itemId, baseStock: shop[2] },
                () => Math.max(0, target - count()), funding),
        }] : [
            { id: 'temple-knife', acquire: () => pickUpArtisanKnife(ctx), recover: () => true },
            { id: 'lumbridge-knife', acquire: () => pickUpArtisanKnife(ctx, true) },
        ],
    });
    if (result.shortage) throw new Error('Missing item ' + itemId + ' after ' + result.blocker);
    return result;
}
