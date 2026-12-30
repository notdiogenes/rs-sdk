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
    guardTicks?: number;
    localStep?: boolean;
    freeze?: { guard: number; range: number; goal: number; tail: number };
    conditional?: boolean;
    walkable?: (level: number, x: number, z: number, toX: number, toZ: number) => boolean;
};

export function intercept(rule: Intercept, record?: (tick: number) => void) {
    let openingLead: number | undefined;
    let end = -100;
    let x = 0;
    let z = 0;
    let prior = 0, previousX = 0, still = 0;
    let waiting = false;
    return (t: number, v: MobileView, ready: number, swap: (id: number) => void, guarded = 0,
        choice?: { still: number; under: number; lead?: number }): MobileAction => {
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
            openingLead = choice?.lead;
        }
        if (waiting && (x !== X || z !== Z)) {
            if (t < end) end = t;
            waiting = false;
        }
        const left = end - t;
        const bind = number(561) >= 4 && number(555) >= 5 && number(557) >= 5;
        const strike = number(556) >= 4 && number(554) >= 2 && number(565) >= 2;
        const moving = prior > Z;
        still = prior === Z && previousX === X ? still + 1 : 0;
        previousX = X;
        prior = Z;
        const spell = (component: number) => {
            swap(4091);
            swap(4093);
            swap(2417);
            return { cast: v.foe.index, component };
        };
        const run = (tiles: number): MobileAction => {
            const tile = leadTile(v, tiles) ?? [X, Math.max(Z, v.duelFloor ?? EDGE_Z)];
            if (v.x === tile[0] && v.z === tile[1]) return null;
            return { walk: tile };
        };
        // Queue all equipment alongside the spell. Pursue during its cooldown.
        const settled = rule.conditional && gap === 1 && still >= (choice?.still ?? 4);
        if (left <= -5 && bind && !settled) {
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
        // Only use local terrain and visible positions. Leave a tick for the
        // step out and keep the final four ticks available for the chase.
        if (rule.localStep && rule.walkable && left > (choice?.under ?? 4) && gap <= 1) {
            const exit = [[0,-1],[-1,0],[1,0],[0,1]].find(([dx,dz]) =>
                Z + dz >= (v.duelFloor ?? EDGE_Z) && rule.walkable!(0, X, Z, X + dx, Z + dz));
            if (exit) {
                if (!gap) return t < ready - 1 ? null : { walk: [X + exit[0], Z + exit[1]] };
                if (t < ready - 1 && rule.walkable(0, v.x, v.z, X, Z)) return { walk: [X, Z] };
            }
        }
        if (!gap) return run(1);
        // Switch only while a visible hold is still stationary. Leave time
        // for the original approach, step-out and next Entangle. A reserve
        // swing of one shark includes damage taken while trading.
        const plan = rule.freeze;
        if (plan && v.breakContact && waiting && left > plan.tail && t >= ready &&
            gap <= 9 && strike && openingLead !== undefined && choice?.lead !== undefined &&
            choice.lead - openingLead < plan.goal && v.overhead !== 32 &&
            ((v.overhead === 8 && guarded >= plan.guard) || gap >= plan.range)) {
            record?.(t);
            return spell(1192);
        }
        if (
            t >= ready &&
            gap <= 9 &&
            strike &&
            (rule.strike === 'always' || (rule.strike === 'guard' && v.overhead === 8 && guarded >= (rule.guardTicks ?? 0)))
        )
            return spell(1192);
        if (gap > 1 && t < ready) return run(1);
        swap(2503);
        swap(4087);
        swap(4151);
        return { attack: v.foe.index };
    };
}
