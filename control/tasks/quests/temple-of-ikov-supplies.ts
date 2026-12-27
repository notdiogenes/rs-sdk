import { carriedWeightGrams, itemWeightGrams, observedWeightGrams } from '../../../sdk/item-weight';
import { reconcileBankLoadout } from '../loadout';
import { carriedMiningPickaxe } from '../../../sdk/mining-tools';
import { auditEvent } from '../../../sdk/audit-trace';
import { resolveSkillDialogProduct } from '../../../sdk/action-quantity';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { meleeWeaponScore } from '../../melee-equipment';
import { nextRequirement, type RequirementSource } from '../../requirements';
import { ensureThrowingKnives, throwingKnifeIds, throwingKnifeKeep, throwingKnivesHeld, withdrawOpenBankThrowingKnives,
    withdrawThrowingKnives, type ThrowingKnifeOptions } from '../throwing-knives';
import { createCombatRetreat, questFood, questSkill } from './quest-combat';
import { ensureQuestCoins } from './quest-world-supplies';
import { continueDialog, makeQuestBankSpace, openNearestQuestBank, prepareQuestStep, questPhase, travel, walk,
    type QuestContext } from './shared';
import { createArtisanTrainer } from './artisan-training';

export { throwingKnivesHeld };

export type Tile = readonly [number, number];
export const ikovItems = {
    lucienPendant: 86, armadylPendant: 87, boots: 88, wornBoots: 89, iceArrows: 78, shinyKey: 85,
    staff: 84, roots: 225, lights: [33, 594, 32],
    bows: [{ id: 857, ranged: 40 }, { id: 855, ranged: 40 }, { id: 861, ranged: 50 }, { id: 859, ranged: 50 }],
    throwingKnives: throwingKnifeIds,
};

export function ikovBowIds(ctx: QuestContext) {
    return ikovItems.bows.filter(bow => bow.ranged <= questSkill(ctx, 'Ranged')).map(bow => bow.id);
}

const axeIds = [6739, 1359, 1357, 1355, 1361, 1353, 1349, 1351];
// Both camps are reachable on the mainland before completing Dragon Slayer.
const rootSites = [[2908, 3291], [2445, 3359]] as const;
const hobgoblins = [122, 123];
const foodIds = [385, 373, 379, 329, 333, 361, 1891, 1893, 1895, 1901, 2309, 2142, 2140];
const keepTemple = /^(?:(?:lit )?(?:candle|torch)|knife|.*pendant.*|boots of lightness|ice arrows|shiny key|staff of armadyl|lever|(?:yew|magic) (?:shortbow|longbow)|limpwurt root|lobster|swordfish|shark|salmon|trout|tuna|bread|cake|2\/3 cake|slice of cake|chocolate slice|cooked meat|cooked chicken)$/i;
const keepGathering = /^(?:coins|(?:lit |unlit )?(?:candle|torch)|tinderbox|.*pendant.*|boots of lightness|ice arrows|shiny key|staff of armadyl|limpwurt root|(?:yew|magic) (?:shortbow|longbow)|knife|bow string|unstrung yew shortbow|yew shortbow \(u\)|yew logs|.* axe|lever|lobster|swordfish|shark|salmon|trout|tuna|bread|cake|2\/3 cake|slice of cake|chocolate slice|cooked meat|cooked chicken)$/i;
const coinSpots = [[2614, 3318], [2621, 3293], [2567, 3384], [2647, 3357]] as const;
const baker = { tile: [2654, 3311] as Tile, npc: /^baker$/i };
const adventurer = { tile: [2613, 3295] as Tile, npc: /^(?:aemad|kortan)$/i };
const arhein = { tile: [2803, 3430] as Tile, npc: /^arhein$/i };
const candleMaker = { tile: [2800, 3439] as Tile, npc: /^candle maker$/i };
const rawLights = [{ id: 36, lit: 33 }, { id: 596, lit: 594 }, { id: 38, lit: 32 }];
const knifeStock = 200;
// The seed 216 Warrior trips consumed up to 16 knives. Keep a one-trip
// reserve and refill to the existing production target only when low.
export const warriorKnifeReserve = 20;
const keepQuestGear = new RegExp(keepTemple.source + '|' + throwingKnifeKeep.source, 'i');
const keepPreparation = new RegExp(keepGathering.source + '|' + throwingKnifeKeep.source, 'i');
const rangedGear = [...ikovItems.bows.map(bow => bow.id), ...ikovItems.throwingKnives];

export function count({ sdk }: QuestContext, id: number) {
    return sdk.getInventory().filter(item => item.id === id).reduce((total, item) => total + item.count, 0);
}

export function has(ctx: QuestContext, id: number) {
    return count(ctx, id) > 0 || ctx.sdk.getEquipment().some(item => item.id === id && item.count > 0);
}

export function foodItem(item: { id: number; name: string }) {
    return foodIds.includes(item.id) || questFood.test(item.name) || /^chocolate slice$/i.test(item.name);
}

