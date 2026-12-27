import { desertSupplies } from '../../sdk/desert-supplies';
import { countItems } from '../../sdk/action-quantity';
import { buyShopSupply, ShopSupplyError, type PurchaseFunding } from './shop-supply';
import { resolveItemSupply, type ItemSupplySource } from './supply-sources';
import { continueDialog, itemNamed, travel, type QuestContext } from './quests/shared';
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

export async function ensureWaterskins(ctx: QuestContext, target: number, funding: PurchaseFunding) {
    const { sdk } = ctx;
    const inventory = (id: number) => sdk.getInventory().find(entry => entry.id === id);
    const count = (id: number) => countItems(sdk.getInventory(), id);
    async function refillSkins(target: number) {
        const jug = { id: 1935, name: 'Jug' };
        const ready = () => count(skin.id) >= target;
        if (!sdk.getInventory().some(entry => [1831, 1829, 1827, 1825].includes(entry.id))) return;
        if (!inventory(jug.id) && !inventory(1937)) {
            await collectSpawn(ctx, jug, [[3212, 3212], [3272, 3409]], 4);
            if (!inventory(jug.id)) await ensureDesertSupply(ctx, item(1937), 1, funding);
        }
        if (!inventory(jug.id) && !inventory(1937)) return;
        await travel(ctx, 3221, 3226, 2);
        for (let n = 0; n < target * 5 && !ready(); n++) {
            const empty = sdk.getInventory().find(entry => [1831, 1829, 1827, 1825].includes(entry.id));
            if (!empty) return;
            if (!inventory(1937)) {
                const fountain = (await sdk.scanNearbyLocs(8)).find(entry => entry.id === 879 && entry.x === 3221 && entry.z === 3226);
                if (!fountain) return;
                await bot.useItemOnLoc(itemNamed(jug.name), fountain);
                await sdk.waitForCondition(() => !!inventory(1937), 5000);
            }
            const water = inventory(1937);
            if (!water) return;
            const before = count(empty.id);
            await sdk.sendUseItemOnItem(empty.slot, water.slot);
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
