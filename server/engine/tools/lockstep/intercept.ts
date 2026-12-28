import type { MobileView } from './tactics.js';
import type { StepLog } from './walk-under.js';

const options = ['bind', 'chase'] as const;
type Choice = 'base' | (typeof options)[number];
export type InterceptPlan = { signal?: boolean; pure?: boolean; reconsider?: 1 | 2 } & ({ probe: Choice } | { weights: number[][]; margin: number });
type Decision = { tick: number; features: number[]; choice: Choice };
export type InterceptLog = Decision & { due?: number; second?: Decision };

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
        due = -1,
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
            // If a higher priority action took the exact retry tick, the offer has expired.
            if (due >= 0 && tick !== due) return 'base';
            if (done || !v.breakContact || hp === null || hp <= 0 || distance < 1 || distance > 9) return 'base';
            const leaving = tick - south <= 2;
            if (until >= 0) {
                if (tick >= until) return 'base';
                if (!plan.pure && leaving && distance > 1 && !v.armed) {
                    if (log) log.chaseBind ??= tick;
                    return 'bind';
                }
                return 'chase';
            }
            // The signal model reserves the single decision for an imminent
            // retreat or a visible step toward safety, even at higher HP.
            if (v.armed) return 'base';
            if (plan.signal ? !leaving && retreat < 0.15 : hp > 55 || (hp > 42 && !leaving && retreat < 0.06)) return 'base';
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
            if (plan.reconsider && due < 0) {
                due = tick + plan.reconsider;
                if (log) log.intercept = { tick, features, choice: 'base', due };
                return 'base'; // Ordinary pressure, including the usual freeze decision.
            }
            const choice = selectIntercept(plan, features);
            if (log) {
                if (due >= 0 && log.intercept) log.intercept.second = { tick, features, choice };
                else log.intercept = { tick, features, choice };
            }
            due = -1;
            if (choice === 'chase') until = tick + 8;
            else done = true;
            return choice;
        }
    };
}