export async function equip(ctx: QuestContext, ids: readonly number[], equippedIds = ids) {
    if (ctx.sdk.getEquipment().some(item => equippedIds.includes(item.id) && item.count > 0)) return;
    const inventory = ctx.sdk.getInventory();
    const item = ids.flatMap(id => inventory.filter(entry => entry.id === id))[0];
    if (!item) throw new Error(`Missing Temple of Ikov equipment ${ids.join('/')}.`);
    const result = await ctx.bot.equipItem(item);
    if (!result.success || !ctx.sdk.getEquipment().some(entry => equippedIds.includes(entry.id) && entry.count > 0)) {
        throw new Error(`Could not equip ${item.name}: ${result.message}`);
    }
}

const food = (ctx: QuestContext) => ctx.sdk.getInventory().filter(foodItem).length;
const free = (ctx: QuestContext) => 28 - ctx.sdk.getInventory().length;
const phase = (name: string, label: string) => questPhase('temple-of-ikov-' + name, label);

async function coins(ctx: QuestContext, target: number) {
    await ensureQuestCoins(ctx, target, { bank: 'nearest', keep: keepPreparation }, coinSpots);
}

async function buy(ctx: QuestContext, shop: { tile: Tile; npc: RegExp }, id: number, target: number, budget: number, polls = 8) {
    if (count(ctx, id) >= target) return;
    await coins(ctx, budget * (target - count(ctx, id)));
    await travel(ctx, ...shop.tile, 3);
    const opened = await ctx.bot.openShop(shop.npc);
    if (!opened.success) throw new Error(opened.message);
    try {
        for (let poll = 0; poll < polls && count(ctx, id) < target; poll++) {
            const stock = ctx.sdk.getState()?.shop.shopItems.find(item => item.id === id);
            if (!stock || stock.buyPrice > budget) break;
            if (stock.count <= 0) {
                phase('shop-restock', `Wait for item ${id} to restock`);
                await ctx.sdk.waitForTicks(20);
                continue;
            }
            const before = count(ctx, id);
            const result = await ctx.bot.buyFromShop(stock, Math.min(stock.count, target - before, 10));
            const after = count(ctx, id);
            auditEvent('check', 'ikov-shop-supply', { id, before, after, target, result });
            if (after <= before) break;
        }
    } finally {
        await ctx.bot.closeShop();
    }
}

async function getLight(ctx: QuestContext) {
    if (ikovItems.lights.some(id => count(ctx, id))) return;
    phase('light', 'Get and light a candle for the cellar');
    const lightBudget = Number(!rawLights.some(item => count(ctx, item.id))) * 8 + Number(!count(ctx, 590)) * 8;
    if (lightBudget) await coins(ctx, lightBudget);
    if (!rawLights.some(item => count(ctx, item.id))) await buy(ctx, candleMaker, 36, 1, 8);
    if (!count(ctx, 590)) await buy(ctx, arhein, 590, 1, 8);
    const light = rawLights.find(item => count(ctx, item.id));
    const unlit = ctx.sdk.getInventory().find(item => item.id === light?.id);
    const tinderbox = ctx.sdk.getInventory().find(item => item.id === 590);
    if (!light || !unlit || !tinderbox) throw new Error('Could not obtain a light source and tinderbox.');
    const action = await ctx.sdk.sendUseItemOnItem(tinderbox.slot, unlit.slot);
    await ctx.sdk.waitForCondition(() => count(ctx, light.lit) > 0, 5_000);
    auditEvent('check', 'ikov-light-lit', { itemId: light.lit, action });
}

async function gatherFood(ctx: QuestContext, target: number) {
    if (food(ctx) >= target) return;
    phase('food', 'Collect food for the temple');
    try {
        await buy(ctx, baker, 2309, count(ctx, 2309) + target - food(ctx), 24, 16);
    } catch (error) {
        throwIfExecutionAborted();
        if (ctx.sdk.getState()?.player?.isDead !== false) throw error;
        auditEvent('setback', 'ikov-bakery-unavailable', { reason: String(error), food: food(ctx), target });
    }
    if (food(ctx) < target) {
        await travel(ctx, 2669, 3310, 2);
        for (let poll = 0; poll < 24 && food(ctx) < target; poll++) {
            const stall = (await ctx.sdk.scanNearbyLocs(10)).find(loc => loc.id === 2561 && loc.reachable !== false);
            const steal = stall?.optionsWithIndex.find(option => /steal/i.test(option.text));
            if (stall && steal) {
                const before = food(ctx);
                const action = await ctx.bot.interactLoc(stall, steal.opIndex);
                auditEvent('check', 'ikov-food-stall', { tile: [stall.x, stall.z], gained: food(ctx) - before, target, action });
                if (food(ctx) === before && ctx.sdk.getState()?.player?.combat.inCombat) break;
            }
            if (food(ctx) < target) await ctx.sdk.waitForTicks(4);
        }
    }
    if (food(ctx) < target) await buy(ctx, adventurer, 2142, count(ctx, 2142) + target - food(ctx), 8, target * 5 + 4);
    if (food(ctx) < target) throw new Error(`Temple of Ikov needs ${target} food items and has ${food(ctx)}.`);
}

