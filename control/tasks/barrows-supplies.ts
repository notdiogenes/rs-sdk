import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { itemCount, shopRunes } from '../../sdk/item-requirements';
import type { ScriptContext } from '../../sdk/runner';
import { productionPlan } from '../../sdk/supply-planning';
import { meleeFoodIds } from '../combat-food-policy';
import { ensureFood, mealCount } from './food';
import { advanceItemRequirements, fundPurchase } from './item-providers';
import { reconcileBankLoadout } from './loadout';
import { ensureMeleeKit } from './melee-kit';
import { groundItem, lootFromNpc, openNearestQuestBank } from './quests/shared';
import { advanceBankedRequirement } from './resolve-activity';
import { buyShopSupply } from './shop-supply';
import { resolveItemSupply, type ItemSupplySource } from './supply-sources';

export const prayerDoses = new Map([[2434, 4], [139, 3], [141, 2], [143, 1]]);
const full = 2434;
const bottles = 9;
const meals = 7;
// Drezel can return a missing Wolfbane on the way to Canifis.
// Preserve it and still leave room for all seven chest rolls.
const freeSlots = 8;
const spade = 952;
const law = 563;
type Items = readonly { id: number; count: number }[];
type Runes = readonly { obj: number; count: number }[];

const countDoses = (items: Items) => items.reduce((n, i) => n + (prayerDoses.get(i.id) ?? 0) * i.count, 0);

export function expeditionPlan(items: Items, runes: Runes) {
    const load = new Map([[spade, 1], [full, bottles]]);
    for (const { obj, count } of runes) load.set(obj, count);
    let missingMeals = meals;
    for (const id of meleeFoodIds) {
        const take = Math.min(missingMeals, itemCount(items, id));
        if (take) load.set(id, take);
        missingMeals -= take;
        if (!missingMeals) break;
    }
    const doses = countDoses(items);
    const brew = productionPlan(4 * bottles, doses, 9, 3);
    // The shared meal provider covers fewer foods than the melee policy.
    // Credit eligible stock that the provider would not count itself.
    const providerMeals = missingMeals + mealCount(items);
    return { load, missingMeals, providerMeals, brew, doses };
}

export async function closeSupplyBank({ sdk, bot }: ScriptContext) {
    if (!sdk.isBankOpen()) return;
    const result = await bot.closeBank();
    if (sdk.isBankOpen()) throw new Error('Could not close supply bank. ' + result.message);
}

const held = ({ sdk }: ScriptContext, id: number) => itemCount(sdk.getInventory(), id);
const stock = ({ sdk }: ScriptContext) => [...sdk.getInventory(), ...sdk.getBankItems()];

// Retry only an unchanged transfer. A late effect must balance both sides before
// it can count, and a one-sided update must never trigger a second dispatch.
export async function transferBarrowsItem(ctx: ScriptContext, itemId: number,
    location: 'inventory' | 'bank', quantity: number) {
    const { sdk } = ctx;
    const state = sdk.getState();
    const life = state?.player?.lifeId;
    if (!state?.bank.isOpen || life === undefined) throw new Error('Barrows requires an open bank.');
    const carried = itemCount(state.inventory, itemId);
    const banked = itemCount(state.bank.items, itemId);
    const delta = location === 'bank' ? banked - quantity : quantity - carried;
    for (let attempt = 0; ; attempt++) {
        try {
            await advanceItemRequirements(ctx, [{ itemId, quantity, location }]);
            return;
        } catch (error) {
            throwIfExecutionAborted();
            if (!(error instanceof Error) ||
                !error.message.startsWith(`Unverified transfer of item ${itemId} to ${location}:`)) throw error;
            const tick = sdk.getState()?.tick;
            await sdk.waitForTicks(1);
            throwIfExecutionAborted();
            const fresh = sdk.getState();
            if (!fresh?.inGame || tick === undefined || fresh.tick <= tick || !fresh.bank.isOpen ||
                fresh.player?.lifeId !== life || fresh.player.isDead || fresh.player.hp <= 0 || sdk.getStateAge() > 10_000)
                throw error;
            const bag = itemCount(fresh.inventory, itemId);
            const bank = itemCount(fresh.bank.items, itemId);
            if (bag === carried + delta && bank === banked - delta) return;
            if (bag !== carried || bank !== banked || attempt >= 2) throw error;
        }
    }
}

async function withdraw(ctx: ScriptContext, id: number, quantity: number) {
    const target = Math.min(quantity, itemCount(stock(ctx), id));
    if (target > held(ctx, id)) await transferBarrowsItem(ctx, id, 'inventory', target);
}

