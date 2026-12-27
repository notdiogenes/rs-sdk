import { itemWeightGrams } from '../../../sdk/item-weight';
import { prepareWeightLoadout, weightCheck } from '../weight-loadout';
import { reconcileBankLoadout } from '../loadout';
import { carriedMiningPickaxe } from '../../../sdk/mining-tools';
import { auditEvent } from '../../../sdk/audit-trace';
import { toolkitSupplies } from './toolkit-quest';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { acquireLimpwurtRoots, betterRootWeapon, rootSites } from '../limpwurt-roots';
import { ensureLightSource, litLightIds, rawLights } from '../light-source';
import { ensureQuestMeals } from '../quest-meals';
import { mealCount } from '../food';
import { ensureBread } from '../bread';
import { resolveItemSupply } from '../supply-sources';
import { ensureThrowingKnives, throwingKnifeIds, throwingKnifeKeep, throwingKnivesHeld, withdrawOpenBankThrowingKnives,
    withdrawThrowingKnives, type ThrowingKnifeOptions } from '../throwing-knives';
import { createCombatRetreat, questFood, questSkill } from './quest-combat';
import { makeQuestBankSpace, openNearestQuestBank, prepareQuestStep, questPhase,
    type QuestContext } from './shared';
import { createArtisanTrainer } from './artisan-training';

export { throwingKnivesHeld };

export type Tile = readonly [number, number];
export const ikovItems = {
    lucienPendant: 86, armadylPendant: 87, boots: 88, wornBoots: 89, iceArrows: 78, shinyKey: 85,
    staff: 84, roots: 225, lights: litLightIds,
    bows: [{ id: 857, ranged: 40 }, { id: 855, ranged: 40 }, { id: 861, ranged: 50 }, { id: 859, ranged: 50 }],
    throwingKnives: throwingKnifeIds,
};

export function ikovBowIds(ctx: QuestContext) {
    return ikovItems.bows.filter(bow => bow.ranged <= questSkill(ctx, 'Ranged')).map(bow => bow.id);
}

const axeIds = [6739, 1359, 1357, 1355, 1361, 1353, 1349, 1351];
const foodIds = [385, 373, 379, 329, 333, 361, 1891, 1893, 1895, 1901, 2309, 2142, 2140];
const keepTemple = /^(?:(?:lit )?(?:candle|torch)|knife|.*pendant.*|boots of lightness|ice arrows|shiny key|staff of armadyl|lever|(?:yew|magic) (?:shortbow|longbow)|limpwurt root|lobster|swordfish|shark|salmon|trout|tuna|bread|cake|2\/3 cake|slice of cake|chocolate slice|cooked meat|cooked chicken)$/i;
const keepGathering = /^(?:coins|(?:lit |unlit )?(?:candle|torch)|tinderbox|.*pendant.*|boots of lightness|ice arrows|shiny key|staff of armadyl|limpwurt root|(?:yew|magic) (?:shortbow|longbow)|knife|bow string|unstrung yew shortbow|yew shortbow \(u\)|yew logs|.* axe|lever|lobster|swordfish|shark|salmon|trout|tuna|bread|cake|2\/3 cake|slice of cake|chocolate slice|cooked meat|cooked chicken)$/i;
const coinSpots = [[2614, 3318], [2621, 3293], [2567, 3384], [2647, 3357]] as const;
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

export { equipQuestGear as equip } from '../quest-gear';

const food = (ctx: QuestContext) => ctx.sdk.getInventory().filter(foodItem).length;
const free = (ctx: QuestContext) => 28 - ctx.sdk.getInventory().length;
const phase = (name: string, label: string) => questPhase('temple-of-ikov-' + name, label);