async function healTo(ctx: QuestContext, minimum: (max: number) => number, fill: () => Promise<void>,
    canEat?: () => boolean) {
    let failures = 0;
    while (true) {
        const p = ctx.sdk.getState()?.player;
        if (!p || p.isDead) throw new Error('Lost the character while resupplying for Temple of Ikov.');
        if (p.hp >= minimum(p.maxHp) || (canEat && !canEat())) return;
        if (!food(ctx)) await fill();
        const meal = ctx.sdk.getInventory().find(foodItem);
        if (!meal) throw new Error('No food is available to recover Hitpoints.');
        const result = await ctx.bot.eatFood(meal);
        if (result.success) failures = 0;
        else {
            throwIfExecutionAborted();
            auditEvent('setback', 'ikov-eat-retry', { id: meal.id, hp: p.hp, result });
            if (++failures >= 3) throw new Error(result.message);
        }
        await ctx.sdk.waitForTicks(3);
    }
}

async function withdrawIkovSupply(ctx: QuestContext, ids: readonly number[], desired: number, held: () => number,
    reserve = 0) {
    const { bot, sdk } = ctx;
    for (const stock of sdk.getBankItems().filter(item => ids.includes(item.id))) {
        const room = free(ctx) - reserve;
        const amount = Math.min(stock.count, desired - held(), room);
        if (desired <= held()) break;
        if (amount <= 0) continue;
        const before = count(ctx, stock.id);
        const result = await bot.withdrawItem(stock, amount, { asNote: false });
        auditEvent('check', 'ikov-bank-supply', { id: stock.id, before, after: count(ctx, stock.id), amount, result });
    }
}

/** The Ranged prerequisite can bank bow stock and woodcutting materials.
 * Preserve journal items and existing smithing inputs, and recover future
 * bow materials from the bank when the quest actually selects that route. */
export async function prepareIkovRangedLoadout(ctx: QuestContext, training = true, beforeBank?: () => Promise<void>) {
    const { sdk, bot } = ctx;
    await beforeBank?.();
    const recovery = createCombatRetreat(ctx, 'ikov-loadout', 'Ikov preparation');
    const initial = recovery.player();
    if (initial.combat.inCombat) {
        if (initial.level !== 0 || initial.worldZ >= 6400)
            throw new Error('Ikov preparation requires the mainland checkpoint.');
        await recovery.retreat();
    }
    const state = sdk.getState();
    if (!state?.player || state.player.lifeId !== initial.lifeId)
        throw new Error('Ikov preparation changed player life.');
    const protectedIds = [ikovItems.lucienPendant, ikovItems.armadylPendant, ikovItems.boots,
        ikovItems.wornBoots, ikovItems.shinyKey, ikovItems.staff, 83];
    const retain = new Map<number, number>(protectedIds.map(id => [id, 1]));
    retain.set(ikovItems.iceArrows, Infinity);
    retain.set(995, Infinity);
    if (training) retain.set(2347, 1);
    retain.set(946, 1);
    retain.set(590, 1);
    if (training) {
        // Carry at most one production load of bars or their ore deficit,
        // not eight of every ingredient and both finished bar types.
        const iron = questSkill(ctx, 'Smithing') >= 22 ? Math.min(8, count(ctx, 2351)) : 0;
        const bronze = Math.min(8 - iron, count(ctx, 2349));
        retain.set(2351, iron);
        retain.set(2349, bronze);
        for (const id of [436, 438]) retain.set(id, 8 - iron - bronze);
    } else {
        // Retain the selected usable bow, or one set of materials for a
        // possible bow. Store the rest for later activities.
        const bow = ikovBowIds(ctx).find(id => has(ctx, id));
        if (bow !== undefined && !sdk.getEquipment().some(item => item.id === bow)) retain.set(bow, 1);
        if (bow === undefined && !throwingKnivesHeld(ctx)) {
            for (const id of [68, 1515, 1777]) retain.set(id, 1);
            const axe = axeIds.find(id => has(ctx, id));
            if (axe !== undefined && !sdk.getEquipment().some(item => item.id === axe)) retain.set(axe, 1);
        }
        retain.set(ikovItems.roots, 20);
    }
    for (const id of throwingKnifeIds) retain.set(id, Infinity);
    const lit = sdk.getInventory().find(item => ikovItems.lights.includes(item.id));
    const light = lit ?? sdk.getInventory().find(item => rawLights.some(row => row.id === item.id));
    if (light) retain.set(light.id, 1);
    const pick = carriedMiningPickaxe(state);
    if (training && pick && !sdk.getEquipment().some(item => item.id === pick.id)) retain.set(pick.id, 1);
    let meals = 4;
    for (const item of sdk.getInventory().filter(foodItem)) {
        const quantity = Math.min(meals, item.count);
        retain.set(item.id, (retain.get(item.id) ?? 0) + quantity);
        meals -= quantity;
        if (!meals) break;
    }
    const keepEquipment = (item: { id: number }) => protectedIds.includes(item.id) || item.id === ikovItems.iceArrows ||
        throwingKnifeIds.includes(item.id) || (training ? item.id === pick?.id :
            ikovBowIds(ctx).includes(item.id) || axeIds.includes(item.id));
    try {
        await reconcileBankLoadout(ctx, { retain: id => retain.get(id) ?? 0, keepEquipment, freeSlots: 1 },
            async () => {
                const player = sdk.getState()?.player;
                if (!player || player.level !== 0 || player.worldZ >= 6400)
                    throw new Error('Ikov preparation requires the mainland checkpoint.');
                await openNearestQuestBank(ctx);
            });
    } finally {
        if (sdk.isBankOpen()) {
            const closed = await bot.closeBank();
            if (sdk.isBankOpen()) throw new Error('Could not close Ikov preparation bank: ' + closed.message);
        }
    }
}

