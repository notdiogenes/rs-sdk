import { skillLevel } from './activity-requirements';
import { itemCount } from './item-requirements';
import { freeRunes, STAFF_RUNES, RUNE, teleportById } from './navgrid/teleports';
import { productionPlan, supplyCost } from './supply-planning';
import { skillXpForLevel } from './production';
import { mindRunecraftLevel, runeEssence, runeMysteriesJournal, strikeRunes, type StrikeStep } from './strike-runes';
import type { BotWorldState } from './types';

export const lawTalisman = 1458;
export const lawLevel = 54;
export const lawBatch = 27;
export function magicTrainingRules() {
    return { rate: Number(process.env.NODE_XPRATE) || 25, members: process.env.NODE_MEMBERS !== 'false' };
}

// A dashboard forecast carries the server's rules alongside its read-only snapshot.
function rules(state: BotWorldState & { magicRules?: ReturnType<typeof magicTrainingRules> }) {
    return state.magicRules ?? magicTrainingRules();
}

const trainingTeleports = ['camelot', 'falador', 'lumbridge', 'varrock'].map(id => teleportById(id)!);
export type MagicStep = StrikeStep | { kind: 'teleport'; spell: string }
    | { kind: 'buy-staff'; price: number } | { kind: 'equip-staff'; id: number }
    | { kind: 'law-quest' | 'reclaim-law' } | { kind: 'law-batch'; essence: number };

// Wind Strike awards at least 5.5 XP, Camelot 55.5 before the world multiplier.
// Ignore damage XP. Recheck actual stock and levels after every effect.
function castsLeft(state: BotWorldState, goal: number, xp: number) {
    const magic = state.skills.find(s => s.name === 'Magic');
    if (!magic || !Number.isFinite(magic.experience)) throw new Error('Waiting for Magic XP.');
    return Math.max(0, Math.ceil((skillXpForLevel(goal) - magic.experience) / Math.max(1, xp * rules(state).rate)));
}
export const strikesLeft = (state: BotWorldState, goal: number) => castsLeft(state, goal, 5.5);

export function castCost(state: BotWorldState, spell: string) {
    const free = freeRunes(state.equipment?.map(i => i.id));
    return teleportById(spell)!.runes!.filter(r => !free.has(r.obj));
}

export function eligibleTeleports(state: BotWorldState) {
    const magic = state.skills.find(s => s.name === 'Magic')!;
    const level = Math.min(magic.level, magic.baseLevel);
    return trainingTeleports.filter(t => level >= t.magicLevel! && (!t.members || rules(state).members));
}

export function stockedTeleport(state: BotWorldState, bank = false) {
    return eligibleTeleports(state).find(t => castCost(state, t.id).every(r =>
        itemCount(state.inventory, r.obj) + (bank && state.bank.isOpen ? itemCount(state.bank.items, r.obj) : 0) >= r.count));
}

export const airStaff = 1381;
export const staffPrice = 1500;
export const camelotCasts = (state: BotWorldState, goal: number) => Math.max(1, castsLeft(state, goal, 55.5));

export function needsCamelotRestock(state: BotWorldState, goal: number) {
    const casts = camelotCasts(state, goal);
    return casts > lawBatch && castCost(state, 'camelot').some(r => itemCount(state.inventory, r.obj) < casts * r.count);
}

/** Recalculate at every open bank, including the return from each altar.
 * A staff is useful for casting but cannot replace Runecraft training. */
export function camelotDemand(state: BotWorldState, goal: number, rejected: ReadonlySet<number> = new Set()) {
    if (!state.bank.isOpen) throw new Error('Inspect the bank before planning Camelot supplies.');
    const owns = (id: number) => itemCount(state.inventory, id) + itemCount(state.bank.items, id);
    const casts = camelotCasts(state, goal);
    const rc = skillLevel(state, 'Runecraft');
    const laws = productionPlan(casts, owns(RUNE.law), lawBatch);
    const unlocked = state.questJournal?.[runeMysteriesJournal] === 'complete';
    const canCraft = rc >= lawLevel && !!owns(lawTalisman);
    // Use stocked Laws before opening a new prerequisite chain.
    const planned = canCraft || !owns(RUNE.law) ? casts : Math.min(casts, owns(RUNE.law));
    const worn = freeRunes(state.equipment?.map(i => i.id)).has(RUNE.air);
    const staff = [...STAFF_RUNES].find(([id, runes]) =>
        runes.includes(RUNE.air) && !rejected.has(id) && owns(id))?.[0];
    const air = productionPlan(planned * 5, owns(RUNE.air), lawBatch, 1 + Math.floor(rc / strikeRunes.air.multiplier));
    const essence = owns(runeEssence);
    const lawInputs = canCraft ? laws.inputs : 0;
    const extra = productionPlan(air.inputs, Math.max(0, essence - lawInputs), lawBatch);
    const craftCost = supplyCost(extra.inputs + air.trips, extra.trips + air.trips);
    const purchaseCost = supplyCost(1, 1, staffPrice, owns(995), 2);
    const buy = (canCraft || owns(RUNE.law) > 0) && !worn && !staff &&
        !rejected.has(airStaff) && purchaseCost < craftCost;
    const airInputs = worn || staff || buy ? 0 : air.inputs;
    return { casts, laws, planned, canCraft, unlocked, rc, worn, staff, buy, craftCost, purchaseCost,
        airInputs, essence, target: lawInputs + airInputs };
}

