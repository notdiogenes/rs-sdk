import { itemCount, shopRunes } from '../../sdk/item-requirements';
import type { ScriptContext } from '../../sdk/runner';
import { buyShopSupply, ShopSupplyError, type PurchaseFunding } from './shop-supply';
import { resolveItemSupply, type ItemSupplySource } from './supply-sources';
import type { TaskCheckpoint } from './update-checkpoint';

/** Translate a selected spell loadout into stackable inventory requirements. */
export function shopRuneSupply({ name, count }: { name: string; count: number }) {
    const match = [...shopRunes].find(([, rune]) => rune.name === name);
    if (!match) throw new Error('No magic shop provider for ' + name);
    return { id: match[0], name, count, stackable: true };
}

const merchants = [
    { id: 'betty', tile: [3012, 3259], npc: /^Betty$/i },
    { id: 'aubury', tile: [3253, 3402], npc: /^Aubury$/i },
] as const;

/** Buy only the outstanding stack. The caller has already checked bank stock.
 * Use the live price and observed item gain even when a shop only fills part
 * of the order, with the remaining deficit eligible at the next merchant. */
export async function acquireRuneDeficit(ctx: ScriptContext, itemId: number, target: number,
    funding: PurchaseFunding, checkpoint?: TaskCheckpoint) {
    const rune = shopRunes.get(itemId);
    if (!rune) throw new Error('No magic shop provider for item ' + itemId);
    const { sdk, bot } = ctx;
    const count = () => itemCount(sdk.getInventory(), itemId);
    const sources: ItemSupplySource[] = merchants.map(shop => ({
        id: shop.id,
        repeatPartial: true,
        estimate(missing) {
            const player = sdk.getState()!.player!;
            const travel = Math.max(Math.abs(player.worldX - shop.tile[0]), Math.abs(player.worldZ - shop.tile[1]));
            return { work: 1, travel, coins: rune.cost * missing, risk: 0 };
        },
        async acquire() {
            if (sdk.isBankOpen()) {
                const closed = await bot.closeBank();
                if (sdk.isBankOpen()) throw new Error(closed.message);
            }
            // port_sarim.inv (magicshop) and varrock.inv (runeshop).
            const baseStock = shop.id === 'aubury' && itemId >= 554 && itemId <= 557 ? 2000 : 1000;
            await buyShopSupply(ctx, { ...shop, itemId, baseStock, stackable: true },
                () => Math.max(0, target - count()), { ...funding, fundFullOrder: true });
        },
        recover: error => error instanceof ShopSupplyError &&
            ['unreachable', 'shop-unavailable', 'missing-row', 'zero-stock', 'invalid-price'].includes(error.reason),
    }));
    const result = await resolveItemSupply(ctx, { name: rune.name, itemId, target, count, sources, checkpoint });
    if (result.shortage) throw new Error(`Still need ${result.shortage} × ${rune.name} after trying ${result.blocker}.`);
    return result;
}
