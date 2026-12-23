import { countItems } from '../../sdk/action-quantity';
import type { ScriptContext } from '../../sdk/runner';
import { createSupplyResolver } from './supply-requirements';
import { buyShopSupply, type PurchaseFunding } from './shop-supply';
import { type TaskCheckpoint } from './update-checkpoint';

/** Bank transfers belong to the item resolver. This is the existing shop/feather
 * source for a genuine tackle deficit, including quest fly-fishing. */
export async function ensureFishingTackle(ctx: ScriptContext, id: number, target: number,
    funding: PurchaseFunding, checkpoint?: TaskCheckpoint) {
    const carried = () => countItems(ctx.sdk.getInventory(), id);
    if (ctx.sdk.getState()?.bank.isOpen) await ctx.bot.closeBank();
    if (id === 314) {
        await createSupplyResolver(ctx, { checkpoint }).ensureFeathers(target);
        return;
    }
    const deficit = () => Math.max(0, target - carried());
    while (deficit()) {
        const before = carried();
        await buyShopSupply(ctx, { id: 'gerrant-fishing-shop', npc: /^Gerrant$/i, tile: [3013, 3225], itemId: id },
            deficit, { ...funding, auditFamily: 'tool' });
        if (carried() <= before) throw new Error('No fishing tackle received for item ' + id);
        await checkpoint?.();
    }
}
