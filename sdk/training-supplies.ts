import { itemCount } from './item-requirements';
import type { BotWorldState } from './types';

export const trainingItems = {
    bones: 526, bigBones: 532, mind: 558, air: 556, logs: 1511, tinderbox: 590,
    unidentifiedGuam: 199, guam: 249, water: 227, unfinished: 91, newt: 221, attack: 121, gem: 4155,
} as const;

type SupplyState = Pick<BotWorldState, 'inventory' | 'bank'>;

/** Prefer work already in progress. Inspect the bank before ruling out a recipe. */
export function nextGuamStep(state: SupplyState) {
    const { unfinished, newt, guam, water, unidentifiedGuam, attack } = trainingItems;
    const has = (id: number) => itemCount(state.inventory, id) > 0;
    if (has(unfinished) && has(newt)) return { kind: 'mix', first: newt, second: unfinished, output: attack } as const;
    if (has(guam) && has(water) && has(newt)) return { kind: 'mix', first: guam, second: water, output: unfinished } as const;
    if (has(unidentifiedGuam)) return { kind: 'identify', first: unidentifiedGuam, output: guam } as const;
    if (!state.bank.isOpen) return { kind: 'inspect' } as const;
    const owns = (id: number) => has(id) || itemCount(state.bank.items, id) > 0;
    const recipe = owns(unfinished) ? [unfinished, newt] : owns(guam) && owns(water) ? [guam, water, newt] : [];
    if (recipe.length && owns(newt)) return { kind: 'withdraw', items: recipe } as const;
    if (owns(unidentifiedGuam)) return { kind: 'withdraw', items: [unidentifiedGuam] } as const;
    if (recipe.length) return { kind: 'buy', items: recipe.filter(id => id !== newt) } as const;
    return { kind: 'blocked', reason: owns(guam) ? 'vial of water' : 'guam or unfinished guam potion' } as const;
}

export function slayerTrainer({ target, remaining }: { target: string | null | undefined; remaining: number }) {
    if (!target || remaining <= 0) throw new Error('Slayer needs a current assignment.');
    if (/^otherworldly beings$/i.test(target)) return 'slay-otherworldly-beings';
    if (/^bronze dragons$/i.test(target)) return 'slay-bronze-dragons';
    throw new Error(`No Slayer trainer registered for ${target} (${remaining} remaining).`);
}
