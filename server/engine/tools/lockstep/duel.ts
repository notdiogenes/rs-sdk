// No engine state imports here. Both Lite and the local worker call this policy
// once per fighter with only that fighter's current client-visible information.
export type View = {
    dead: boolean;
    hp: number;
    maxHp: number;
    weapon: number | null;
    food: number[]; // backpack slots containing a shark
    foe: { index: number; distance: number; weapon: number | null; hp: number | null; maxHp: number | null };
    hits: { type: 'damage_taken' | 'damage_dealt'; damage: number }[];
};
export type Action = { attack: number } | { eat: number } | null;
// human_death in server/content/pack/seq.pack. The regeneration timer can
// raise HP to one in the same tick that a lethal hit queues death.
export const HUMAN_DEATH = 836;
export const SHARK = 385;
export const EAT_INTERVAL = 3; // next permitted normal-food tick after a request

export type MealPolicy = [number, number, number];

export function fighter(safety: number, policy?: MealPolicy) {
    if (!Number.isInteger(safety) || safety < 0 || safety > 100) throw Error('Expected safety 0..100');
    let nextEat = 0;
    let resume = true;
    // Explicit scripted baseline for comparing policies, not a learned threshold.
    let threshold = policy?.[0] ?? 18 + Math.round(0.56 * safety);
    return (tick: number, view: View): Action => {
        if (view.dead || view.hp <= 0) return null;
        if (tick >= nextEat && view.food.length && view.hp <= threshold && view.hp < view.maxHp) {
            if (policy && view.food.length === 2) {
                // Commit the next option using only the last visible health at this decision.
                threshold = policy[view.foe.hp !== null && view.foe.hp <= 45 ? 1 : 2];
            }
            nextEat = tick + EAT_INTERVAL;
            resume = true;
            return { eat: view.food[0] };
        }
        if (resume) {
            resume = false;
            return { attack: view.foe.index };
        }
        return null;
    };
}
