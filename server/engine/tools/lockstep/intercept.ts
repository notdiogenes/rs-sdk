import type { MobileView } from './tactics.js';
import type { StepLog } from './walk-under.js';

const options = ['bind', 'chase'] as const;
type Choice = 'base' | (typeof options)[number];
export type InterceptPlan = { signal?: boolean } & ({ probe: Choice } | { weights: number[][]; margin: number });
export type InterceptLog = { tick: number; features: number[]; choice: Choice };

export function selectIntercept(plan: InterceptPlan, features: number[]): Choice {
    if ('probe' in plan) return plan.probe;
    if (plan.weights.length !== options.length) throw Error('Invalid interception actions');
    let best = plan.margin;
    let choice: Choice = 'base';
    for (const [i, w] of plan.weights.entries()) {
        if (w.length !== features.length) throw Error('Invalid interception features');
        const gain = features.reduce((total, f, j) => total + f * w[j], 0);
        if (gain > best) {
            choice = options[i];
            best = gain;
        }
    }
    return choice;
}

// One decision before the normal freeze. All three alternatives see the
// same frame. Only the bench records which opponent actually fled later.
export function interception(plan: InterceptPlan, log?: StepLog) {
    let done = false,
        until = -1,
        lastZ: number | undefined,
        south = -10;
    return {
        observe(tick: number, v: MobileView) {
            if (v.impact) done = true;
            if (v.foeZ !== undefined && lastZ !== undefined && v.foeZ < lastZ) south = tick;
            lastZ = v.foeZ;
        },
        finish() {
            done = true;
        },
        choose(tick: number, v: MobileView, retreat: number, meal: number): Choice {
            const { hp, distance } = v.foe;
            if (done || !v.breakContact || hp === null || hp <= 0 || distance < 1 || distance > 9) return 'base';
            const leaving = tick - south <= 2;
            if (until >= 0) {
                if (tick >= until) return 'base';
                return leaving && distance > 1 && !v.armed ? 'bind' : 'chase';
            }
            // The signal model reserves the single decision for an imminent
            // retreat or a visible step toward safety, even at higher HP.
            if (v.armed) return 'base';
            if (plan.signal ? !leaving && retreat < 0.15 : hp > 55 || (hp > 42 && !leaving && retreat < 0.06))
                return 'base';
            const features = [
                1,
                hp / 55,
                v.hp / 99,
                distance / 9,
                +leaving,
                +(distance > 1),
                retreat,
                meal,
                +(v.weapon === 2417),
                +(v.weapon === 811),
                +(v.overhead === 8),
                +(v.overhead === 32),
                +((v.energy ?? 0) >= 25),
                +(hp <= 30),
                +(v.food.length === 0)
            ];
            const choice = selectIntercept(plan, features);
            if (log) log.intercept = { tick, features, choice };
            if (choice === 'chase') until = tick + 8;
            else done = true;
            return choice;
        }
    };
}
