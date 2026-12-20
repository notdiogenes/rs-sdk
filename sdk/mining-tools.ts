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
