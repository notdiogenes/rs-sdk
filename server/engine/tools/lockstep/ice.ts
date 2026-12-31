import type { CounterPlan } from './ice-counter.js';
import type { MobileAction, MobileView } from './tactics.js';
import type { Line } from './cast-recovery.js';
import { EDGE_Z } from './arena-map.js';
import { ICE } from './ice-effects.js';

export { ICE, iceEffect } from './ice-effects.js';
export type IceSpell = keyof typeof ICE;
export type IcePlan = {
    spell: IceSpell;
    counter?: CounterPlan;
    // Keep armour on and show a staff between adjacent attacks.
    displayTicks?: number;
    guard: number;
    reserve: boolean;
    opener: boolean;
    under: boolean;
    range: boolean;
    duel?: {
        prayer: 'distance' | 'magic' | 'weapon';
        bait?: number;
        staffTicks?: number;
        switchTicks?: number;
        close?: boolean;
        hide?: boolean;
        tank?: boolean;
    };
};

// If both players keep walking south together, separate using the last
// approach direction and local collision. No player slot or hidden timer.
export function iceSeparation() {
    let dx = 0, dz = 0, overlap = 0;
    return (v: MobileView, walk?: Line): [number, number] | undefined => {
        if (v.foe.distance) {
            dx = Math.sign(v.x - v.foeX!);
            dz = Math.sign(v.z - v.foeZ!);
            overlap = 0;
            return;
        }
        if (++overlap < 3 || !walk) return;
        const sign = dx || dz || (v.hp % 2 ? 1 : -1);
        for (const [a,b] of [[sign,0],[-sign,0],[0,sign],[0,-sign]]) {
            const x = v.x + a, z = v.z + b;
            if (z >= (v.duelFloor ?? EDGE_Z) && walk(0,v.x,v.z,x,z)) return [x,z];
        }
    };
}

// Offer melee protection at contact. After a visible streak, anticipate
// a spell and change prayers on the decision tick, before the next hit.
export function iceBait(threshold: number, staffTicks = 0) {
    let streak = 0, staff = 0;
    return (v: MobileView) => {
        streak = v.active.includes(14) ? streak + 1 : 0;
        // A brief staff display is common during melee cooldowns. Predict
        // a cast only when both visible streaks line up at contact.
        staff = staffTicks && v.foe.distance === 1 && v.foe.weapon === 2417 ? staff + 1 : 0;
        return streak >= threshold && (!staffTicks || staff === staffTicks);
    };
}

// React to a visible Magic -> Melee prayer switch at contact. Do not
// extend the window across missing observations or an intervening gap.
export function castWindow(ticks: number) {
    let magic = -Infinity, last = -Infinity;
    return (tick: number, v: MobileView) => {
        if (tick !== last + 1) magic = -Infinity;
        last = tick;
        if (v.foe.distance !== 1 || (v.overhead !== 8 && v.overhead !== 32)) magic = -Infinity;
        else if (v.overhead === 32) magic = tick;
        return v.overhead === 8 && tick - magic <= ticks;
    };
}

// A damage-only hit during a hold or immunity cannot start a fresh clock.
export function iceClock() {
    const clock = holdClock();
    return (t: number, v: MobileView) => clock(t, v.foeX!, v.foeZ!, v.iceImpact);
}

export function holdClock() {
    let end = -100, x = 0, z = 0;
    return (t: number, tileX: number, tileZ: number, duration?: number) => {
        if (end > t && (x !== tileX || z !== tileZ)) end = t;
        if (duration && t > end + 5) {
            end = t + duration - 1;
            x = tileX;
            z = tileZ;
        }
        return end - t;
    };
}

export function iceAction(plan: IcePlan, v: MobileView, left: number, readyIn: number, guarded: number,
    chasing: boolean, swap: (id: number) => void, walk?: Line, rooted = false): MobileAction {
    const spell = ICE[plan.spell];
    const count = (id: number) => v.pack!.find(s => s[1] === id)?.[2] ?? 0;
    // For translated loadouts the resolver already checked staff, book, runes and rules.
    const supplied = v.binding ? v.binding.component !== undefined : count(560) >= spell.death && count(555) >= spell.water && count(565) >= 2;
    const X = v.foeX!, Z = v.foeZ!, d = v.foe.distance;
    const soon = chasing && left > -5 && left <= 0 && supplied;
    // A four-tick whip swing or five-tick spell must finish by the next legal cast.
    const wait = plan.reserve && soon && left < 0;
    const south: [number, number] = [X, Math.max(v.duelFloor ?? EDGE_Z, Z - 1)];
    if (plan.under && left > 3 && walk && d <= 1 && Z > (v.duelFloor ?? EDGE_Z) && walk(0, X, Z, ...south)) {
        if (!d) return readyIn > 1 ? null : { walk: south };
        if (readyIn > 1 && walk(0, v.x, v.z, X, Z)) return { walk: [X, Z] };
    }
    if (!d) {
        if (!walk || walk(0,X,Z,...south)) return { walk: south };
        for (const [x,z] of [[X+1,Z],[X-1,Z],[X,Z+1]]) {
            if (walk(0,X,Z,x,z)) return { walk: [x,z] };
        }
        return null;
    }
    if (wait) return v.z >= Z || d > 3 ? { walk: south } : null;
    const close = plan.duel?.close && !chasing && !rooted && d > 1;
    const bind = left <= -5 && (chasing || plan.opener);
    const strike = plan.guard === 0 || (v.overhead === 8 && guarded >= plan.guard);
    if (!close && supplied && readyIn <= 0 && d <= 9 && (bind || strike || (d > 1 && plan.range))) {
        if (v.binding?.component !== undefined) return { cast: v.foe.index, component: v.binding.component };
        swap(4091);
        swap(4093);
        swap(plan.duel?.hide ? 4151 : 2417);
        return { cast: v.foe.index, component: spell.component };
    }
    if (plan.displayTicks && !chasing && d === 1 && readyIn > 0 && readyIn <= plan.displayTicks) {
        swap(2503);
        swap(4087);
        swap(2417);
        return null;
    }
    if (plan.duel?.tank && readyIn > 0 && !close) {
        swap(2503);
        swap(4087);
        if (!chasing) return null;
    }
    if (d > 1 && chasing && readyIn > 0) return { walk: south };
    swap(2503);
    swap(4087);
    swap(4151);
    return readyIn > 0 && d === 1 ? null : { attack: v.foe.index };
}
