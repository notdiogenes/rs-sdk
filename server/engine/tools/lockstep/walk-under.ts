import type { PopulationLog } from './population.js';
import type { InterventionLog } from './intervention.js';
import type { HoldStats } from './attack-hold.js';
import type { TickStats } from './tick-reply.js';
import type { Switch } from './hybrid.js';
import { coverStyle, selectCover, type CoverLog, type CoverPlan } from './cover-style.js';
import { equip, weapons } from './style-offense.js';
import { strikeTiming, type StrikeLog, type StrikePlan } from './single-strike.js';
import { pressureChoice, type ReleaseDecision, type ReleasePlan } from './offensive-release.js';
import type { InterceptLog } from './intercept.js';
import { response, type AdaptPlan, type Readout } from './adaptive.js';
import { DEEP } from './arena-map.js';
import { pursuitState } from './pursuit.js';
import type { MobileAction, MobileView } from './tactics.js';

export type Step = 'tight' | 'early';
// Learn returns relative to ordinary pressure, using only the impact view.
const choices = ['tight', 'early', 'adaptive'] as const;
type Option = 'pressure' | (typeof choices)[number];
type Differential = Option | { weights: number[][] };
export function postFreezeChoice(plan: Differential, features: number[]): Option {
    if (typeof plan === 'string') return plan;
    if (plan.weights.length !== choices.length) throw Error('Invalid post-freeze policies');
    let best = 0;
    let choice: Option = 'pressure';
    for (const [i, w] of plan.weights.entries()) {
        if (w.length !== features.length) throw Error('Invalid post-freeze features');
        const gain = features.reduce((s, x, j) => s + x * w[j], 0);
        if (!Number.isFinite(gain)) throw Error('Invalid post-freeze return');
        if (gain > best) {
            best = gain;
            choice = choices[i];
        }
    }
    return choice;
}

