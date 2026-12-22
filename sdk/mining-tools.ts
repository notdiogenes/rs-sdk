import { supplyCost } from './supply-planning';
import type { BotWorldState } from './types';

export const miningPickaxes = [
    { id: 1275, level: 41, name: 'Rune pickaxe' }, { id: 1271, level: 31, name: 'Adamant pickaxe' },
    { id: 1273, level: 21, name: 'Mithril pickaxe' }, { id: 1269, level: 6, name: 'Steel pickaxe' },
    { id: 1267, level: 1, name: 'Iron pickaxe' }, { id: 1265, level: 1, name: 'Bronze pickaxe' },
] as const;

type ToolState = {
    skills: readonly Pick<BotWorldState['skills'][number], 'name' | 'level' | 'baseLevel'>[];
    inventory: readonly { id: number }[];
    equipment: readonly { id: number }[];
    bank?: { isOpen: boolean; items: readonly { id: number; count: number }[] };
};

export function eligibleMiningPickaxes(state: Pick<ToolState, 'skills'>) {
    const mining = state.skills.find(skill => skill.name === 'Mining');
    const level = mining?.level ?? mining?.baseLevel ?? 1;
    return miningPickaxes.filter(pick => pick.level <= level);
}

export function carriesPickaxe(state: Pick<ToolState, 'inventory' | 'equipment'>, id: number) {
    return state.inventory.some(row => row.id === id) || state.equipment.some(row => row.id === id);
}

export function carriedMiningPickaxe(state: ToolState) {
    return eligibleMiningPickaxes(state).find(pick => carriesPickaxe(state, pick.id));
}

/** A supply trip can keep any usable tool. A dedicated mining run may upgrade
 * at an open bank. A closed bank never establishes that a replacement is needed. */
export function selectMiningPickaxe(state: ToolState, preference: 'keep' | 'upgrade' = 'keep') {
    const held = carriedMiningPickaxe(state);
    if (held && preference === 'keep') return { source: 'held', pickaxe: held } as const;
    if (!state.bank?.isOpen) return { source: 'inspect-bank' } as const;
    for (const pickaxe of eligibleMiningPickaxes(state)) {
        if (held?.id === pickaxe.id) return { source: 'held', pickaxe } as const;
        if (state.bank.items.some(row => row.id === pickaxe.id && row.count > 0)) {
            return { source: 'bank', pickaxe } as const;
        }
    }
    return { source: 'replacement' } as const;
}

// skill_mining/configs/pickaxes.obj and wiki/shops/nurmofs-pickaxe-shop.md
const quotes = {
    1265: [7, 1], 1267: [6, 140], 1269: [5, 500],
    1273: [4, 1300], 1271: [3, 3200], 1275: [2, 32000],
} as const;

export type MiningHorizon = { future?: number; travel: number };

/** Quote only affordable replacements. Distance is the routed detour in tile
 * equivalents. The bank visit and shop interaction still cost 8 + 2 work. */
export function miningComparison(state: ToolState, remaining: number, reserve: number, horizon: MiningHorizon) {
    const { future = 0, travel } = horizon;
    if (!state.bank?.isOpen || ![remaining, reserve, future, travel, remaining + future]
        .every(n => Number.isSafeInteger(n) && n >= 0) || !remaining) return;
    const owned = selectMiningPickaxe(state, 'upgrade').pickaxe;
    if (!owned) return;
    const budget = (state.bank.items.find(i => i.id === 995)?.count ?? 0) - reserve;
    const total = remaining + future;
    const baseline = total * quotes[owned.id][0];
    const options = [{ id: Number(owned.id), name: String(owned.name), price: 0, work: baseline, score: baseline }];
    let best = options[0]!;
    for (const tool of eligibleMiningPickaxes(state)) {
        if (tool.id === owned.id) break;
        const [rate, price] = quotes[tool.id];
        if (price > budget) continue;
        const work = rate * total;
        const score = supplyCost(work, 0, price, budget, 10 + travel);
        const candidate = { id: tool.id, name: tool.name, price, work, score };
        options.push(candidate);
        if (score < best.score || score === best.score && price < best.price) best = candidate;
    }
    return { id: best.id, price: best.price, saving: baseline - best.score, remaining, future, travel, options };
}

/** Without a route, only use the zero-distance lower bound to screen candidates. */
export function miningUpgrade(state: ToolState, remaining: number, reserve = 0, horizon: MiningHorizon = {travel:0}) {
    const comparison = miningComparison(state, remaining, reserve, horizon);
    return comparison?.saving ? comparison : undefined;
}
