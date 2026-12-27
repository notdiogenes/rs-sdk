import type { MobileView } from './tactics.js';

const arms = ['dagger', 'darts', 'flames'] as const;
type Arm = (typeof arms)[number];
export type Pursuit = { probe: Arm } | { weights: number[][]; margin: number };
export type PursuitLog = {
    tick: number;
    features: number[];
    arm: Arm | 'base';
    distance: number;
    attacks: number;
};

// Only a visible Entangle impact opens the window. No opponent ID, hidden HP,
// engine timers, future movement or seed enter the value function.
export function pursuitState(v: MobileView, safety: number) {
    const hp = v.foe.hp ?? 100;
    return [
        1,
        safety / 100,
        +!v.breakContact,
        +(hp <= 20),
        +(hp <= 35),
        +(v.hp < 40),
        +(v.hp >= hp),
        +(v.food.length > 0),
        +(v.foe.distance > 1),
        +(v.foe.distance >= 4),
        +(v.overhead === 8),
        +(v.overhead === 16),
        +(v.overhead === 32),
        +(v.weapon === 2417),
        +(v.weapon === 811),
        +((v.energy ?? 0) >= 25),
        +(v.foe.weapon === 2417),
        +(v.foe.weapon === 811)
    ];
}

export function pursuitController(plan: Pursuit & { safety: number }, log?: { pursuit?: PursuitLog }) {
    let window: PursuitLog | undefined;
    let end = 0;
    return {
        observe(tick: number, v: MobileView) {
            if (!v.impact || window) return false;
            const features = pursuitState(v, plan.safety);
            let arm: PursuitLog['arm'] = 'base';
            if ('probe' in plan) arm = plan.probe;
            else {
                if (plan.weights.length !== arms.length) throw Error('Invalid pursuit arms');
                let best = plan.margin;
                for (const [i, weights] of plan.weights.entries()) {
                    if (weights.length !== features.length) throw Error('Invalid pursuit dimension');
                    const score = features.reduce((sum, x, j) => sum + x * weights[j], 0);
                    if (score > best) {
                        arm = arms[i];
                        best = score;
                    }
                }
            }
            window = { tick, features, arm, distance: v.foe.distance, attacks: 0 };
            if (log) log.pursuit = window;
            // Include the first six ticks of potential flight after the estimated thaw.
            end = tick + (v.overhead === 32 ? 12 : 24) + 6;
            return arm !== 'base';
        },
        choose(tick: number, v: MobileView, usable: boolean[]) {
            if (!window || window.arm === 'base' || tick >= end) return;
            // Attack packets request normal pathfinding. Chase outside dart range.
            if (window.arm === 'dagger' || v.foe.distance > 5) return v.energy! >= 25 ? 3 : 0;
            const style = window.arm === 'darts' ? 1 : 2;
            if (usable[style]) return style;
        },
        attack(tick: number) {
            if (window && tick < end) window.attacks++;
        }
    };
}