export type WalkPlan = { safety: number; adaptive?: AdaptPlan; differential?: Differential; release?: ReleasePlan; strike?: StrikePlan; cover?: CoverPlan } & (
    { probe: Step } | { weights: number[][]; margin: number }
);
export type StepLog = {
    population?: PopulationLog;
    switch?: Switch;
    rushTick?: number;
    pivotTick?: number;
    replyTick?: number;
    secondTick?: number;
    endSecond?: number;
    tickStats?: TickStats;
    holdStats?: HoldStats;
    intervention?: InterventionLog;
    backTick?: number;
    intercept?: InterceptLog;
    chaseBind?: number;
    earlyMeals?: number;
    specialPrayers?: number;
    mealBursts?: number;
    retreatTick?: number;
    readout?: Readout;
    choice?: Step | 'base';
    differential?: { tick: number; features: number[]; option: Option };
    release?: ReleaseDecision;
    strike?: StrikeLog;
    cover?: CoverLog;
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
    if (plan.strike !== undefined && plan.release) throw Error('Conflicting return policies');
    const timing = plan.strike !== undefined ? strikeTiming(plan.strike) : undefined;
    if (plan.cover && plan.strike === undefined) throw Error('Cover styles require strike timing');
    let cover: CoverLog | undefined;
    let lastWhip = -100;
    let strike: StrikeLog | undefined;
    const finish = plan.release && pressureChoice(plan.release);
    let read = plan.adaptive && response(plan.adaptive, plan.safety);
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
        observe(t: number, v: MobileView, retreat = 0) {
            if (!strike) timing?.observe(t, v, retreat);
            finish?.observe(t, v, retreat, shared && v.foe.distance > 0);
            if (v.caught || (v.incoming && v.impact)) root = t + (v.active.includes(12) ? 13 : 25);
            if (v.impact && !choice) {
                x = v.foeX!;
                z = v.foeZ!;
                const eligible = v.foe.distance === 1 && x >= DEEP.x && x <= DEEP.x + 3 && z === DEEP.z && v.z === z && t >= root;
                if (eligible && plan.differential) {
                    const features = pursuitState(v, plan.safety);
                    const option = postFreezeChoice(plan.differential, features);
                    if (log) log.differential = { tick: t, features, option };
                    if (option !== 'adaptive') read = undefined;
                    else if (!read) throw Error('Missing adaptive response');
                    choice = option === 'pressure' ? 'base' : option === 'adaptive' ? 'tight' : option;
                } else choice = eligible ? selectStep(plan, v) : 'base';
                if (log) log.choice = choice;
                if (choice === 'base') return;
                peek = v.x;
                end = t + (v.overhead === 32 ? 12 : 24);
                ready = t + 4;
                air = count(v, 556);
            }
            if (t >= end) return;
            if (v.foeX !== x || v.foeZ !== z || t < root) {
                if (strike) strike.stopped = t;
                end = 0;
                return;
            }
            const now = count(v, 556);
            if (timing && !strike && v.foe.distance === 0) {
                strike = timing.choose(t, v, end - t, ready - t);
                if (plan.cover) {
                    cover = selectCover(plan.cover, strike, v);
                    if (log) log.cover = cover;
                }
                if (log) log.strike = strike;
                read = undefined;
            }
            const trip = strike?.trips.at(-1);
            if (trip?.back !== undefined && trip.covered === undefined && v.foe.distance === 0) trip.covered = t;
            // An automatic staff swing also uses the one attack. Animation
            // 401 is human_blunt_pound (Zamorak staff), visible on a miss.
            if (trip && trip.fired === undefined && v.staffSwing && v.weapon === 2417) {
                trip.fired = t - 1;
                ready = t + 3;
                retry = 0;
            }
            if (cover && v.swing === 4151) lastWhip = t - 1;
            if (cover && cover.option !== 'reserve' && trip && trip.fired === undefined && v.swing) {
                trip.fired = t - 1;
                ready = t + (v.swing === 811 ? 2 : 3);
                retry = 0;
            }
            if (now < air) {
                if (trip && trip.fired === undefined) trip.fired = t - 1;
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
            if (t >= end || v.armed) return;
            const trip = strike?.trips.at(-1);
            if (strike && cover && cover.option !== 'reserve') {
                const style = coverStyle(cover.option);
                const open = cover.option.endsWith('Open');
                const id = weapons[style];
                if (!shared && trip?.fired !== undefined && !open) {
                    if (trip.final) return null;
                    trip.back ??= t;
                    return { walk: [x, z] };
                }
                if (style === 'flames' && (air < 1 || count(v, 554) < 4 || count(v, 565) < 2)) return;
                // Return first, then display darts for one input during recovery.
                // Use the same display tick with and without cover.
                if ((cover.option === 'bait' || cover.option === 'baitOpen') && v.weapon === 4151 &&
                    t - lastWhip === 2 && t + 2 < end) return equip(v, 811);
                if (v.weapon !== id) return equip(v, id);
                if (shared) {
                    if (t < ready - strike.lead || t + 1 >= end || ready >= end) return null;
                    // Allow an attack even if reserving a return would skip it.
                    const final = Math.max(t + 1, ready) + 2 >= end;
                    strike.trips.push({ out: t, final });
                    return { walk: [peek, z] };
                }
                if (t < ready) return null;
                return style === 'flames' ? { cast: v.foe.index, component: 1192 } : { attack: v.foe.index };
            }
            if (!shared && trip?.fired !== undefined) {
                trip.back ??= t;
                return { walk: [x, z] };
            }
            if (air < 1 || count(v, 554) < 4 || count(v, 565) < 2) return;
            if (strike) {
                if (shared) {
                    if (v.weapon !== 2417) {
                        const staff = v.pack!.find(item => item[1] === 2417);
                        return staff ? { equip: 2417, slot: staff[0] } : undefined;
                    }
                    // Leave room for the outward step, cast and return.
                    const departure = ready - strike.lead;
                    if (t < departure || Math.max(t + 1, ready) + 2 >= end) return null;
                    strike.trips.push({ out: t });
                    return { walk: [peek, z] };
                }
                if (!trip) return;
                if (t < ready || t < retry) return null;
                retry = t + 1;
                return { cast: v.foe.index, component: 1192 };
            }
            const wait = t < ready - (choice === 'early' ? 2 : 1) && t < end - 1;
            if (wait && !shared) {
                const decision = finish?.decide(t, v, end - t, ready - t);
                if (log && decision) log.release = decision;
                if (decision?.press) {
                    end = t;
                    return; // Fall through to pursuit now and for the rest of the freeze.
                }
                return { walk: [x, z] };
            }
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
