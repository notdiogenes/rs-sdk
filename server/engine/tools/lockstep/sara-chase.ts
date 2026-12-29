// A moving target can cover ten tiles during the immunity after a hold.
// Track visible positions, spell inventory changes and successful freeze effects.
import { EDGE_Z } from './arena-map.js';
import { leadTile } from './breakaway.js';
import type { MobileAction, MobileView } from './tactics.js';

export type Intercept = {
    lead: number;
    prepare: number;
    strike: 'never' | 'guard' | 'always';
    reserve: boolean;
};

export function intercept(rule: Intercept) {
    let end = -100;
    let x = 0;
    let z = 0;
    let prior = 0;
    let waiting = false;
    return (t: number, v: MobileView, ready: number, swap: (id: number) => void): MobileAction => {
        const X = v.foeX!;
        const Z = v.foeZ!;
        const gap = v.foe.distance;
        const number = (id: number) => v.pack!.find(it => it[1] === id)?.[2] ?? 0;
        if (v.impact) {
            x = X;
            z = Z;
            // One tick of immobilization has elapsed at the visible impact.
            end = t + (v.overhead === 32 ? 11 : 23);
            waiting = true;
        }
        if (waiting && (x !== X || z !== Z)) {
            if (t < end) end = t;
            waiting = false;
        }
        const left = end - t;
        const bind = number(561) >= 4 && number(555) >= 5 && number(557) >= 5;
        const strike = number(556) >= 4 && number(554) >= 2 && number(565) >= 2;
        const moving = prior > Z;
        prior = Z;
        const spell = (component: number) => {
            swap(4091);
            swap(4093);
            swap(2417);
            return { cast: v.foe.index, component };
        };
        const run = (tiles: number): MobileAction => {
            const tile = leadTile(v, tiles) ?? [X, Math.max(Z, EDGE_Z)];
            if (v.x === tile[0] && v.z === tile[1]) return null;
            return { walk: tile };
        };
        // Queue all equipment alongside the spell. Pursue during its cooldown.
        if (left <= -5 && bind) {
            if (gap && gap <= 9 && t >= ready) return spell(1592);
            if (gap > 1 || !gap || moving) return run(gap > 1 ? 2 : 1);
            return null;
        }
        if (left <= rule.prepare && rule.lead && left > 0 && v.z > Z - rule.lead) {
            return run(rule.lead);
        }
        if (left <= 0 && rule.reserve && bind) {
            if (v.z >= Z || gap > 6) return run(2);
            return null;
        }
        if (!gap) return run(1);
        if (
            t >= ready &&
            gap <= 9 &&
            strike &&
            (rule.strike === 'always' || (rule.strike === 'guard' && v.overhead === 8))
        )
            return spell(1192);
        if (gap > 1 && t < ready) return run(1);
        swap(2503);
        swap(4087);
        swap(4151);
        return { attack: v.foe.index };
    };
}
