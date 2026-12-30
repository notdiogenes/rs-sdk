// The runner is a local fixture. The hunter also runs in Arena tactics. Neither actor sees a referee clock or the other's commands.
import { EDGE_Z, SOUTH_ROUTE, southStep } from './arena-map.js';
import { equip } from './style-offense.js';
import type { MobileAction, MobileView } from './tactics.js';
import type { View } from './duel.js';

export type Race = {
    strategy: 'frontier' | 'repeat' | 'south' | 'adaptive' | 'reserve' | 'repeatReserve';
    runner: 'immediate' | 'short' | 'reactive';
    prayer?: 'magic' | 'melee' | 'reactive';
};

type Decide = (tick: number, input: View) => MobileAction;

export function runner(name: Race['runner'], prayerMode?: Race['prayer']): Decide {
    const start = { immediate: 1, short: 12, reactive: 24 }[name];
    const protection = prayerMode ?? ({ immediate: 'magic', short: 'melee', reactive: 'reactive' } as const)[name];
    let meal = -3;
    let prayer = -3;
    return (tick, input) => {
        const v = input as MobileView;
        const protect = protection === 'magic' ? 12 : protection === 'melee' ? 14 :
            v.foe.weapon === 2417 ? 12 : v.foe.weapon === 811 ? 13 : 14;
        if (tick !== start) {
            if (v.food.length && v.hp <= 58 && tick >= meal + 3) {
                meal = tick;
                return { eat: v.food[0] };
            }
            if (v.points && tick >= prayer + 3 && !v.active.includes(protect)) {
                prayer = tick;
                return { pray: protect };
            }
        }
        if (tick < start) return { attack: v.foe.index };
        return { walk: v.breakContact ? southStep(v.x, v.z) : [v.x, EDGE_Z - 1] };
    };
}

// Stay inside the Wilderness. Use the verified southbound lane and stop at bends.
export function leadTile(v: MobileView, tiles: number): [number, number] | undefined {
    const x = v.foeX!, z = v.foeZ!;
    if (v.duelFloor !== undefined) return [x, Math.max(v.duelFloor, z - tiles)];
    if (z <= EDGE_Z) return;
    if (!v.breakContact) return [x, Math.max(EDGE_Z, z - tiles)];
    const leg = SOUTH_ROUTE.find(([, turn]) => z > turn);
    if (!leg || leg[0] !== x) return;
    return [x, Math.max(leg[1], EDGE_Z, z - tiles)];
}

export type Chase = 'selective' | 'repeat' | 'repeatReserve';

export function hunter(mode: Race['strategy'] | Chase, frontier: Decide): Decide {
    if (mode === 'frontier') return frontier;
    // Cross the same two decisions. Staff preparation during immunity also
    // applies when the hunter never takes a lead on the frozen target.
    let reserve = mode === 'reserve' || mode === 'repeatReserve';
    const position = mode === 'south' || mode === 'adaptive' || mode === 'reserve';
    let origin: number | undefined;
    let lastZ: number | undefined;
    let energy = 0, priorHp = 99, wait = 0;
    let pursuing = false, committed = false;
    let thaw = -100, ready = 0, meal = -3;
    let nature = 200, swing = -100;
    let target: [number, number] | undefined;
    return (t, input) => {
        const v = input as MobileView;
        const z = v.foeZ!;
        origin ??= z;
        if (lastZ !== undefined && z < lastZ) {
            // Latch the choice at the first two tiles of visible net retreat.
            // A step back from cover or a one-tile shuffle isn't a departure.
            if (!pursuing && (mode !== 'selective' || (v.breakContact && z <= origin - 2))) {
                pursuing = true;
                if (mode === 'selective') reserve = t <= 10;
            }
            // Visible motion can correct a late estimate by one tick.
            if (thaw === t) thaw = t - 1;
        }
        const busy = v.energy! < energy;
        energy = v.energy!;
        if (v.hp === 1 && v.hits.some(h => h.type === 'damage_taken' && h.damage >= priorHp)) wait = t + 3;
        priorHp = v.hp;
        lastZ = z;
        const runes = (id: number) => v.pack!.find(slot => slot[1] === id)?.[2] ?? 0;
        if (runes(561) < nature) ready = t + 4;
        nature = runes(561);
        if (v.swing === 4151) swing = t - 1;
        if (v.impact) {
            thaw = t + (v.overhead === 32 ? 12 : 24);
            committed = false;
            target = undefined;
        }
        if (!pursuing) {
            const action = frontier(t, v);
            if (action && 'eat' in action) meal = t;
            return action;
        }
        if (busy || (v.hp === 1 && t < wait)) return null;
        if (v.hp <= 35 && v.food.length && t - meal >= 3) {
            meal = t;
            return { eat: v.food[0] };
        }
        const gap = v.foe.distance;
        const attack = { attack: v.foe.index };
        const until = thaw - t;
        if (until > 0 && position) {
            const fixed = mode === 'south';
            const next = Math.max(0, swing + 4 - t);
            // Keep one more adjacent swing if it still leaves time to get ahead.
            const takeSwing = !fixed && gap === 1 && next <= 1 && until >= next + 3;
            if (!target && !takeSwing && until <= (fixed ? 4 : Math.ceil((gap + 6) / 2) + 1)) {
                const lead = Math.max(1, Math.min(6, (until - 1) * 2 - gap));
                target = leadTile(v, fixed ? 5 : lead);
            }
            if (target) {
                committed = true;
                if (v.x !== target[0] || v.z !== target[1]) return { walk: target };
            }
        }
        const canCast = nature >= 4 && runes(555) >= 5 && runes(557) >= 5;
        const bind = { cast: v.foe.index, component: 1592 };
        // Cast requests made during the action delay are queued by the normal PvP script.
        if (until <= -5 && canCast) {
            committed = false;
            if (v.armed || !gap) return attack;
            // On a splash, run to the latest visible tile while the staff cools down.
            if (gap > 9 || (t < ready && gap > 1)) return { walk: [v.foeX!, z] };
            if (t < ready) return null;
            return equip(v, 4091) ?? equip(v, 4093) ?? equip(v, 2417) ?? bind;
        }
        if (committed || (reserve && until <= 0)) {
            if (reserve && canCast) {
                const staff = equip(v, 2417);
                if (staff) return staff;
                if (gap > 4 && v.z > z) return { walk: [v.foeX!, z] };
                return null;
            }
            if (gap > 5) return attack;
            return equip(v, 811) ?? attack;
        }
        return equip(v, 4151) ?? attack;
    };
}
