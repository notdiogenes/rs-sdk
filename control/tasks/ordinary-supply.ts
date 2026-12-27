import { desertSupplies } from '../../sdk/desert-supplies';
import { ensureDesertSupply, ensureWaterskins } from './desert-supply';
import { itemCount } from '../../sdk/item-requirements';
import type { ScriptContext } from '../../sdk/runner';
import { pickUpArtisanKnife } from './artisan-tools';
import { acquireLimpwurtRoots } from './limpwurt-roots';
import { ensureMerlinTool } from './merlin-tools';
import { buyShopSupply, type PurchaseFunding, type ShopSupply } from './shop-supply';
import { resolveItemSupply } from './supply-sources';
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
        sources: shop ? [{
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
