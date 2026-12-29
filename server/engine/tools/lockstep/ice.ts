import type { MobileAction, MobileView } from './tactics.js';
import type { Line } from './cast-recovery.js';
import { EDGE_Z } from './arena-map.js';

export const ICE = {
    blitz: { component: 12871, duration: 24, effect: 367, death: 2, water: 3 },
    barrage: { component: 12891, duration: 32, effect: 369, death: 4, water: 6 }
};
export type IceSpell = keyof typeof ICE;
export type IcePlan = {
    spell: IceSpell;
    guard: number;
    reserve: boolean;
    opener: boolean;
    under: boolean;
    range: boolean;
};

export function iceEffect(effect: number) {
    return effect === ICE.blitz.effect ? 24 : effect === ICE.barrage.effect ? 32 : 0;
}

// A damage-only hit during a hold or immunity cannot start a fresh clock.
export function iceClock() {
    let end = -100, x = 0, z = 0;
    return (t: number, v: MobileView) => {
        if (end > t && (x !== v.foeX || z !== v.foeZ)) end = t;
        if (v.iceImpact && t > end + 5) {
            end = t + v.iceImpact - 1;
            x = v.foeX!;
            z = v.foeZ!;
        }
        return end - t;
    };
}

export function iceAction(plan: IcePlan, v: MobileView, left: number, readyIn: number, guarded: number,
    chasing: boolean, swap: (id: number) => void, walk?: Line): MobileAction {
    const spell = ICE[plan.spell];
    const count = (id: number) => v.pack!.find(s => s[1] === id)?.[2] ?? 0;
    const supplied = count(560) >= spell.death && count(555) >= spell.water && count(565) >= 2;
    const X = v.foeX!, Z = v.foeZ!, d = v.foe.distance;
    const soon = chasing && left > -5 && left <= 0 && supplied;
    // A four-tick whip swing or five-tick spell must finish by the next legal cast.
    const wait = plan.reserve && soon && left < 0;
    const south: [number, number] = [X, Math.max(EDGE_Z, Z - 1)];
    if (plan.under && left > 3 && walk && d <= 1 && Z > EDGE_Z && walk(0, X, Z, ...south)) {
        if (!d) return readyIn > 1 ? null : { walk: south };
        if (readyIn > 1 && walk(0, v.x, v.z, X, Z)) return { walk: [X, Z] };
    }
    if (!d) return { walk: south };
    if (wait) return v.z >= Z || d > 3 ? { walk: south } : null;
    const bind = left <= -5 && (chasing || plan.opener);
    const strike = plan.guard === 0 || (v.overhead === 8 && guarded >= plan.guard);
    if (supplied && readyIn <= 0 && d <= 9 && (bind || strike || (d > 1 && plan.range))) {
        swap(4091);
        swap(4093);
        swap(2417);
        return { cast: v.foe.index, component: spell.component };
    }
    if (d > 1 && chasing && readyIn > 0) return { walk: south };
    swap(2503);
    swap(4087);
    swap(4151);
    return readyIn > 0 && d === 1 ? null : { attack: v.foe.index };
}