// Approach the Falador pile from the east, as in Pirate's Treasure. The west
// tile is separated from the spade. Confirm the actual pile before pickup.
const spadeSources = ({ bot, sdk }: ScriptContext): ItemSupplySource[] =>
    ([[3120, 3359], [2981, 3369]] as const).map(([x, z]) => ({
        id: `spade-spawn-${x}-${z}`,
        async acquire() {
            const approach = x === 2981 ? 2982 : x;
            await bot.travelTo({ x: approach, z, level: 0 }, { tolerance: 0, allowedTeleports: [] });
            const player = sdk.getState()?.player;
            if (player?.level !== 0 || player.worldX !== approach || player.worldZ !== z) return;
            const pile = (await sdk.scanGroundItems(2)).find(i => i.id === spade && i.x === x && i.z === z);
            if (pile) await bot.pickupItem(pile);
        },
    }));

/** Additional providers where the common shop list has no row. Keep the single bank visit for a stocked trip. */
async function supply(ctx: ScriptContext, id: number, quantity: number, sources: ItemSupplySource[]) {
    const result = await resolveItemSupply(ctx, {
        name: 'Item ' + id, itemId: id, target: quantity, count: () => held(ctx, id),
        sources: [{ id: 'bank', async acquire() {
            await openNearestQuestBank(ctx);
            await withdraw(ctx, id, quantity);
        } }, ...sources.map(source => ({ ...source, async acquire(missing: number) {
            await closeSupplyBank(ctx);
            await source.acquire(missing);
        } }))],
    });
    if (result.shortage) throw new Error(`Still need ${result.shortage} of ${id} after ${result.blocker}.`);
}

function hasPreferredGear({ sdk }: ScriptContext) {
    const worn = (slot: number, id: number) => sdk.getEquipment().some(i => i.slot === slot && i.id === id);
    return worn(3, 4151) && worn(4, 1127) && worn(7, 1079) && worn(0, 1163) && worn(5, 1201);
}

export function expeditionReady(ctx: ScriptContext, runes: Runes) {
    const inventory = ctx.sdk.getInventory();
    const { load, missingMeals } = expeditionPlan(inventory, runes);
    return inventory.length <= 28 - freeSlots && !missingMeals && hasPreferredGear(ctx) &&
        [...load].every(([id, n]) => held(ctx, id) === n);
}

export async function loadExpedition(ctx: ScriptContext, runes: Runes) {
    const { sdk } = ctx;
    if (!hasPreferredGear(ctx)) {
        await closeSupplyBank(ctx);
        await ensureMeleeKit(ctx, { preferPrayerBonus: true });
    }
    // Acquisition and training can change the entire bag. Replan against fresh stock before departure.
    for (let pass = 0; pass < 12; pass++) {
        await openNearestQuestBank(ctx);
        const { load, missingMeals, providerMeals, brew } = expeditionPlan(stock(ctx), runes);
        await reconcileBankLoadout(ctx, {
            retain: id => load.get(id) ?? 0, keepEquipment: () => true, freeSlots,
        }, () => openNearestQuestBank(ctx));
        if (brew.inputs) {
            await brewPrayer(ctx, brew.load);
            continue;
        }
        if (itemCount(stock(ctx), full) < bottles) {
            await decantPrayer(ctx, bottles);
            continue;
        }
        if (missingMeals) {
            await closeSupplyBank(ctx);
            await ensureFood(ctx, providerMeals, { bank: 'nearest' });
            continue;
        }
        if (!itemCount(stock(ctx), spade)) {
            await supply(ctx, spade, 1, spadeSources(ctx));
            continue;
        }
        if (!itemCount(stock(ctx), law)) {
            await supply(ctx, law, 1, [{ id: 'wizard-drop', acquire: () =>
                lootFromNpc(ctx, /^law rune$/i, /^wizard$/i, 3111, 3166, 1, { itemId: law, renewOnAttack: true }) }]);
            continue;
        }
        const shop = runes.filter(r => shopRunes.has(r.obj) && itemCount(stock(ctx), r.obj) < r.count);
        if (shop.length) {
            await advanceItemRequirements(ctx, shop.map(({ obj, count }) =>
                ({ itemId: obj, quantity: count, location: 'inventory' })), { protectFood: true });
            continue;
        }
        for (const [id, n] of load) await withdraw(ctx, id, n);
        if (sdk.getInventory().length > 28 - freeSlots || [...load].some(([id, n]) => held(ctx, id) !== n))
            throw new Error('Unverified Barrows loadout or insufficient space for seven chest rolls.');
        return;
    }
    throw new Error('Barrows supplies did not converge after rechecking equipment, meals, potions and escape runes.');
}