async function gatherFood(ctx: QuestContext, target: number) {
    if (food(ctx) >= target) return;
    phase('food', 'Collect food for the temple');
    // Generic meal goals reserve bread for potential quest handoffs. Here
    // bread and chocolate slices count toward the same edible reserve.
    const supplies = { keep: keepPreparation, coinSpots, bank: 'nearest' as const };
    const result = await resolveItemSupply(ctx, {
        name: 'Temple meals', target, count: () => food(ctx),
        sources: [
            { id: 'mixed-meals', acquire: deficit =>
                ensureQuestMeals(ctx, mealCount(ctx.sdk.getInventory()) + deficit, supplies),
                recover: () => { throwIfExecutionAborted(); return ctx.sdk.getState()?.player?.isDead === false; } },
            { id: 'bread', acquire: deficit => ensureBread(ctx, count(ctx, 2309) + deficit, supplies) },
        ],
    });
    if (result.shortage) throw new Error('Missing Temple meals: ' + result.blocker);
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
    const fill = () => gatherFood(ctx, meals);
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

export async function putAwayWarriorWeapon(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    const ranged = sdk.getEquipment().find(item => rangedGear.includes(item.id));
    if (ranged) {
        const removed = await bot.unequipItem(ranged);
        if (!removed.success) throw new Error(`Could not put away ${ranged.name}: ${removed.message}`);
    }
}

// The outbound crossing also needs room/weight for the lever collected on
// the west side. Both directions have the same strict negative-weight check.
const leverWeight = itemWeightGrams(83)!;
export function ikovBridgeWeight(ctx: QuestContext, collectingLever = false) {
    return weightCheck(ctx, 0, collectingLever ? leverWeight : 0);
}

export async function lightenForBridge(ctx: QuestContext) {
    if (ikovBridgeWeight(ctx, true).ready && free(ctx) >= 1) return;
    phase('lighten-pack', 'Bank extra weight before crossing the bridge');
    await healTo(ctx, max => Math.ceil(max * 0.9), () => gatherFood(ctx, 1));
    const bow = ikovBowIds(ctx).find(id => has(ctx, id));
    const preserveStacks = [ikovItems.iceArrows, ...throwingKnifeIds];
    const verified = await prepareWeightLoadout(ctx, {
        protectedIds: [83, 84, 85, 86, 87, 89, ...preserveStacks, ...(bow === undefined ? [] : [bow])],
        preserveStacks, maximumGrams: 0, reserveGrams: leverWeight, freeSlots: 1,
        priority: item => foodItem(item) ? 2 : item.id === ikovItems.roots ? 1 : 0,
    });
    auditEvent('check', 'ikov-bridge-loadout', { ...verified, weight: verified.reportedKg, food: food(ctx), free: free(ctx) });
}

// Both pendant replacements are gated by obj_gettotal (pack + equipment +
// bank). Ask the NPC only after checking storage. A transfer without a
// matching item gain is a failed handoff, not evidence of a missing pendant.
export async function recoverIkovItem(ctx: QuestContext, id: number, beforeBank: () => Promise<void>) {
    if (has(ctx, id)) return true;
    const name = id === ikovItems.armadylPendant ? 'Armadyl pendant'
        : id === ikovItems.lucienPendant ? 'Pendant of lucien'
        : id === ikovItems.staff ? 'Staff of armadyl' : undefined;
    if (!name) throw new Error('Unexpected Ikov recovery item ' + id);
    let banked: number | undefined;
    const withdraw = [{ id, name, count: 1 }];
    await prepareQuestStep(ctx, { bank: 'nearest', keep: keepPreparation, beforeBank, withdraw,
        selectWithdrawals(stock) {
            banked = stock.find(item => item.id === id)?.count ?? 0;
            return withdraw;
        },
    });
    const restored = has(ctx, id);
    auditEvent('check', 'ikov-journal-item', { id, banked, restored, held: count(ctx, id), tick: ctx.sdk.getState()?.tick });
    if (!restored && banked !== 0) throw new Error('Could not confirm recovery of ' + name + ' from storage.');
    return restored;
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
        await acquireLimpwurtRoots(ctx, roots);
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
        if (needsBoots()) await withdrawIkovSupply(ctx, [ikovItems.boots], 1, () => Number(!needsBoots()));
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
        phase('knife', 'Resolve a knife for the boot web or bow');
        await toolkitSupplies(ctx, [{ id: 946, name: 'Knife', count: 1 }], { keep: keepPreparation, bank: 'nearest' });
    }
    if (needsLight()) {
        phase('light', 'Resolve and light a candle or torch for the cellar');
        await ensureLightSource(ctx, keepPreparation);
    }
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
    if (count(ctx, ikovItems.roots) < roots)
        await toolkitSupplies(ctx, [{ id: ikovItems.roots, name: 'Limpwurt root', count: roots }],
            { keep: keepQuestGear, bank: 'nearest', spareSlots: 1 });
    await gatherFood(ctx, meals);
    if (beforeWarrior && !free(ctx)) await prepareQuestStep(ctx, { bank: 'nearest', keep: keepQuestGear, slots: 1 });
    auditEvent('check', 'ikov-loadout', { roots: count(ctx, ikovItems.roots), food: food(ctx), free: free(ctx), beforeWarrior });
}
