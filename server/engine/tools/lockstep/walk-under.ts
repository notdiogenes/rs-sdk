import type { InterceptLog } from './intercept.js';
import { response, type AdaptPlan, type Readout } from './adaptive.js';
import { DEEP } from './arena-map.js';
import { pursuitState } from './pursuit.js';
import type { MobileAction, MobileView } from './tactics.js';

export type Step = 'tight' | 'early';
export type WalkPlan = { safety: number; adaptive?: AdaptPlan } & (
    { probe: Step } | { weights: number[][]; margin: number }
);
export type StepLog = {
    intercept?: InterceptLog;
    chaseBind?: number;
    earlyMeals?: number;
    specialPrayers?: number;
    mealBursts?: number;
    retreatTick?: number;
    readout?: Readout;
    choice?: Step | 'base';
    shared: number;
    peeks: number;
    blocked: number;
    casts: number;
};
export const stepLog = (): StepLog => ({ shared: 0, peeks: 0, blocked: 0, casts: 0 });

// Opponent simulation only. A delayed player must see the target step off
// their tile before requesting a fresh attack. Queued attacks still resolve.
export function reaction(delay: number, log?: StepLog) {
    if (!Number.isInteger(delay) || delay < 0 || delay > 3) throw Error('Bad reaction delay');
    let hidden = false,
        ready = 0,
        until = 0;
    return (tick: number, v: MobileView) => {
        if (v.caught) until = tick + 24;
        const overlap = tick < until && v.foe.distance === 0;
        if (hidden && !overlap) ready = tick + delay;
        hidden = overlap;
        const waiting = hidden || tick < ready;
        if (!hidden && waiting && log) log.blocked++;
        return waiting;
    };
}

export function selectStep(plan: WalkPlan, view: MobileView): Step | 'base' {
    if ('probe' in plan) return plan.probe;
    const x = pursuitState(view, plan.safety);
    if (plan.weights.length !== 2) throw Error('Invalid walk-under arms');
    let best = plan.margin;
    let action: Step | 'base' = 'base';
    for (const [i, w] of plan.weights.entries()) {
        if (w.length !== x.length) throw Error('Invalid walk-under features');
        const gain = x.reduce((total, f, j) => total + f * w[j], 0);
        if (gain > best) {
            best = gain;
            action = i ? 'early' : 'tight';
        }
    }
    return action;
}

// Estimate spell recovery from rune use. Stay on the target tile until
// one or two ticks before the next cast, then return as soon as it launches.
export function walkUnder(plan: WalkPlan, log?: StepLog) {
    const read = plan.adaptive && response(plan.adaptive, plan.safety);
    let end = 0,
        ready = 0,
        root = 0,
        retry = 0;
    let x = 0,
        z = 0,
        peek = 0,
        air = 0;
    let shared = false;
    let choice: Step | 'base' | undefined;
    const count = (v: MobileView, id: number) => v.pack!.find(i => i[1] === id)?.[2] ?? 0;
    return {
        observe(t: number, v: MobileView) {
            if (v.caught || (v.incoming && v.impact)) root = t + (v.active.includes(12) ? 13 : 25);
            if (v.impact && !choice) {
                x = v.foeX!;
                z = v.foeZ!;
                choice =
                    v.foe.distance === 1 && x >= DEEP.x && x <= DEEP.x + 3 && z === DEEP.z && v.z === z && t >= root
                        ? selectStep(plan, v)
                        : 'base';
                if (log) log.choice = choice;
                if (choice === 'base') return;
                peek = v.x;
                end = t + (v.overhead === 32 ? 12 : 24);
                ready = t + 4;
                air = count(v, 556);
            }
            if (t >= end) return;
            if (v.foeX !== x || v.foeZ !== z || t < root) {
                end = 0;
                return;
            }
            const now = count(v, 556);
            if (now < air) {
                ready = t + 4;
                retry = 0;
                if (log) log.casts++;
            }
            air = now;
            if (log && v.foe.distance === 0) log.shared++;
            if (log && shared && v.foe.distance > 0) log.peeks++;
            const decision = read?.(t, v, shared && v.foe.distance > 0, end - t);
            if (decision && log) log.readout = decision;
            if (decision?.release) end = t;
            shared = v.foe.distance === 0;
        },
        act(t: number, v: MobileView): MobileAction | undefined {
            if (t >= end || v.armed || air < 1 || count(v, 554) < 4 || count(v, 565) < 2) return;
            const wait = t < ready - (choice === 'early' ? 2 : 1) && t < end - 1;
            if (wait && !shared) return { walk: [x, z] };
            if (!wait && shared) return { walk: [peek, z] };
            if (v.weapon !== 2417) {
                const staff = v.pack!.find(item => item[1] === 2417);
                if (staff) return { equip: 2417, slot: staff[0] };
                return;
            }
            if (wait || t < ready || t < retry) return null;
            retry = t + 2;
            return { cast: v.foe.index, component: 1192 };
        }
    };
}