export const ikovKnifeOptions = (ctx: QuestContext): ThrowingKnifeOptions => ({
    keep: /^(?:coins|(?:lit |unlit )?(?:candle|torch)|tinderbox|.*pendant.*|boots of lightness|ice arrows|shiny key|staff of armadyl|knife|lever|lobster|swordfish|shark|salmon|trout|tuna|bread|cake|2\/3 cake|slice of cake|chocolate slice|cooked meat|cooked chicken)$/i,
    bankIfNeeded: item => (foodItem(item) && food(ctx) > 4) ||
        ((item.id === 1777 || ikovItems.bows.some(bow => bow.id === item.id)) && count(ctx, item.id) > item.count),
    phase: label => phase('throwing-knives', label),
});

export async function ensureIkovKnives(ctx: QuestContext, target = knifeStock) {
    return ensureThrowingKnives(ctx, target, ikovKnifeOptions(ctx));
}

export async function withdrawIkovTrainingKnives(ctx: QuestContext, target: number) {
    const { acquired, hasMore } = await withdrawThrowingKnives(ctx, target, ikovKnifeOptions(ctx));
    return acquired > 0 && hasMore;
}

export async function stockWarriorFood(ctx: QuestContext, extra: boolean, useBank = false) {
    phase('warrior-food', 'Heal and restock before facing the Fire Warrior');
    const target = extra ? 20 : 6;
    const slots = (extra ? target : 4) + 1 - food(ctx);
    if (free(ctx) < slots || (useBank && food(ctx) < target && free(ctx) > 1)) {
        await openNearestQuestBank(ctx);
        try {
            const bootsReady = has(ctx, ikovItems.boots) || has(ctx, ikovItems.wornBoots);
            const cellarTool = (item: { id: number }) => bootsReady &&
                (item.id === 946 || rawLights.some(light => item.id === light.id || item.id === light.lit));
            await makeQuestBankSpace(ctx, slots, keepQuestGear, foodItem, item =>
                cellarTool(item) || (item.id === ikovItems.roots && !ctx.sdk.getInventory().some(cellarTool)));
            if (useBank) await withdrawIkovSupply(ctx, foodIds, target, () => food(ctx), 1);
        } finally {
            await ctx.bot.closeBank();
        }
    }
    const meals = Math.min(target, food(ctx) + free(ctx) - 1);
    if (meals < 4) throw new Error('Need space for four meals and shop coins before facing the Fire Warrior.');
    async function fill() {
        if (food(ctx) >= meals) return;
        const cakes = Math.min(3, count(ctx, 1891) + meals - food(ctx));
        try {
            await buy(ctx, baker, 1891, cakes, 100, 1);
        } catch (error) {
            throwIfExecutionAborted();
            if (ctx.sdk.getState()?.player?.isDead !== false) throw error;
            auditEvent('setback', 'ikov-warrior-cakes-unavailable', { reason: String(error) });
        }
        await gatherFood(ctx, meals);
    }
    const before = ctx.sdk.getState()?.player?.hp;
    await healTo(ctx, max => Math.ceil(max * 0.9), fill);
    await fill();
    auditEvent('check', 'ikov-warrior-food-ready', { before, after: ctx.sdk.getState()?.player?.hp, meals: food(ctx) });
}

/** Food acquisition can consume equipped knives in encounters with guards.
 * Conversely, smithing knives can bank meals to make room for bars. */
export async function stockWarriorKit(ctx: QuestContext, extra: boolean, style: 'knives' | 'bow') {
    const recovery = createCombatRetreat(ctx, 'ikov-warrior-kit', 'Ikov Warrior resupply');
    recovery.player();
    for (let pass = 1; pass <= 2; pass++) {
        await stockWarriorFood(ctx, extra, true);
        await recovery.retreat();
        const before = throwingKnivesHeld(ctx);
        if (style === 'knives' && before < warriorKnifeReserve) await ensureIkovKnives(ctx);
        const kit = await finishWarriorKit(ctx, extra, style, recovery);
        auditEvent('check', 'ikov-warrior-kit', { pass, before, ...kit });
        if (kit.ready) return;
        if (pass === 2) throw new Error('Fire Warrior kit incomplete after two resupply passes. ' +
            kit.missing.join(', '));
    }
}

