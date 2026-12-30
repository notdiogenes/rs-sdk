// Local v9 policy. The base keeps one Pursuit history for the whole fight.
// No seed, panel, opponent identity, input stream or referee state here.
import { pressure, type Pressure } from './saradomin.js';
import { EDGE_Z } from './arena-map.js';
import { leadTile } from './breakaway.js';
import { concealed } from './counterplay.js';
import type { View } from './duel.js';
import { variant } from './encounter.js';
import type { MobileAction, MobileView } from './tactics.js';

export type Rule = { key: 'reserve' | 'gap' | 'tick' | 'protection' | 'enemy' | 'prayer'; min: number; below: boolean };
export type Successor = {
    step: Rule;
    stairs: Rule;
    delay: boolean;
    reacquire?: boolean;
    reentry?: boolean | 'rapid';
    recast?: boolean;
    pressure?: Pressure;
};
export type State = Record<Rule['key'], number>;
type Decide = (t: number, input: View) => MobileAction;
export type Decisions = { hold?: State; climb?: State; steps: number; spells: number; follows: number };
export const decisionLog = (): Decisions => ({ steps: 0, spells: 0, follows: 0 });

export function enabled(s: State, rule: Rule) {
    return s[rule.key] < rule.min === rule.below;
}

export function state(tick: number, v: MobileView): State {
    return {
        tick,
        reserve: v.hp + 20 * v.food.length,
        gap: v.foe.distance,
        protection: v.overhead!,
        enemy: v.foe.hp ?? 100,
        prayer: v.points
    };
}

// Decide on the last visible snapshot at a stair, never on the hidden floor.
// Commit for this chase, with an independent survival check on every crossing.
export function stairDecision(model: Successor, log: Decisions, alwaysFollow = false) {
    return (t: number, last: MobileView) => {
        const current = state(t, last);
        log.climb ??= current;
        const go = alwaysFollow || (enabled(log.climb, model.stairs) && current.reserve >= 40 && last.hp > 20);
        if (go) log.follows++;
        return go;
    };
}

export function successor(
    model: Successor,
    dm: boolean,
    pursuit: Decide,
    log: { changes: number },
    detail: Decisions,
    send: (a: MobileAction) => void
): Decide {
    if (model.pressure) {
        const pending: MobileAction[] = [];
        const inner = successor({ ...model, pressure: undefined }, dm, pursuit, log, detail, a => pending.push(a));
        return pressure(model.pressure, inner, pending, send, log);
    }
    let start = 0,
        low = Infinity,
        lastSouth = -100,
        thaw = -1,
        rooted = -1;
    let x = 0,
        z = 0,
        ready = 0,
        nature = 200,
        air = 200,
        energy = 100;
    let step = false;
    const plan: Decide = (t, input) => {
        const v = input as MobileView;
        const a = pursuit(t, v);
        const X = v.foeX!,
            Z = v.foeZ!;
        if (!start) start = Z;
        if (Z < low) {
            low = Z;
            if (start - Z >= 2) lastSouth = t;
        }
        const count = (id: number) => v.pack!.find(s => s[1] === id)?.[2] ?? 0;
        if (count(561) < nature || [1, 5].includes(air - count(556))) ready = t + 4;
        else if (v.swing === 4151) ready = t + 3;
        nature = count(561);
        air = count(556);
        const busy = v.energy! < energy;
        energy = v.energy!;
        if (v.caught) rooted = t + (v.active.includes(12) ? 12 : 24);
        if (v.impact) {
            x = X;
            z = Z;
            thaw = t + (v.overhead === 32 ? 12 : 24);
            // Reconsider eligibility on every confirmed catch. One learned
            // commitment per fight avoids changing strategy during a hold.
            step = !!v.breakContact && t - lastSouth <= 10 && Z <= start - 2 && Z <= low + 1 && !!leadTile(v, 1);
            if (step) {
                detail.hold ??= state(t, v);
                step = enabled(detail.hold, model.step);
            }
        }
        // The visible impact arrives with one tick of the hold elapsed.
        // A southbound runner outside melee range can leave spell range
        // during the three separate preparation inputs. Bundle them here.
        if (
            model.recast &&
            !dm &&
            v.breakContact &&
            detail.hold &&
            Z < z &&
            t === thaw + 4 &&
            t >= ready &&
            !busy &&
            !v.armed &&
            v.hp > 1 &&
            v.foe.distance > 0 &&
            v.foe.distance <= 9 &&
            count(561) >= 4 &&
            count(555) >= 5 &&
            count(557) >= 5 &&
            !(
                a &&
                ('eat' in a || 'special' in a || 'charge' in a || 'pray' in a || ('walk' in a && a.walk[1] < (v.duelFloor ?? EDGE_Z)))
            )
        ) {
            log.changes++;
            return { cast: v.foe.index, component: 1592 };
        }
        if (X !== x || Z !== z || t >= thaw - 4) step = false;
        if (
            !step ||
            t < rooted ||
            busy ||
            v.armed ||
            v.hp <= 1 ||
            !air ||
            count(565) < 2 ||
            count(554) < 4 ||
            (a &&
                ('eat' in a ||
                    'special' in a ||
                    'charge' in a ||
                    'pray' in a ||
                    'cast' in a ||
                    ('walk' in a && a.walk[1] < (v.duelFloor ?? EDGE_Z))))
        )
            return a;
        const change = (next: MobileAction) => {
            if (JSON.stringify(a) !== JSON.stringify(next)) log.changes++;
            return next;
        };
        if (v.foe.distance === 0) {
            if (t < ready - 1) return change(null);
            const tile = leadTile(v, 1);
            if (!tile) return a;
            detail.steps++;
            return change({ walk: tile });
        }
        if (v.foe.distance > 1 || t < ready) return change({ walk: [x, z] });
        if (v.overhead === 32) return a;
        detail.spells++;
        return change({ cast: v.foe.index, component: 1192 });
    };
    const masked = concealed(plan, log, send, dm && model.delay ? 'lateKit' : 'conceal');
    // This outer display must remain visible. The inner plan hides real casts.
    if (!dm) return masked;
    const duel = variant('staff', masked, log);
    if (!model.reacquire) return duel;
    // A target breaking sight at a staircase can disappear again before
    // a feint completes. Discard any stale queued cast and skip the display.
    const resume = concealed(
        (t, input) => {
            const v = input as MobileView;
            const a = plan(t, v);
            if (v.armed || v.hp <= 1 || (a && ('eat' in a || 'special' in a || 'charge' in a || 'pray' in a))) return a;
            const d = v.foe.distance;
            if (!d) return { attack: v.foe.index };
            const n = (id: number) => v.pack!.find(s => s[1] === id)?.[2] ?? 0;
            if (d > 9 || v.overhead === 32 || !n(556) || n(565) < 2 || n(554) < 4) return a;
            if (t < ready) return null;
            log.changes++;
            return { cast: v.foe.index, component: 1192 };
        },
        log,
        send,
        'conceal'
    );
    return (t, v) => (detail.follows ? resume(t, v) : duel(t, v));
}
