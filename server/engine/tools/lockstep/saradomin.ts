import { frozenRange, type RangePolicy, type RangeLog } from './frozen-range.js';
import { reversalWindow, spacingTile, type ReversalPlan } from './reversal.js';
import { counterplay } from './ice-counter.js';
import { castWindow, iceAction, iceClock, iceBait, iceSeparation, type IcePlan } from './ice.js';
// Keep existing decisions in their trained equipment roles. Translate at
// the input boundary only. There are no phantom darts, spears or daggers.
import { castRecovery, type Line } from './cast-recovery.js';
import { blueTactics, type Blue } from './blue-tactics.js';
import { lateRetreat, retreat, type RetreatRule } from './retreat.js';
import { intercept, type Intercept } from './sara-chase.js';
import { equip } from './style-offense.js';
import { EDGE_Z } from './arena-map.js';
import type { View } from './duel.js';
import type { MobileAction, MobileView } from './tactics.js';

export const ANCIENT_STAFF = 4675;

function role(id: number) {
    return id === 2415 || id === ANCIENT_STAFF ? 2417 : id === 2497 ? 4087 : id === 3387 ? 4091 : id;
}

export function kitView(input: View): MobileView {
    const v = input as MobileView;
    return {
        ...v,
        energy: 0,
        armed: false,
        weapon: role(v.weapon!),
        spare: role(v.spare),
        worn: v.worn!.map(role),
        pack: v.pack!.map(([slot, id, count]) => [slot, role(id), count]),
        foe: { ...v.foe, weapon: v.foe.weapon === 2415 || v.foe.weapon === ANCIENT_STAFF ? 2417 : v.foe.weapon }
    };
}

export function kitAction(a: MobileAction, staff = 2415): MobileAction {
    if (!a) return null;
    if ('cast' in a && a.component === 1192) return { ...a, component: 1190 };
    if ('equip' in a) {
        const id = a.equip;
        return { ...a, equip: id === 2417 ? staff : id === 4087 ? 2497 : id === 4091 ? 3387 : id };
    }
    return a;
}

export function onKit(base: (t: number, v: View) => MobileAction, staff = 2415) {
    return (t: number, v: View) => kitAction(base(t, kitView(v)), staff);
}

export type Pressure = {
    display: number;
    cast: 'never' | 'guard' | 'mix' | 'always';
    opener: boolean;
    // New trials only. Count consecutive observed melee protections.
    guardTicks?: number;
    closeGuard?: boolean;
    intercept?: Intercept;
    retreat?: RetreatRule;
    lateIntercept?: boolean;
    reversal?: ReversalPlan;
    frozenRange?: RangePolicy;
    disengage?: boolean;
    blue?: Blue;
    ice?: IcePlan;
    recover?: boolean;
    sight?: Line;
    predictMelee?: boolean;
};
type Decide = (t: number, v: View) => MobileAction;

