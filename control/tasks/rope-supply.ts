import { itemCount, rope } from '../../sdk/item-requirements';
import type { ScriptContext } from '../../sdk/runner';
import { buyShopSupply, ShopSupplyError, type PurchaseFunding } from './shop-supply';
import { resolveItemSupply, type ItemSupplySource } from './supply-sources';
import type { TaskCheckpoint } from './update-checkpoint';

const merchants = [
    { id: 'ardougne', tile: [2613, 3295], npc: /^(?:Aemad|Kortan)$/i },
    { id: 'arhein', tile: [2803, 3430], npc: /^Arhein$/i },
    { id: 'khazard', tile: [2641, 3171], npc: /^Shop keeper$/i },
] as const;

/** The item planner has already credited banked units. Only acquire the
 * remaining carried target, including after a partial shop purchase. */
export async function acquireRopeDeficit(ctx: ScriptContext, target: number, funding: PurchaseFunding,
    checkpoint?: TaskCheckpoint) {
    const { sdk, bot } = ctx;
    const count = () => itemCount(sdk.getInventory(), rope);
    const sources: ItemSupplySource[] = merchants.map(shop => ({
        id: shop.id,
        repeatPartial: true,
        estimate(missing) {
            const player = sdk.getState()!.player!;
            const travel = Math.max(Math.abs(player.worldX - shop.tile[0]), Math.abs(player.worldZ - shop.tile[1]));
            return { work: 1, travel, coins: 18 * missing, risk: 0 };
        },
        async acquire() {
            if (sdk.isBankOpen()) {
                const closed = await bot.closeBank();
                if (sdk.isBankOpen()) throw new Error(closed.message);
            }
            await buyShopSupply(ctx, { ...shop, itemId: rope }, () => Math.max(0, target - count()),
                { ...funding, maxUnitPrice: 50, auditFamily: 'tool' });
        },
        recover: error => error instanceof ShopSupplyError &&
            ['unreachable', 'shop-unavailable', 'missing-row', 'zero-stock', 'price-limit', 'invalid-price'].includes(error.reason),
    }));
    const result = await resolveItemSupply(ctx, { name: 'Rope', itemId: rope, target, count, sources, checkpoint });
    if (result.shortage) throw new Error(`Still need ${result.shortage} × Rope after trying ${result.blocker}.`);
    return result;
}
