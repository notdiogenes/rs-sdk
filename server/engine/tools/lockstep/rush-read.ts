import type { Freeze } from './freeze.js';
import { profile } from './opponent.js';
import type { MobileView } from './tactics.js';

export type RushRead = {
    tick: number;
    delay: number;
    prefixes: number[][];
    recheck?: { tick: number; delay: number; cues: number[][] };
    freeze: Extract<Freeze, { weights: number[] }>;
};

// The opener was fitted on Frontier. The optional second read was fitted
// separately on post-switch observations. Never re-enter after returning.
export function rushRead(plan: RushRead, log?: { rushTick?: number; backTick?: number }) {
    const { tick, delay, prefixes, recheck } = plan;
    if (!Number.isInteger(tick) || tick < 0 || tick > 10 || ![0, 2].includes(delay) ||
        !prefixes.length || prefixes.some(p => p.length !== 5 * (tick + 1) || !p.every(Number.isFinite)))
        throw Error('Invalid Rush opening');
    if (recheck && (!Number.isInteger(recheck.tick) || recheck.tick <= tick + delay || recheck.tick > 24 ||
        ![0, 2, 6].includes(recheck.delay) || !recheck.cues.length ||
        recheck.cues.some(c => c.length !== 5 || !c.every(Number.isFinite))))
        throw Error('Invalid Rush recheck');
    const observe = profile();
    const cue = (t: number, v: MobileView) => {
        const x = observe(t, v);
        return [x[2], x[3], x[5], x[6], x[9]];
    };
    let backAt = Infinity;
    const seen: number[] = [];
    let match = false;
    return (t: number, v: MobileView) => {
        if (t <= tick) {
            // Distance, weapon class, overhead, dagger and incoming spell.
            seen.push(...cue(t, v));
            if (t === tick && seen.length === 5 * (tick + 1))
                match = prefixes.some(p => p.every((value, i) => value === seen[i]));
        }
        if (!match || t < tick + delay) return;
        if (log) log.rushTick ??= t;
        if (recheck && t === recheck.tick) {
            const frame = cue(t, v);
            if (recheck.cues.some(c => c.every((x, i) => x === frame[i]))) backAt = t + recheck.delay;
        }
        if (t >= backAt) {
            if (log) log.backTick ??= t;
            return;
        }
        return plan.freeze;
    };
}
