import type { View } from './duel.js';
import type { MobileAction, MobileView } from './tactics.js';

export type Feint = { start: number; tiles: number; repeat?: number; inward?: boolean };

// Cover distance, turn north, then resume the underlying duel. A visible
// freeze allows immediate counterplay. No access to the other fighter's plan.
export function redFeint(rule: Feint, duel: (t: number, v: View) => MobileAction,
    open: (level: number, x: number, z: number, X: number, Z: number) => boolean) {
    let start = rule.start, origin = 0, low = Infinity, returning = false, used = false;
    let overlap = 0, initialX = 0;
    return (t: number, input: View): MobileAction => {
        const v = input as MobileView;
        initialX ||= v.x;
        const planned = duel(t, input);
        // A feint can put two casters on one tile, unable to cast at
        // distance zero. Let Red take the first open exit after contact.
        overlap = v.foe.distance === 0 ? overlap + 1 : 0;
        if (overlap >= 3 && !(planned && 'eat' in planned)) {
            // Two identical controllers can both step east for the entire fight.
            // In the mirrored retreat fixture, prefer the side toward the start.
            const dxFirst = rule.inward && v.x > initialX ? -1 : 1;
            // A mirrored rival can follow the same east/west oscillation.
            // Break persistent overlap with a perpendicular step.
            const directions = rule.inward && overlap >= 6 && overlap % 3 === 0
                ? [[0,-1],[dxFirst,0],[-dxFirst,0],[0,1]]
                : [[dxFirst,0],[-dxFirst,0],[0,1],[0,-1]];
            for (const [dx,dz] of directions) {
                if (open(0, v.x, v.z, v.x + dx, v.z + dz)) return { walk: [v.x + dx, v.z + dz] };
            }
        }
        if (t < start) return planned;
        origin ||= v.z;
        low = Math.min(low, v.z);
        if (origin - low >= rule.tiles) returning = true;
        if (v.caught || t >= start + 12 || (returning && v.z >= low + 2)) {
            start = !used && rule.repeat ? t + rule.repeat : Infinity;
            used = true;
            origin = 0;
            low = Infinity;
            returning = false;
            return planned;
        }
        if (planned && 'eat' in planned) return planned;
        for (const step of [2, 1]) {
            const z = v.z + (returning ? step : -step);
            if (open(0, v.x, v.z, v.x, z)) return { walk: [v.x, z] };
        }
        return planned;
    };
}
