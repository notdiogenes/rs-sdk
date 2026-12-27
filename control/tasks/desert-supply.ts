import { desertSupplies } from '../../sdk/desert-supplies';
import { countItems } from '../../sdk/action-quantity';
import { buyShopSupply, ShopSupplyError, type PurchaseFunding } from './shop-supply';
import { resolveItemSupply, type ItemSupplySource } from './supply-sources';
import { fillQuestWater } from './quests/quest-world-supplies';
import { continueDialog, type QuestContext } from './quests/shared';
import { collectSpawn } from './quest-gear';

type Item = { id: number; name: string };
const item = (id: number): Item => ({ id, name: desertSupplies.get(id)!.name });
const skin = item(1823);
const emptySkin = item(1831);
export const desertClothes = [item(1833), item(1835), item(1837)];
export const desertPass = item(1854);

// shantaypass.inv and shantaypass.npc. Reprice each unit as shelf stock changes.
export function shantaySource(ctx: QuestContext, supply: Item, target: number, funding: PurchaseFunding): ItemSupplySource {
    const baseStock = supply.id === 314 ? 500 : desertSupplies.get(supply.id)?.stock;
    if (!baseStock) throw new Error('Unknown Shantay stock for ' + supply.id);
    return {
        id: 'shantay-' + supply.id, repeatPartial: true,
        acquire: () => buyShopSupply(ctx, {
            id: 'shantay', tile: [3304, 3123], npc: /^Shantay$/i, itemId: supply.id,
            stackable: supply.id === 314, baseStock, shopDelta: 10,
        }, () => Math.max(0, target - countItems(ctx.sdk.getInventory(), supply.id)), { ...funding, fundFullOrder: true }),
        recover: error => error instanceof ShopSupplyError,
    };
}

/** Run after the parent has withdrawn usable stock. An empty or short shelf
 * leaves just the observed deficit for the next legal source. */
export async function ensureDesertSupply(ctx: QuestContext, supply: Item, target: number, funding: PurchaseFunding,
    alternatives: ItemSupplySource[] = []) {
    const result = await resolveItemSupply(ctx, {
        name: supply.name, itemId: supply.id, target, count: () => countItems(ctx.sdk.getInventory(), supply.id),
        sources: [shantaySource(ctx, supply, target, funding),
            ...(supply.id === 2347 ? [{ id: 'hammer-ground-spawn',
                acquire: () => collectSpawn(ctx, supply, [[2684, 3318]], 23, target) }] : []),
            ...alternatives],
    });
    if (result.shortage) throw new Error(supply.name + ' still missing ' + result.shortage + ' after ' + result.blocker);
    return result;
}

type Stock = readonly { id: number; count: number }[];

/** Quest bank withdrawal counts describe the desired inventory, not a delta. */
export function waterskinWithdrawals(inventory: Stock, bank: Stock, target: number) {
    const plan: (Item & { count: number })[] = [];
    const qty = (items: Stock, id: number) => items.reduce((n, i) => n + (i.id === id ? i.count : 0), 0);
    let remaining = target;
    let pours = 0;
    for (const id of [1823, 1825, 1827, 1829, 1831]) {
        if (remaining <= 0) break;
        const held = Math.min(remaining, qty(inventory, id));
        const take = Math.min(remaining - held, qty(bank, id));
        const missingDoses = (id - skin.id) / 2;
        if (take) plan.push({ id, name: 'Waterskin(' + (4 - missingDoses) + ')', count: held + take });
        pours += (held + take) * missingDoses;
        remaining -= held + take;
    }
    if (!pours || [1937, 1929, 1935, 1925].some(id => qty(inventory, id)) || qty(inventory, 1921) >= pours)
        return plan;
    const vessel = [
        { id: 1937, name: 'Jug of water' }, { id: 1929, name: 'Bucket of water' },
        ...(pours === 1 ? [{ id: 1921, name: 'Bowl of water' }] : []),
        { id: 1935, name: 'Jug' }, { id: 1925, name: 'Bucket' },
    ].find(v => qty(bank, v.id));
    if (vessel) plan.push({ ...vessel, count: 1 });
    return plan;
}

export async function ensureWaterskins(ctx: QuestContext, target: number, funding: PurchaseFunding) {
    const { sdk } = ctx;
    const inventory = (id: number) => sdk.getInventory().find(entry => entry.id === id);
    const count = (id: number) => countItems(sdk.getInventory(), id);
    async function refillSkins(target: number) {
        const carriedWater = () => inventory(1937) ?? inventory(1929) ?? inventory(1921);
        // Each pour advances one stage. Spend the fewest pours first and
        // leave the rest of the pack alone once the full-skin target is met.
        for (let n = 0; n < target * 4 && count(skin.id) < target; n++) {
            const empty = inventory(1825) ?? inventory(1827) ?? inventory(1829) ?? inventory(1831);
            if (!empty) return;
            if (!carriedWater()) {
                if (!inventory(1935) && !inventory(1925)) {
                    const jug = { id: 1935, name: 'Jug' };
                    await collectSpawn(ctx, jug, [[3212, 3212], [3272, 3409]], 4);
                    if (!inventory(jug.id)) await ensureDesertSupply(ctx, item(1937), 1, funding);
                }
                if (!carriedWater()) await fillQuestWater(ctx);
            }
            const water = carriedWater();
            if (!water) return;
            const current = inventory(empty.id);
            if (!current) return;
            const before = count(empty.id);
            await sdk.sendUseItemOnItem(current.slot, water.slot);
            await sdk.waitForCondition(() => count(empty.id) < before, 5000);
        }
    }

    const result = await resolveItemSupply(ctx, {
        name: skin.name, itemId: skin.id, target, count: () => count(skin.id),
        sources: [
            { id: 'refill-existing-waterskins', acquire: () => refillSkins(target), recover: e => e instanceof Error },
            shantaySource(ctx, skin, target, funding),
            { id: 'buy-and-refill-empty-waterskins', async acquire(missing) {
                await ensureDesertSupply(ctx, emptySkin, missing, funding);
                await refillSkins(target);
            } },
        ],
    });
    if (result.shortage) throw new Error('Missing full waterskins: ' + result.blocker);
    return result;
}

/** Use the nearby chest before falling back to the shared bank search. */
export async function openDesertChest(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    if (sdk.isBankOpen()) return;
    const chest = (await sdk.scanNearbyLocs(8)).find(entry => entry.id === 2693 && entry.x === 3309 && entry.z === 3120);
    if (!chest) return;
    await bot.interactLoc(chest, 'Open');
    await sdk.waitForCondition(state => state.dialog.isOpen || state.bank.isOpen, 6500, { expectedTimeout: true });
    if (sdk.getDialog()?.isOpen) await continueDialog(ctx);
    if (!sdk.isBankOpen()) await sdk.waitForCondition(state => state.bank.isOpen, 8000, { expectedTimeout: true });
}