// Collecting food can attract guards. Heal after leaving combat and preserve
// the departure meals. If healing would spend that reserve, restock instead.
export async function finishWarriorKit(ctx: QuestContext, extra: boolean, style: 'knives' | 'bow',
    recovery = createCombatRetreat(ctx, 'ikov-warrior-kit', 'Ikov Warrior resupply')) {
    await recovery.retreat();
    const minimumMeals = extra ? 15 : 4;
    const minimumHp = Math.ceil(recovery.player().maxHp * 0.9);
    await healTo(ctx, () => minimumHp, async () => {}, () =>
        !recovery.player().combat.inCombat && food(ctx) > minimumMeals);
    const current = recovery.player();
    const knives = throwingKnivesHeld(ctx), meals = food(ctx);
    const missing: string[] = [];
    if (style === 'knives' && knives < warriorKnifeReserve) missing.push(`knives ${knives}/${warriorKnifeReserve}`);
    if (meals < minimumMeals) missing.push(`meals ${meals}/${minimumMeals}`);
    if (current.hp < minimumHp) missing.push(`HP ${current.hp}/${minimumHp}`);
    if (current.combat.inCombat) missing.push('still in combat');
    return { knives, meals, hp: current.hp, ready: !missing.length, missing };
}

function betterRootWeapon<T extends { name: string }>(ctx: QuestContext, items: readonly T[]) {
    const worn = ctx.sdk.getEquipment().find(item => item.slot === 3);
    const attack = questSkill(ctx, 'Attack');
    const current = worn && !rangedGear.includes(worn.id)
        ? meleeWeaponScore(worn.name, attack) ?? (axeIds.includes(worn.id) ? 0 : Infinity) : 0;
    return items.flatMap(item => {
        const score = meleeWeaponScore(item.name, attack);
        return score !== undefined && score > current ? [{ item, score }] : [];
    }).sort((a, b) => b.score - a.score)[0]?.item;
}

async function equipRootWeapon(ctx: QuestContext) {
    const upgrade = betterRootWeapon(ctx, ctx.sdk.getInventory());
    if (upgrade) {
        const previous = ctx.sdk.getEquipment().find(item => item.slot === 3)?.name;
        const result = await ctx.bot.equipItem(upgrade);
        const equipped = ctx.sdk.getEquipment().some(item => item.slot === 3 && item.id === upgrade.id);
        auditEvent(equipped ? 'check' : 'setback', 'ikov-root-weapon', { item: upgrade.name, previous, equipped, result });
    }
}

export async function putAwayWarriorWeapon(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    const ranged = sdk.getEquipment().find(item => rangedGear.includes(item.id));
    if (ranged) {
        const removed = await bot.unequipItem(ranged);
        if (!removed.success) throw new Error(`Could not put away ${ranged.name}: ${removed.message}`);
    }
}