// Decant only as far as the next trip. A bag full of one-dose vials takes a second bank visit.
export async function decantPrayer(ctx: ScriptContext, target: number) {
    const { sdk } = ctx;
    await openNearestQuestBank(ctx);
    await reconcileBankLoadout(ctx, { retain: id => id === full ? target : 0, keepEquipment: () => true, freeSlots: 2 },
        () => openNearestQuestBank(ctx));
    const alreadyFull = itemCount(stock(ctx), full);
    let needed = (target - alreadyFull) * 4;
    for (const [id, doses] of prayerDoses) {
        if (doses === 4 || needed <= 0) continue;
        await withdraw(ctx, id, Math.min(28 - sdk.getInventory().length, Math.ceil(needed / doses)));
        needed -= held(ctx, id) * doses;
    }
    await closeSupplyBank(ctx);
    const partial = () => sdk.getInventory().filter(i => (prayerDoses.get(i.id) ?? 4) < 4);
    for (;;) {
        const items = partial();
        if (items.length < 2) break;
        const [a, b] = items;
        const doses = countDoses(sdk.getInventory());
        const sent = await sdk.sendUseItemOnItem(a!.slot, b!.slot);
        if (!sent.success) throw new Error('Could not combine Prayer potions. ' + sent.message);
        await sdk.waitForCondition(() => partial().length < items.length, 5_000);
        if (countDoses(sdk.getInventory()) !== doses)
            throw new Error('Prayer potion dose balance changed during decanting.');
    }
}

async function brewPrayer(ctx: ScriptContext, count: number) {
    const { sdk } = ctx;
    const { worldX: x, worldZ: z } = sdk.getState()!.player!;
    if (await advanceBankedRequirement(ctx, [{ type: 'level', skill: 'Herblore', level: 38 }], { x, z })) return;
    // A standard Prayer potion needs a ranarr vial and snape grass. Charge only the missing ingredients.
    await reconcileBankLoadout(ctx, { retain: () => 0, keepEquipment: () => true, freeSlots: 28 },
        () => openNearestQuestBank(ctx));
    await withdraw(ctx, 99, count);
    const unfinished = count - held(ctx, 99);
    if (unfinished) {
        await withdraw(ctx, 257, unfinished);
        if (held(ctx, 257) < unfinished) {
            await supply(ctx, 207, unfinished - held(ctx, 257), [
                { id: 'ranarr-drop', acquire: () => lootFromNpc(ctx, /^herb$/i, /^man$/i, 3207, 3227,
                    unfinished - held(ctx, 257), { itemId: 207, renewOnAttack: true }) },
            ]);
        }
        await supply(ctx, 227, unfinished, [{ id: 'ardougne-water-vial', repeatPartial: true,
            acquire: () => buyShopSupply(ctx, { id: 'ardougne-water-vial', npc: /^(?:Aemad|Kortan)$/i,
                tile: [2613, 3295], itemId: 227, baseStock: 500, shopDelta: 20 },
                () => Math.max(0, unfinished - held(ctx, 227)), { fund: target => fundPurchase(ctx, target) }),
        }]);
    }
    await supply(ctx, 231, count, [{ id: 'crafting-guild-snape-grass',
        acquire: () => groundItem(ctx, /^snape grass$/i, 2907, 3295, count) }]);
    await closeSupplyBank(ctx);
    const slot = (id: number) => {
        const item = sdk.getInventory().find(i => i.id === id);
        if (!item) throw new Error('Missing ingredient ' + id + ' for Prayer potion.');
        return item.slot;
    };
    async function mix(first: number, second: number | undefined, output: number) {
        const before = held(ctx, output);
        await ctx.bot.dismissBlockingUI();
        const action = second === undefined ? await sdk.sendUseItem(slot(first), 1)
            : await sdk.sendUseItemOnItem(slot(first), slot(second));
        if (!action.success) throw new Error(action.message);
        await sdk.waitForCondition(() => held(ctx, output) === before + 1, 6_000);
    }
    while (held(ctx, 257) < unfinished) await mix(207, undefined, 257);
    while (held(ctx, 99) < count) await mix(257, 227, 99);
    for (let i = 0; i < count; i++) await mix(231, 99, 139);
}
