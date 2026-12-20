import { skillLevel } from './activity-requirements';
import { itemCount } from './item-requirements';
import { freeRunes, RUNE, teleportById } from './navgrid/teleports';
import { skillXpForLevel } from './production';
import { nextStrikeStep, runeEssence, runeMysteriesJournal, strikeRunes, type StrikeStep } from './strike-runes';
import type { BotWorldState } from './types';

export const lawTalisman = 1458;
export const lawLevel = 54;
export const lawBatch = 27;
const trainingTeleports = ['camelot', 'falador', 'lumbridge', 'varrock'].map(id => teleportById(id)!);
export type MagicStep = StrikeStep | { kind: 'teleport'; spell: string }
    | { kind: 'law-quest' | 'reclaim-law' } | { kind: 'law-batch'; essence: number };

// Wind Strike awards at least 5.5 XP, Camelot 55.5 before the world multiplier.
// Ignore damage XP. Recheck actual stock and levels after every effect.
function castsLeft(state: BotWorldState, goal: number, xp: number) {
    const magic = state.skills.find(s => s.name === 'Magic');
    if (!magic || !Number.isFinite(magic.experience)) throw new Error('Waiting for Magic XP.');
    const rate = Number(process.env.NODE_XPRATE) || 25;
    return Math.max(0, Math.ceil((skillXpForLevel(goal) - magic.experience) / Math.max(1, xp * rate)));
}
export const strikesLeft = (state: BotWorldState, goal: number) => castsLeft(state, goal, 5.5);

export function castCost(state: BotWorldState, spell: string) {
    const free = freeRunes(state.equipment?.map(i => i.id));
    return teleportById(spell)!.runes!.filter(r => !free.has(r.obj));
}

export function eligibleTeleports(state: BotWorldState) {
    const magic = state.skills.find(s => s.name === 'Magic')!;
    const level = Math.min(magic.level, magic.baseLevel);
    return trainingTeleports.filter(t => level >= t.magicLevel! && (!t.members || process.env.NODE_MEMBERS !== 'false'));
}

export function stockedTeleport(state: BotWorldState, bank = false) {
    return eligibleTeleports(state).find(t => castCost(state, t.id).every(r =>
        itemCount(state.inventory, r.obj) + (bank && state.bank.isOpen ? itemCount(state.bank.items, r.obj) : 0) >= r.count));
}

/** Decide at a bank. Existing spells take precedence over unlocking a new supply route. */
export function nextMagicStep(state: BotWorldState, goal: number): MagicStep {
    const stocked = stockedTeleport(state, true);
    if (stocked) return { kind: 'teleport', spell: stocked.id };
    if (!state.bank.isOpen) return { kind: 'inspect' };
    if (eligibleTeleports(state)[0]?.id !== 'camelot') return nextStrikeStep(state);
    const owns = (id: number) => itemCount(state.inventory, id) + itemCount(state.bank.items, id);
    const laws = owns(RUNE.law);
    const casts = Math.max(1, castsLeft(state, goal, 55.5));
    const rc = skillLevel(state, 'Runecraft');
    const unlocked = state.questJournal?.[runeMysteriesJournal] === 'complete';
    const essence = owns(runeEssence);
    if (!laws) {
        // Avoid a quest chain or a Runecraft grind for a small remaining goal.
        if (owns(RUNE.air) && owns(RUNE.mind)) return { kind: 'ready' };
        const reclaim = state.questJournal?.[191] === 'complete';
        if (casts < lawBatch && (rc < lawLevel || (!owns(lawTalisman) && !reclaim))) return nextStrikeStep(state);
        if (!owns(lawTalisman)) return reclaim
            ? { kind: 'reclaim-law' } : { kind: 'law-quest' };
        if (rc >= lawLevel) {
            const target = Math.min(lawBatch, casts);
            if (!essence) return unlocked ? { kind: 'mine', target } : { kind: 'quest' };
            return { kind: 'law-batch', essence: Math.min(essence, target) };
        }
    }
    // Train with the Air batches needed for Camelot even without a Body talisman.
    if (!unlocked && (!owns(strikeRunes.air.talisman) || !essence)) return { kind: 'quest' };
    if (!owns(strikeRunes.air.talisman)) return { kind: 'drops', target: 'air-talisman' };
    const multiplier = 1 + Math.floor(rc / strikeRunes.air.multiplier);
    const airNeeded = 5 * Math.min(casts, laws) - owns(RUNE.air);
    const target = laws ? Math.min(27, Math.ceil(airNeeded / multiplier)) : 27;
    if (!essence) return { kind: 'mine', target };
    return { kind: 'craft', rune: 'air', essence: Math.min(target, essence) };
}