async function gatherRoots(ctx: QuestContext, target: number, meals: number) {
    if (count(ctx, ikovItems.roots) >= target) return;
    const { bot, sdk } = ctx;
    await putAwayWarriorWeapon(ctx);
    await equipRootWeapon(ctx);
    if (!sdk.getEquipment().some(item => item.slot === 3) && axeIds.some(id => count(ctx, id))) await equip(ctx, axeIds);
    const resupply = async () => {
        await healTo(ctx, max => Math.ceil(max * 0.5), () => gatherFood(ctx, meals));
        await gatherFood(ctx, meals);
    };
    const waitForCombatUpdate = async () => {
        const tick = sdk.getState()!.tick;
        await sdk.waitForCondition(next => next.tick >= tick + 3);
    };
    for (const site of rootSites) {
        phase('limpwurt-roots', 'Collect limpwurt root drops from hobgoblins');
        try {
            await travel(ctx, site[0], site[1], 3);
        } catch (error) {
            throwIfExecutionAborted();
            if (sdk.getState()?.player?.isDead !== false) throw error;
            auditEvent('setback', 'ikov-root-source-unreachable', { site, reason: String(error) });
            continue;
        }
        const life = sdk.getState()?.player?.lifeId;
        let idle = 0;
        let engagementsWithoutRoot = 0;
        while (count(ctx, ikovItems.roots) < target && idle < 18) {
            const p = sdk.getState()?.player;
            if (!p || p.isDead || p.lifeId !== life) throw new Error('Lost the character while collecting limpwurt roots.');
            if (p.hp < Math.ceil(p.maxHp * 0.6)) {
                const meal = sdk.getInventory().find(foodItem);
                if (meal) await bot.eatFood(meal);
                else if (p.hp <= Math.max(12, Math.ceil(p.maxHp * 0.2))) {
                    auditEvent('setback', 'ikov-root-retreat', { site, hp: p.hp, roots: count(ctx, ikovItems.roots) });
                    await resupply();
                    await travel(ctx, site[0], site[1], 3);
                    idle = 0;
                    continue;
                }
            }
            const state = sdk.getState();
            const combat = state?.player?.combat;
            const engaged = combat?.inCombat && combat.targetType === 'npc' &&
                state?.nearbyNpcs.some(npc => hobgoblins.includes(npc.id) && npc.index === combat.targetIndex && npc.hp !== 0);
            if (engaged) {
                await waitForCombatUpdate();
                continue;
            }
            const drops = (await sdk.scanGroundItems(12)).filter(item => item.reachable !== false);
            const drop = drops.find(item => item.id === ikovItems.roots);
            if (drop) {
                const before = count(ctx, ikovItems.roots);
                const pickup = await bot.pickupItem(drop);
                const after = count(ctx, ikovItems.roots);
                auditEvent('check', 'ikov-limpwurt-drop', { itemId: drop.id, tile: [drop.x, drop.z], before, after, target, pickup });
                if (after > before) {
                    idle = 0;
                    engagementsWithoutRoot = 0;
                    continue;
                }
            }
            if (engagementsWithoutRoot >= 145) break;
            const weapon = free(ctx) > target - count(ctx, ikovItems.roots) ? betterRootWeapon(ctx, drops) : undefined;
            if (weapon) {
                const pickup = await bot.pickupItem(weapon);
                if (pickup.success) await equipRootWeapon(ctx);
            }
            const cash = drops.find(item => item.id === 995);
            if (cash && (count(ctx, 995) || free(ctx) > target - count(ctx, ikovItems.roots))) await bot.pickupItem(cash);
            const nearby = sdk.getNearbyNpcs();
            const targetNpc = nearby.filter(npc => hobgoblins.includes(npc.id) && npc.reachable !== false && !npc.inCombat && npc.hp !== 0)
                .sort((a, b) => a.id - b.id || a.distance - b.distance)[0];
            if (targetNpc) {
                engagementsWithoutRoot++;
                const action = await bot.attack(targetNpc, 3_000);
                auditEvent(action.success ? 'check' : 'setback', 'ikov-root-attack', {
                    site, index: targetNpc.index, weapon: sdk.getEquipment().find(item => item.slot === 3)?.name,
                    roots: count(ctx, ikovItems.roots), target, action,
                });
                idle = action.success ? 0 : idle + 1;
            } else idle++;
            await waitForCombatUpdate();
        }
        if (count(ctx, ikovItems.roots) >= target) return;
        await gatherFood(ctx, meals);
    }
    throw new Error(`Temple of Ikov obtained ${count(ctx, ikovItems.roots)} of ${target} limpwurt roots.`);
}

// The outbound crossing also needs room/weight for the lever collected on
// the west side. Both directions have the same strict negative-weight check.
const leverWeight = itemWeightGrams(83)!;
export function ikovBridgeWeight(ctx: QuestContext, collectingLever = false) {
    const { sdk } = ctx;
    const reportedKg = sdk.getState()?.player?.runWeight;
    const grams = observedWeightGrams(sdk.getInventory(), sdk.getEquipment(), reportedKg);
    // A negative whole-kilogram packet is independently sufficient proof;
    // zero is ambiguous unless the precise projection corroborates it.
    const upperBound = grams ?? (reportedKg !== undefined && reportedKg < 0 ? reportedKg * 1000 : undefined);
    const reserveGrams = collectingLever ? leverWeight : 0;
    return { reportedKg, grams, reserveGrams, ready: upperBound !== undefined && upperBound + reserveGrams < 0 };
}

