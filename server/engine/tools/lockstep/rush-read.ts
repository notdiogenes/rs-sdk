import type { Freeze } from './freeze.js';
import { profile } from './opponent.js';
import type { MobileView } from './tactics.js';

export type RushRead = {
    tick: number;
    delay: number;
    prefixes: number[][];
    freeze: Extract<Freeze, { weights: number[] }>;
};

// Make one decision on the Frontier trajectory. Once we change our actions,
// later observations no longer come from the trajectories used for fitting.
export function rushRead(plan: RushRead, log?: { rushTick?: number }) {
    const { tick, delay, prefixes } = plan;
    if (!Number.isInteger(tick) || tick < 0 || tick > 10 || ![0, 2].includes(delay) ||
        !prefixes.length || prefixes.some(p => p.length !== 5 * (tick + 1) || !p.every(Number.isFinite)))
        throw Error('Invalid Rush opening');
    const observe = profile();
    const seen: number[] = [];
    let match = false;
    return (t: number, v: MobileView) => {
        if (t <= tick) {
            const x = observe(t, v);
            // Distance, weapon class, overhead, dagger and incoming spell.
            seen.push(x[2], x[3], x[5], x[6], x[9]);
            if (t === tick && seen.length === 5 * (tick + 1))
                match = prefixes.some(p => p.every((value, i) => value === seen[i]));
        }
        if (!match || t < tick + delay) return;
        if (log) log.rushTick ??= t;
        return plan.freeze;
    };
}
