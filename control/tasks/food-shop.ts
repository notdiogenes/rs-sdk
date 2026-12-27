import { buyShopSupply, ShopSupplyError, type ShopSupply, type PurchaseFunding } from './shop-supply';
import type { QuestContext } from './quests/shared';

/** One transaction. The caller replans from the actual inventory even on a short fill. */
export async function buyFood(ctx: QuestContext, shop: ShopSupply, deficit: () => number, funding?: PurchaseFunding) {
    const itemId = shop.itemId;
    try {
        const { requested, acquired } = await buyShopSupply(ctx, shop, deficit, {
            auditFamily: 'food', ...funding, fundFullOrder: !!funding,
        });
        if (acquired < requested) throw new Error(`Short fill for ${itemId}: received ${acquired} of ${requested}.`);
    } catch (error) {
        if (error instanceof ShopSupplyError && (error.reason === 'no-space' || error.reason === 'insufficient-coins')) {
            throw new Error('Insufficient coins or space for ' + itemId, { cause: error });
        }
        throw error;
    }
}