export async function lightenForBridge(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    if (ikovBridgeWeight(ctx, true).ready && free(ctx) >= 1) return;
    phase('lighten-pack', 'Bank extra weight before crossing the bridge');
    // Restore health for the short bridge trip before sacrificing any meals.
    // The warrior phase independently restores its combat food after the gate.
    await healTo(ctx, max => Math.ceil(max * 0.9), () => gatherFood(ctx, 1));
    const inventory = sdk.getInventory(), equipment = sdk.getEquipment();
    const bow = ikovBowIds(ctx).find(id => has(ctx, id));
    const protectedIds = [83, 84, 85, 86, 87, 89, ikovItems.iceArrows, ...throwingKnifeIds, ...(bow === undefined ? [] : [bow])];
    // Keep the selected warrior weapon, ammo and unique quest items. Other
    // gear is banked, not discarded. Keep already-worn weight reducers.
    const keepEquipment = (item: { id: number }) => protectedIds.includes(item.id) || (itemWeightGrams(item.id) ?? 0) < 0;
    const worn = equipment.filter(keepEquipment);
    const seen = new Set(worn.map(item => item.id));
    const base = inventory.filter(item => {
        if (!protectedIds.includes(item.id)) return false;
        if (item.id === ikovItems.iceArrows || throwingKnifeIds.includes(item.id)) return true;
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
    });
    const retain = new Map<number, number>();
    const add = (id: number, quantity: number) => retain.set(id, (retain.get(id) ?? 0) + quantity);
    for (const item of base) add(item.id, item.count);
    const weight = carriedWeightGrams(base, worn);
    if (weight === undefined || weight + leverWeight >= 0)
        throw new Error('Required Ikov quest gear cannot be verified below the bridge weight limit.');
    let grams = weight;
    let slots = base.length;
    // Keep as much existing food and subsequent root stock as fits; no fixed
    // minimum overrides the bridge. A free slot is reserved for the lever.
    const optional = inventory.filter(item => foodItem(item) || item.id === ikovItems.roots)
        .sort((a, b) => Number(foodItem(b)) - Number(foodItem(a)) || (itemWeightGrams(a.id) ?? Infinity) - (itemWeightGrams(b.id) ?? Infinity));
    for (const item of optional) {
        const mass = itemWeightGrams(item.id);
        if (mass === undefined || slots >= 27 || grams + mass * item.count + leverWeight >= 0) continue;
        add(item.id, item.count);
        grams += mass * item.count;
        slots++;
    }
    auditEvent('decision', 'ikov-bridge-plan', { weightGrams: grams, reserveGrams: leverWeight, retained: [...retain],
        equipment: worn.map(item => item.id), food: [...retain].reduce((sum, [id, quantity]) => sum + (optional.some(item => item.id === id && foodItem(item)) ? quantity : 0), 0) });
    try {
        await reconcileBankLoadout(ctx, { retain: id => retain.get(id) ?? 0, keepEquipment, freeSlots: 1 },
            () => openNearestQuestBank(ctx));
    } finally {
        if (sdk.isBankOpen()) {
            const closed = await bot.closeBank();
            if (sdk.isBankOpen()) throw new Error('Could not close Ikov bridge bank: ' + closed.message);
        }
    }
    await sdk.waitForTicks(2);
    const verified = ikovBridgeWeight(ctx, true);
    auditEvent(verified.ready ? 'check' : 'setback', 'ikov-bridge-loadout', { ...verified, weight: verified.reportedKg, food: food(ctx), free: free(ctx) });
    if (!verified.ready || free(ctx) < 1) throw new Error('Could not verify a negative-weight bridge loadout including the return lever.');
}