export function airEssenceForTraining(state: BotWorldState) {
    const xp = state.skills.find(s => s.name === 'Runecraft')!.experience;
    return Math.max(0, Math.ceil((skillXpForLevel(lawLevel) - xp) / Math.max(1, 5 * rules(state).rate)));
}

/** Wind Strike is the bridge to the next sustainable training method. Limit
 * non-Camelot orders to a legal essence-mining stock target (two inputs/cast). */
export function windStrikeCasts(state: BotWorldState, goal: number) {
    const level = skillLevel(state, 'Magic');
    const milestone = rules(state).members && level < 45 ? Math.min(goal, 45) : goal;
    return Math.max(1, Math.min(50_000, strikesLeft(state, milestone)));
}

export function windStrikeCosts(state: BotWorldState) {
    const free = freeRunes(state.equipment?.map(i => i.id));
    return [{ obj: RUNE.air, count: 1 }, { obj: RUNE.mind, count: 1 }].filter(r => !free.has(r.obj));
}

/** Forecast both rune deficits at once, crediting held and banked materials.
 * An inventory-load limit is not a limit on the total stock order. */
export function windStrikeDemand(state: BotWorldState, goal: number, rejected: ReadonlySet<number> = new Set()) {
    if (!state.bank.isOpen) throw new Error('Inspect the bank before planning Wind Strike supplies.');
    const owns = (id: number) => itemCount(state.inventory, id) + itemCount(state.bank.items, id);
    const casts = windStrikeCasts(state, goal);
    const rc = skillLevel(state, 'Runecraft');
    const air = productionPlan(casts, owns(RUNE.air), lawBatch, 1 + Math.floor(rc / strikeRunes.air.multiplier));
    const mind = productionPlan(casts, owns(RUNE.mind), lawBatch, 1 + Math.floor(rc / strikeRunes.mind.multiplier));
    const essence = owns(runeEssence);
    const worn = !windStrikeCosts(state).some(r => r.obj === RUNE.air);
    const staff = [...STAFF_RUNES].find(([id, runes]) =>
        runes.includes(RUNE.air) && !rejected.has(id) && owns(id))?.[0];
    // Mind crafting is gated at level 2, even when a staff supplies Air runes.
    const bootstrap = mind.inputs > 0 && rc < mindRunecraftLevel
        ? Math.max(1, Math.ceil((skillXpForLevel(mindRunecraftLevel) - (state.skills.find(s => s.name === 'Runecraft')?.experience ?? 0))
            / Math.max(1, 5 * rules(state).rate))) : 0;
    const extra = productionPlan(air.inputs, Math.max(0, essence - mind.inputs), lawBatch);
    const craftCost = supplyCost(extra.inputs + air.trips, extra.trips + air.trips);
    const purchaseCost = supplyCost(1, 1, staffPrice, owns(995), 2);
    const buy = !worn && !staff && !rejected.has(airStaff) && purchaseCost < craftCost;
    const airInputs = Math.max(bootstrap, worn || staff || buy ? 0 : air.inputs);
    return { casts, rc, air, mind, airInputs, bootstrap, essence, worn, staff, buy, craftCost, purchaseCost,
        target: Math.min(100_000, airInputs + mind.inputs) };
}

type ReportDemand = (demand:
    | ({name:'wind-strike-demand'} & ReturnType<typeof windStrikeDemand>)
    | ({name:'camelot-demand'} & ReturnType<typeof camelotDemand>)) => void;

function nextWindStrikeStep(state: BotWorldState, goal: number, rejected?: ReadonlySet<number>, onDemand?: ReportDemand): MagicStep {
    if (!state.bank.isOpen) return { kind: 'inspect' };
    const owns = (id: number) => itemCount(state.inventory, id) + itemCount(state.bank.items, id);
    const demand = windStrikeDemand(state, goal, rejected);
    onDemand?.({name:'wind-strike-demand',...demand});
    const { rc, mind, airInputs, bootstrap, essence, worn, staff, buy, target } = demand;
    if (buy) return { kind: 'buy-staff', price: staffPrice };
    if (!worn && staff) return { kind: 'equip-staff', id: staff };
    if (!airInputs && !mind.inputs) return { kind: 'ready' };
    const rune = bootstrap || !mind.inputs ? 'air' : 'mind';
    const unlocked = state.questJournal?.[runeMysteriesJournal] === 'complete';
    if (!unlocked && (!essence || (rune === 'air' && !owns(strikeRunes.air.talisman)))) return { kind: 'quest' };
    if (!owns(strikeRunes[rune].talisman)) return { kind: 'drops', target: rune === 'air' ? 'air-talisman' : 'mind-talisman' };
    // Mine one combined deficit, then craft inventory-sized loads at each altar.
    if (essence < target && unlocked) return { kind: 'mine', target };
    const inputs = rune === 'air' ? (rc < mindRunecraftLevel && bootstrap ? bootstrap : airInputs) : mind.inputs;
    return { kind: 'craft', rune, essence: Math.min(lawBatch, inputs, essence) };
}

