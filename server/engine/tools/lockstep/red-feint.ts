import type { View } from './duel.js';
import type { MobileAction, MobileView } from './tactics.js';

export type Feint = { start: number; tiles: number; repeat?: number };

// Cover distance, turn north, then resume the underlying duel. A visible
// freeze allows immediate counterplay. No access to the other fighter's plan.
export function redFeint(rule: Feint, duel: (t: number, v: View) => MobileAction,
    open: (level: number, x: number, z: number, X: number, Z: number) => boolean) {
    let start = rule.start, origin = 0, low = Infinity, returning = false, used = false;
    let overlap = 0;
    return (t: number, input: View): MobileAction => {
        const v = input as MobileView;
        const planned = duel(t, input);
        // A feint can put two casters on one tile, unable to cast at
        // distance zero. Let Red take the first open exit after contact.
        overlap = v.foe.distance === 0 ? overlap + 1 : 0;
        if (overlap >= 3 && !(planned && 'eat' in planned)) {
            for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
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