export async function ensureIkovSupplies(ctx: QuestContext, { beforeWarrior, needsRoots, leaveTemple }: {
    beforeWarrior: boolean; needsRoots: boolean; leaveTemple: () => Promise<void>;
}) {
    const { sdk, bot } = ctx;
    const bows = ikovBowIds(ctx);
    const needsWeapon = () => beforeWarrior && !bows.some(id => has(ctx, id)) && throwingKnivesHeld(ctx) < knifeStock;
    const needsBow = () => needsWeapon() && bows.length > 0 && !throwingKnivesHeld(ctx);
    const needsBoots = () => beforeWarrior && ![ikovItems.boots, ikovItems.wornBoots].some(id => has(ctx, id));
    const needsLight = () => needsBoots() && !ikovItems.lights.some(id => count(ctx, id));
    const needsKnife = () => (needsBoots() || needsBow()) && !count(ctx, 946);
    const roots = needsRoots ? 20 : 0;
    const meals = count(ctx, 385) >= 3 ? 3 : 4;
    const slots = beforeWarrior ? 1 : needsRoots ? 0 : 2;
    const ready = !needsWeapon() && !needsLight() && !needsKnife() && count(ctx, ikovItems.roots) >= roots && food(ctx) >= meals;
    if (ready && free(ctx) >= slots) return;
    const p = sdk.getState()?.player;
    const [campX, campZ] = rootSites[0];
    const missingRoots = roots - count(ctx, ikovItems.roots);
    if (!beforeWarrior && missingRoots > 0 && food(ctx) >= meals && free(ctx) > missingRoots &&
        p?.level === 0 && Math.max(Math.abs(p.worldX - campX), Math.abs(p.worldZ - campZ)) <= 12) {
        await gatherRoots(ctx, roots, meals);
        await gatherFood(ctx, meals);
        return;
    }
    await leaveTemple();
    phase('supplies', 'Check banked supplies and make backpack space');
    if (ready) {
        await prepareQuestStep(ctx, { bank: 'nearest', keep: keepQuestGear, slots });
        return;
    }
    const preparationSlots = () => 1 + Number(needsWeapon()) + 2 * Number(needsLight()) + Number(needsKnife());
    let bankedRootsRemain = false;
    await openNearestQuestBank(ctx);
    try {
        await makeQuestBankSpace(ctx, preparationSlots(), keepPreparation);
        if (needsWeapon() && bows.length) await withdrawIkovSupply(ctx, bows, 1, () => Number(bows.some(id => has(ctx, id))));
        if (needsWeapon()) await withdrawOpenBankThrowingKnives(ctx, knifeStock, { reserve: 1 });
        if (needsLight()) await withdrawIkovSupply(ctx, ikovItems.lights, 1, () => Number(!needsLight()));
        if (needsLight()) {
            await withdrawIkovSupply(ctx, rawLights.map(light => light.id), 1, () => Number(rawLights.some(light => count(ctx, light.id))));
            await withdrawIkovSupply(ctx, [590], 1, () => count(ctx, 590));
        }
        if (needsKnife()) await withdrawIkovSupply(ctx, [946], 1, () => count(ctx, 946));
        if (needsBow()) {
            for (const id of [68, 1515, 1777]) await withdrawIkovSupply(ctx, [id], 1, () => count(ctx, id));
        }
        if (needsBow() || roots > count(ctx, ikovItems.roots)) {
            await withdrawIkovSupply(ctx, axeIds, 1, () => Number(axeIds.some(id => has(ctx, id))));
        }
        if (missingRoots > 0) {
            for (const item of sdk.getInventory().filter(foodItem)) {
                if (food(ctx) <= meals || free(ctx) >= missingRoots + 1) break;
                const stored = await bot.depositItem(item, item.count);
                if (!stored.success) throw new Error(`Could not store excess food before collecting roots: ${stored.message}`);
            }
        }
        const reserve = needsWeapon() || needsLight() || needsKnife() ? preparationSlots() : 0;
        if (!needsWeapon() || needsBow()) {
            await withdrawIkovSupply(ctx, [ikovItems.roots], roots, () => count(ctx, ikovItems.roots), reserve);
        }
        await withdrawIkovSupply(ctx, foodIds, meals, () => food(ctx), reserve);
        const outstandingRoots = roots - count(ctx, ikovItems.roots);
        if (outstandingRoots > 0) {
            const stock = sdk.getBankItems().filter(item => item.count > 0);
            bankedRootsRemain = stock.some(item => item.id === ikovItems.roots);
            const weapon = betterRootWeapon(ctx, stock);
            if (weapon && count(ctx, weapon.id) === 0) {
                const spareMeal = free(ctx) === outstandingRoots + 1 && food(ctx) > meals && sdk.getInventory().find(foodItem);
                if (spareMeal) await bot.depositItem(spareMeal, spareMeal.count);
                if (free(ctx) > outstandingRoots + 1) await withdrawIkovSupply(ctx, [weapon.id], 1, () => count(ctx, weapon.id));
            }
        }
    } finally {
        await bot.closeBank();
    }
    if (needsKnife()) {
        phase('knife', 'Pick up the knife near the temple');
        await travel(ctx, 2700, 3407, 2);
        for (let poll = 0; poll < 20 && !count(ctx, 946); poll++) {
            const knife = (await sdk.scanGroundItems(8)).find(item => item.id === 946 && item.x === 2700 && item.z === 3407);
            if (knife) await bot.pickupItem(knife);
            if (!count(ctx, 946)) await sdk.waitForTicks(5);
        }
        if (needsKnife()) throw new Error('The knife spawn near the temple was unavailable.');
    }
    if (needsLight()) await getLight(ctx);
    if (needsBow()) {
        phase('bow', 'Make a yew shortbow for the ice arrows');
        await createArtisanTrainer(ctx, {
            woodcuttingSite: 'ardougne', keep: keepPreparation,
            trainingPhases: {
                Woodcutting: 'temple-of-ikov-train-bow-skills', Fletching: 'temple-of-ikov-train-bow-skills',
                Crafting: 'temple-of-ikov-train-crafting',
            },
            bankIfNeeded: item => foodItem(item) && food(ctx) > meals,
        }).ensureYewShortbow();
    }
    const craftKnives = needsWeapon();
    if (craftKnives) await ensureThrowingKnives(ctx, knifeStock, { ...ikovKnifeOptions(ctx), banked: false });
    const room = Math.max(0, roots - count(ctx, ikovItems.roots)) + Math.max(0, meals - food(ctx)) + 1;
    const rootWithdrawal = (bankedRootsRemain || craftKnives) && count(ctx, ikovItems.roots) < roots
        ? [{ id: ikovItems.roots, name: 'Limpwurt root', count: roots }] : [];
    if (free(ctx) < room || rootWithdrawal.length) {
        await prepareQuestStep(ctx, { bank: 'nearest', keep: keepQuestGear, slots: room, withdraw: rootWithdrawal });
    }
    await gatherFood(ctx, meals);
    await gatherRoots(ctx, roots, meals);
    await gatherFood(ctx, meals);
    if (beforeWarrior && !free(ctx)) await prepareQuestStep(ctx, { bank: 'nearest', keep: keepQuestGear, slots: 1 });
    auditEvent('check', 'ikov-loadout', { roots: count(ctx, ikovItems.roots), food: food(ctx), free: free(ctx), beforeWarrior });
}
