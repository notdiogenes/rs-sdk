import { skillLevel } from './activity-requirements';
import { itemCount } from './item-requirements';
import { freeRunes, STAFF_RUNES, RUNE, teleportById } from './navgrid/teleports';
import { productionPlan, supplyCost } from './supply-planning';
import { skillXpForLevel } from './production';
import { nextStrikeStep, runeEssence, runeMysteriesJournal, strikeRunes, type StrikeStep } from './strike-runes';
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

export function nextMagicStep(state: BotWorldState, goal: number, rejected?: ReadonlySet<number>): MagicStep {
    const stocked = stockedTeleport(state, true);
    if (!state.bank.isOpen || eligibleTeleports(state)[0]?.id !== 'camelot') {
        if (stocked) return { kind: 'teleport', spell: stocked.id };
        return state.bank.isOpen ? nextStrikeStep(state) : { kind: 'inspect' };
    }
    const owns = (id: number) => itemCount(state.inventory, id) + itemCount(state.bank.items, id);
    const { casts, laws, canCraft, unlocked, rc, worn, staff, buy, airInputs, essence, target } =
        camelotDemand(state, goal, rejected);
    const airAccess = (): MagicStep | undefined => {
        if (owns(strikeRunes.air.talisman)) return;
        return unlocked ? { kind: 'drops', target: 'air-talisman' } : { kind: 'quest' };
    };
    if (!owns(RUNE.law) && !canCraft) {
        if (owns(RUNE.air) && owns(RUNE.mind)) return { kind: 'ready' };
        const reclaim = state.questJournal?.[191] === 'complete';
        if (casts < lawBatch && (rc < lawLevel || !reclaim)) return nextStrikeStep(state);
        if (!owns(lawTalisman)) return reclaim ? { kind: 'reclaim-law' } : { kind: 'law-quest' };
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