// Duel timing overlay. The V9 controller still owns healing, fleeing, confirmed
// holds and pursuit. Use visible animations and inventory deltas for timing.
export function pressure(
    rule: Pressure,
    base: Decide,
    queued: MobileAction[],
    send: (a: MobileAction) => void,
    log: RangeLog & { changes: number; reversals?: number[]; spacing?: number[]; breaks?: number[]; counters?: number[][]; commits?: number; returns?: number; onset?: number; chaseTicks?: number; estimates?: number[]; repairs?: number[]; freezeOrders?: number[]; shadow?: number[]; remaining?: number[] }
): Decide {
    let ready = 0,
        origin = 0,
        lastAir = 0,
        lastNature = 0,
        lastBlood = 0,
        charged = false;
    const recovery = rule.recover && rule.sight && rule.intercept?.walkable
        ? castRecovery(rule.intercept.walkable, rule.sight) : undefined;
    const range = rule.frozenRange && frozenRange(rule.frozenRange, log);
    const observeTurn = rule.reversal && reversalWindow(rule.reversal.duration);
    const observeBreak = rule.lateIntercept && lateRetreat();
    const reader = rule.ice?.counter && counterplay(rule.ice.counter);
    const bait = rule.ice?.duel?.bait ? iceBait(rule.ice.duel.bait, rule.ice.duel.staffTicks) : undefined;
    const opening = rule.ice?.duel?.switchTicks ? castWindow(rule.ice.duel.switchTicks) : undefined;
    const separate = rule.ice && iceSeparation();
    const clock = rule.ice && iceClock();
    const controller = rule.blue && blueTactics(rule.blue);
    let attributed = 0;
    let previousGap = Infinity, lastX = 0, lastZ = 0, stationary = 0, counter = -100;
    let confirm = rule.retreat && retreat(rule.retreat);
    const order = (t: number) => { (log.freezeOrders ??= []).push(t); };
    let pursue = rule.intercept && intercept(rule.intercept, order);
    let guarded = 0;
    let swings = 0,
        chase = false,
        rooted = -1,
        prayer = -5;
    return (t, input) => {
        const v = input as MobileView;
        const returned = observeTurn?.(t, v.foeZ!);
        const fleeing = observeBreak && observeBreak(t, v);
        if (fleeing) (log.breaks ??= []).push(t);
        const left = v.freezeLeft ?? clock?.(t, v);
        const choice = controller?.(t, v);
        const switched = opening?.(t, v);
        const reaction = reader?.(t, v, choice?.lead);
        if (reaction && (reaction.cycling || reaction.replying || reaction.suspended)) {
            (log.counters ??= []).push([t, +reaction.replying, +reaction.cycling, +reaction.protect,
                +reaction.suspended, +(reaction.guard !== undefined), choice?.lead ?? 0]);
        }
        // Keep observing staff changes even when counterplay already requests magic.
        // Legacy bait counters still pause during those overrides.
        const timed = rule.ice?.duel?.staffTicks && bait ? bait(v) : undefined;
        const expectSpell = reaction?.protect || (timed ?? bait?.(v));
        const exit = separate?.(v, rule.intercept?.walkable);
        if (choice) (log.estimates ??= []).push(choice.lead);
        if (choice?.meals !== undefined) {
            for (const h of v.hits) if (h.type === 'damage_dealt') attributed += h.damage;
            (log.shadow ??= []).push(v.hp + 20 * v.food.length - Math.max(0,139-attributed));
            (log.remaining ??= []).push(choice.meals);
        }
        const gapNow = v.foe.distance;
        const incoming = rule.predictMelee && v.foe.weapon === 4151 && gapNow <= 3 &&
            (gapNow < previousGap && previousGap < Infinity || previousGap <= 1);
        previousGap = gapNow;
        if (rule.disengage) {
            stationary = v.foeX === lastX && v.foeZ === lastZ && gapNow <= 1 ? stationary + 1 : 0;
            lastX = v.foeX!;
            lastZ = v.foeZ!;
            if (gapNow <= 1 && v.hits.some(h => h.type === 'damage_taken')) counter = t;
        }
        guarded = v.overhead === 8 ? guarded + 1 : 0;
        queued.length = 0;
        const planned = base(t, input);
        const count = (id: number) => v.pack!.find(it => it[1] === id)?.[2] ?? 0;
        const air = count(556),
            nature = count(561),
            blood = count(565);
        if (rule.ice && blood < lastBlood) ready = t + 4;
        if (lastAir - air === 4 || nature < lastNature) ready = t + 4;
        if (lastBlood - blood === 3) charged = true;
        if (v.swing === 4151) {
            ready = t + 3;
            swings++;
        }
        if (v.weaponDelay !== undefined) ready = t + v.weaponDelay;
        if (v.caught && (!v.iceCaught || t >= rooted + 5)) rooted = t + (v.iceCaught ?? (v.active.includes(12) ? 12 : 24));
        lastAir = air;
        lastNature = nature;
        lastBlood = blood;
        if (!origin) origin = v.foeZ!;
        if (v.breakContact) {
            // A stationary counterattack can end pursuit far from the departure point.
            // Clear the old path so a subsequent retreat needs fresh movement.
            if (rule.disengage && chase && stationary >= (choice?.contact ?? 5) && t - counter <= 4 && rule.retreat)
                confirm = retreat(rule.retreat);
            const following = confirm ? confirm(v.foeZ!) : chase || v.foeZ! <= origin - 2;
            if (following && !chase) {
                log.commits = (log.commits ?? 0) + 1;
                log.onset ??= t;
            }
            if (!following && chase) {
                log.returns = (log.returns ?? 0) + 1;
                if (rule.intercept) pursue = intercept(rule.intercept, order);
            }
            chase = following;
            if (chase) log.chaseTicks = (log.chaseTicks ?? 0) + 1;
        }
        if (
            (chase && !pursue) ||
            v.dead ||
            v.hp <= 1 ||
            v.z < (v.duelFloor ?? EDGE_Z) ||
            (planned && ('eat' in planned || ('walk' in planned && planned.walk[1] < (v.duelFloor ?? EDGE_Z))))
        ) {
            queued.forEach(send);
            return planned;
        }
        log.changes++;
        const swap = (id: number) => {
            const a = equip(v, id);
            if (a) send(a);
        };
        const guard = rule.ice?.duel?.prayer;
        const protect = expectSpell || guard === 'magic' || (guard === 'weapon' && v.foe.weapon === 2417) ||
            (v.foe.distance > 1 && !incoming) || (!rule.closeGuard && v.foe.weapon === 2417) ? 12 : 14;
        if (v.points && t - prayer >= 2 && !v.active.includes(protect)) {
            send({ pray: protect });
            prayer = t;
        }
        for (const p of [10, 11]) if (v.points && !v.active.includes(p)) send({ pray: p });
        const resolve = (action: MobileAction): MobileAction => {
            if (!recovery || !action || !('cast' in action)) return action;
            const tile = recovery(t,v,t < rooted);
            if (!tile) return action;
            (log.repairs ??= []).push(t);
            return { walk: tile };
        };
        if (rule.ice) {
            if (exit) return { walk: exit };
            const move = range?.(t, v, choice?.lead ?? 0, guarded, left!, ready - t,
                t < rooted, chase || !!fleeing);
            if (move === 'wait') {
                (log.rangeMoves ??= []).push(t);
                swap(2503);
                swap(4087);
                return null;
            }
            if (move === 'step') {
                const tile = spacingTile(v, rule.intercept?.walkable, rule.sight);
                if (tile) {
                    (log.rangeMoves ??= []).push(t);
                    return { walk: tile };
                }
            }
            const turn = rule.reversal;
            if (turn && returned && !fleeing && guarded >= turn.guard) {
                (log.reversals ??= []).push(t);
                // A queued whip attack would immediately close the gap again.
                if (turn.response === 'hold' && ready > t && left! > 0 && gapNow > 1 && gapNow <= 9) {
                    swap(2503);
                    swap(4087);
                    return null;
                }
                if ((turn.response === 'space' || turn.response === 'hold') && left! > 3 && t >= rooted && ready > t + 1) {
                    const tile = spacingTile(v, rule.intercept?.walkable, rule.sight);
                    if (tile) {
                        (log.spacing ??= []).push(t);
                        return { walk: tile };
                    }
                }
                const response = { ...rule.ice, guard: 1, under: turn.response === 'under' && t >= rooted };
                return resolve(iceAction(response, v, left!, ready - t, guarded, false, swap,
                    rule.intercept?.walkable, t < rooted));
            }
            // A late break can occur even when ordinary pursuit is disabled.
            // Close on the visible runner during cooldown, including outside
            // cast range. Keep the next legal refreeze available.
            if (fleeing && t >= rooted && (ready > t || gapNow > 9)) {
                const x = v.foeX!, z = v.foeZ!;
                for (const lead of [2, 1, 0]) {
                    const target = z - lead;
                    if (x === v.x && target === v.z) return null;
                    if (target >= (v.duelFloor ?? EDGE_Z) && rule.intercept?.walkable?.(0, v.x, v.z, x, target))
                        return { walk: [x,target] };
                }
            }
            const threshold = switched ? 1 : reaction?.guard;
            const ice = fleeing ? { ...rule.ice, reserve: true }
                : threshold !== undefined && !chase ? { ...rule.ice, guard: threshold } : rule.ice;
            return resolve(iceAction(ice, v, left!, ready - t, guarded, chase || !!fleeing, swap,
                rule.intercept?.walkable, t < rooted));
        }
        if (chase && pursue) return resolve(pursue(t, v, ready, swap, guarded, choice));
        const gap = v.foe.distance;
        const magic = air >= 4 && blood >= 2 && count(554) >= 2 && gap > 0 && gap <= 9;
        if (!charged && t === 0 && magic) send({ charge: true });
        const cast =
            magic &&
            ((gap > 1 && (rule.opener || t < rooted || swings > 0)) ||
                (gap === 1 &&
                    ((rule.guardTicks !== undefined && guarded >= (choice?.guard ?? rule.guardTicks)) ||
                        rule.cast === 'always' ||
                        (v.overhead === 8 && (rule.cast === 'guard' || (rule.cast === 'mix' && swings % 2 === 0))))));
        if (t >= ready && cast) {
            swap(4091);
            swap(4093);
            swap(2417);
            return resolve({ cast: v.foe.index, component: 1192 });
        }
        swap(2503);
        swap(4087);
        if (t < ready && t >= ready - rule.display && gap <= 1) {
            swap(2417);
            return null;
        }
        swap(4151);
        if (t >= ready || gap !== 1) return { attack: v.foe.index };
        return null;
    };
}
