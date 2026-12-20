import { itemCount } from './item-requirements';
import { skillLevel } from './activity-requirements';
import { trainingItems } from './training-supplies';
import type { BotWorldState } from './types';

// skill_runecraft/configs/runecraft.dbrow. Each altar consumes all carried essence.
export const strikeRunes = {
    air: { rune: trainingItems.air, talisman: 1438, multiplier: 11 },
    mind: { rune: trainingItems.mind, talisman: 1448, multiplier: 14 },
} as const;
export const runeEssence = 1436;
export const runeMysteriesJournal = 7335;
export type StrikeRune = keyof typeof strikeRunes;
export type StrikeStep =
    | { kind: 'ready' | 'inspect' | 'quest' }
    | { kind: 'mine'; target: number }
    | { kind: 'craft'; rune: StrikeRune; essence: number }
    | { kind: 'drops'; target: StrikeRune | 'mind-talisman' };

/** Replan one step from observed stock. Thirteen pairs fit in one mining trip.
 * A single existing pair is sufficient to resume casting immediately. */
export function nextStrikeStep(state: BotWorldState): StrikeStep {
    const { air, mind } = strikeRunes;
    const held = (id: number) => itemCount(state.inventory, id);
    if (held(air.rune) && held(mind.rune)) return { kind: 'ready' };
    if (!state.bank.isOpen) return { kind: 'inspect' };
    const owns = (id: number) => held(id) + itemCount(state.bank.items, id);
    const a = owns(air.rune), m = owns(mind.rune);
    if (a && m) return { kind: 'ready' };
    const level = skillLevel(state, 'Runecraft');
    const bootstrap = !m && level < 2;
    const rune = !a || bootstrap ? 'air' : 'mind';
    const unlocked = state.questJournal?.[runeMysteriesJournal] === 'complete';
    const essence = owns(runeEssence);
    if (!unlocked && (!essence || (rune === 'air' && !owns(air.talisman)))) return { kind: 'quest' };
    if (!owns(strikeRunes[rune].talisman)) {
        if (!a) return { kind: 'drops', target: 'air' };
        if (!owns(mind.talisman)) return { kind: 'drops', target: 'mind-talisman' };
        // Runecraft 1 with no Air talisman after Rune Mysteries cannot yet craft Mind.
        return { kind: 'drops', target: 'mind' };
    }
    const pairs = Math.min(13, a || m || 13);
    const cost = (key: StrikeRune) => Math.ceil(pairs / (1 + Math.floor(level / strikeRunes[key].multiplier)));
    const airCost = !a ? cost('air') : bootstrap ? 1 : 0;
    const mindCost = !m && owns(mind.talisman) ? cost('mind') : 0;
    // Spend usable stock before leaving for the mine. Keep one for Mind when possible.
    if (!essence) return { kind: 'mine', target: airCost + mindCost };
    const spare = rune === 'air' && mindCost && essence > 1 ? 1 : 0;
    return { kind: 'craft', rune, essence: Math.min(rune === 'air' ? airCost : mindCost, essence - spare) };
}