export function nextMagicStep(state: BotWorldState, goal: number, rejected?: ReadonlySet<number>,
    onTraining?: (target: {type:'level'; skill:'Runecraft'; level:number}) => void,
    onDemand?: ReportDemand): MagicStep {
    const stocked = stockedTeleport(state, true);
    if (!state.bank.isOpen || eligibleTeleports(state)[0]?.id !== 'camelot') {
        if (stocked) return { kind: 'teleport', spell: stocked.id };
        return nextWindStrikeStep(state, goal, rejected, onDemand);
    }
    const owns = (id: number) => itemCount(state.inventory, id) + itemCount(state.bank.items, id);
    const demand = camelotDemand(state, goal, rejected);
    const { casts, laws, canCraft, unlocked, rc, worn, staff, buy, airInputs, essence, target } = demand;
    const needsLaws = !owns(RUNE.law) && !canCraft;
    const reclaim = state.questJournal?.[191] === 'complete';
    if (needsLaws && casts < lawBatch && (rc < lawLevel || !reclaim))
        return nextWindStrikeStep(state, goal, rejected, onDemand);
    onDemand?.({name:'camelot-demand',...demand});
    const airAccess = (): MagicStep | undefined => {
        if (owns(strikeRunes.air.talisman)) return;
        return unlocked ? { kind: 'drops', target: 'air-talisman' } : { kind: 'quest' };
    };
    if (needsLaws) {
        if (windStrikeCosts(state).every(r => owns(r.obj) >= r.count)) return { kind: 'ready' };
        if (!owns(lawTalisman)) return reclaim ? { kind: 'reclaim-law' } : { kind: 'law-quest' };
        // Mining, talisman acquisition and crafting all serve the same gate.
        // Stocking Air runes for teleports below uses a different objective.
        onTraining?.({type:'level',skill:'Runecraft',level:lawLevel});
        const access = airAccess();
        if (access) return access;
        const training = Math.max(1, airEssenceForTraining(state));
        if (essence < training && unlocked) return { kind: 'mine', target: training };
        if (!essence) return { kind: 'quest' };
        return { kind: 'craft', rune: 'air', essence: Math.min(lawBatch, training, essence) };
    }
    if (stocked && !unlocked && !staff) return { kind: 'teleport', spell: stocked.id };
    if (buy) return { kind: 'buy-staff', price: staffPrice };
    if (target > essence && unlocked) return { kind: 'mine', target };
    if (laws.inputs && canCraft) {
        if (!essence) return { kind: 'quest' };
        return { kind: 'law-batch', essence: Math.min(essence, laws.load) };
    }
    if (!worn && staff) return { kind: 'equip-staff', id: staff };
    if (airInputs) {
        const access = airAccess();
        if (access) return access;
        if (!essence) return { kind: 'quest' };
        return { kind: 'craft', rune: 'air', essence: Math.min(lawBatch, airInputs, essence) };
    }
    return { kind: 'teleport', spell: 'camelot' };
}

/** Additional mining after this stock order, never a request to mine it now.
 * Use the earliest Camelot handoff. Re-quote from actual XP and bank stock
 * after each handoff instead of carrying a stale lifetime total. */
export function futureMagicEssence(state: BotWorldState, goal: number, order: number) {
    const { members, rate } = rules(state);
    const unlock = teleportById('camelot')!.magicLevel!;
    if (!members || goal <= unlock || !state.bank.isOpen) return 0;
    const xp = state.skills.find(s => s.name === 'Magic')?.experience;
    const rcXp = state.skills.find(s => s.name === 'Runecraft')?.experience;
    if (!Number.isFinite(xp) || !Number.isFinite(rcXp)) return 0;
    const owns = (id: number) => itemCount(state.inventory, id) + itemCount(state.bank.items, id);
    const casts = Math.ceil((skillXpForLevel(goal) - Math.max(xp!, skillXpForLevel(unlock))) / (55.5 * rate));
    const missing = casts - owns(RUNE.law);
    const rc = skillLevel(state, 'Runecraft');
    if (missing <= 0 || (missing < lawBatch && (rc < lawLevel ||
        (!owns(lawTalisman) && state.questJournal?.[191] !== 'complete')))) return 0;
    // Before 45 the current air/mind batch earns Runecraft XP. After 45
    // the order itself is already part of training or law production.
    const strike = skillLevel(state, 'Magic') < unlock ? windStrikeDemand(state, goal) : undefined;
    const mind = Math.min(order, strike?.mind.inputs ?? 0);
    const credit = strike ? ((order - mind) * 5 + mind * 5.5) * rate : 0;
    const training = rc >= lawLevel ? 0 :
        Math.max(0, Math.ceil((skillXpForLevel(lawLevel) - rcXp! - credit) / (5 * rate)));
    const allocated = Math.max(order, owns(runeEssence));
    return Math.max(0, (strike ? order : 0) + training + missing - allocated);
}
