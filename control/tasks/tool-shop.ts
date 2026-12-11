import { auditEvent } from '../../sdk/audit-trace';
import { buyShopSupply, type ShopSupply } from './shop-supply';
import type { QuestContext } from './quests/shared';

/** Check live stock before earning coins and allow one further top-up if the price increases. */
export async function buyTool(ctx: QuestContext, shop: ShopSupply, deficit: () => number,
    fund?: (total: number) => Promise<void>) {
    const result = await buyShopSupply(ctx, {
        ...shop,
        // The Al Kharid keeper can wander north of the wall at the southern approach.
        tolerance: shop.tolerance ?? (shop.id === 'alkharid' ? 1 : 3),
    }, deficit, { auditFamily: 'tool', fund, onPurchase: ({ stock, acquired, coinsSpent }) => {
        auditEvent('milestone', 'merlins-crystal-supply-bought', {
            shop: shop.npc.source, id: shop.itemId, stock, quantity: acquired, coinsSpent,
        });
    } });
    return result.coinsSpent;
}
