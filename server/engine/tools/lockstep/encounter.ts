// Disposable local comparisons. No referee information enters these decisions.
import type { View } from './duel.js';
import type { MobileAction, MobileView } from './tactics.js';
import { equip } from './style-offense.js';
import { EDGE_Z } from './arena-map.js';

export type Technique = import('./counterplay.js').Method | 'control' | 'cycle' | 'staff' | 'restore' | 'direct' | 'under' | 'south' | 'follow';
export type Encounter = {
    rivalPolicy?: import('./successor.js').Successor;
    alwaysFollow?: boolean;
    successor?: import('./successor.js').Successor;
    technique: Technique;
    panel: 'duel' | 'south' | 'stairs' | 'reactive' | 'recovery' | 'timing' | 'retreat';
    departure?: number;
    turnAt?: number;
    feint?: import('./red-feint.js').Feint;
    recordResources?: boolean;
    recoveryProbe?: boolean;
};
type Decide = (t: number, input: View) => MobileAction;

export function variant(mode: Technique, base: Decide, log: { changes: number }): Decide {
    if (mode === 'control' || mode === 'follow') return base;
    let end = -1, x = 0, z = 0, ready = 0, swing = -100, restore = 0;
    let back = -1, energy = 100, nature = 200, air = 200;
    return (t, input) => {
        const v = input as MobileView;
        const action = base(t, input);
        const count = (id: number) => v.pack!.find(it => it[1] === id)?.[2] ?? 0;
        const cast = count(561) < nature || [1, 5].includes(air - count(556));
        nature = count(561);
        air = count(556);
        const busy = v.energy! < energy;
        energy = v.energy!;
        if (cast) {
            ready = t + 4;
            restore = t + 3;
        }
        if (v.swing === 4151) {
            swing = t - 1;
            ready = t + 3;
        }
        if (v.impact) {
            end = t + (v.overhead === 32 ? 12 : 24);
            x = v.foeX!;
            z = v.foeZ!;
        }
        if (v.foeX !== x || v.foeZ !== z) end = -1;
        // Never displace healing, arming a special or a retreat.
        if (busy || v.armed || v.hp <= 1 || (action && ('eat' in action || 'special' in action ||
            'charge' in action || ('walk' in action && action.walk[1] < EDGE_Z)))) return action;
        const override = (next: MobileAction) => {
            if (JSON.stringify(action) !== JSON.stringify(next)) log.changes++;
            return next;
        };
        if (mode === 'staff') {
            if (t === back && v.weapon === 2417) return override(equip(v, 4151) ?? action);
            if (t === swing + 3 && v.weapon === 4151 && v.foe.distance === 1 &&
                v.overhead === 8 && (!action || 'attack' in action || 'equip' in action)) {
                back = t + 1;
                return override(equip(v, 2417) ?? action);
            }
        }
        if (mode === 'restore' && t < restore) {
            const next = equip(v, 2503) ?? equip(v, 4087) ?? equip(v, 4151);
            if (next) return override(next);
        }
        if (t >= end || (action && 'pray' in action)) return action;
        const gap = v.foe.distance;
        if (mode === 'cycle' && end - t > 1) {
            if (v.weapon !== 4151) return override(equip(v, 4151) ?? action);
            if (!gap) {
                if (t < ready - 1) return override(null);
                return override({ walk: [x + (v.foe.index === 1 ? 1 : -1), z] });
            }
            if (t < ready || gap > 1) return override({ walk: [x, z] });
            return override({ attack: v.foe.index });
        }
        if (end - t <= 4) {
            if (mode === 'direct') return override({ attack: v.foe.index });
            if (mode === 'under' || mode === 'south') {
                const target = mode === 'south' ? Math.max(EDGE_Z, z - 5) : z;
                return override(v.x === x && v.z === target ? null : { walk: [x, target] });
            }
        }
        return action;
    };
}

// Positive control for prayer timing and magic defence. Respond to the
// previously visible weapon on the next input, subject to server cooldowns.
export function reactiveMage(): Decide {
    let prayer = -3, meal = -3, charged = false;
    return (t, input) => {
        const v = input as MobileView;
        if (v.hp <= 1) return null;
        if (v.hp <= 55 && v.food.length && t >= meal + 3) {
            meal = t;
            return { eat: v.food[0] };
        }
        const protect = v.foe.weapon === 2417 ? 12 : v.foe.weapon === 811 ? 13 : 14;
        if (v.points && t >= prayer + 3 && !v.active.includes(protect)) {
            prayer = t;
            return { pray: protect };
        }
        if (!charged) {
            charged = true;
            return { charge: true };
        }
        if (v.foe.distance > 9 || !v.foe.distance) return { attack: v.foe.index };
        return equip(v, 2417) ?? { cast: v.foe.index, component: 1192 };
    };
}
