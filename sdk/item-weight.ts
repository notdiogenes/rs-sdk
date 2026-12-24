import itemWeights from './item-weights.json';
import type { InventoryItem } from './types';

type CarriedItem = Pick<InventoryItem, 'id' | 'count'>;

/** Signed effective grams per unit, including the engine's stackable exemption. */
export function itemWeightGrams(id: number): number | undefined {
    return itemWeights[id] ?? undefined;
}

/** Mirrors calculateRunWeight for the player's backpack and worn equipment.
 * Undefined means the local object metadata is incomplete, not zero weight. */
export function carriedWeightGrams(inventory: readonly CarriedItem[], equipment: readonly CarriedItem[]): number | undefined {
    let grams = 0;
    for (const item of [...inventory, ...equipment]) {
        const weight = itemWeightGrams(item.id);
        if (weight === undefined || !Number.isSafeInteger(item.count) || item.count <= 0) return undefined;
        grams += weight * item.count;
    }
    return grams;
}

/** The legacy packet truncates toward zero. Accept a precise projection only
 * when it agrees with that packet; missing/mismatched metadata stays unknown. */
export function observedWeightGrams(inventory: readonly CarriedItem[], equipment: readonly CarriedItem[],
    reportedKg: number | undefined): number | undefined {
    const grams = carriedWeightGrams(inventory, equipment);
    return grams !== undefined && reportedKg !== undefined && Math.trunc(grams / 1000) === reportedKg ? grams : undefined;
}
