export const craftingMethods = {
    'spin-wool-bank': { label: 'Spin wool', item: { id: 1759, name: 'balls of wool' }, level: 1 },
    'spin-flax-bank': { label: 'Spin flax', item: { id: 1777, name: 'bow strings' }, level: 10 },
} as const;

export type CraftingMethod = keyof typeof craftingMethods;

export function isCraftingMethod(task: string): task is CraftingMethod {
    return Object.hasOwn(craftingMethods, task);
}
