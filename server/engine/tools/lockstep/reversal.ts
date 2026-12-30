import type { Line } from './cast-recovery.js';
import type { MobileView } from './tactics.js';
import { EDGE_Z } from './arena-map.js';

export type ReversalPlan = {
    duration: number;
    guard: number;
    response: 'cast' | 'under' | 'space' | 'hold';
};

// Only track consecutive observations. An unseen stair transition cannot be
// a reversal. Fresh southward movement always hands control back to pursuit.
export function reversalWindow(duration: number) {
    let prior = -2, high = 0, last = 0, south = -Infinity, until = -1;
    return (t: number, z: number) => {
        if (t !== prior + 1) {
            high = last = z;
            south = -Infinity;
            until = -1;
        }
        if (z < last) {
            until = -1;
            if (high - z >= 2) south = t;
        } else if (z > last) {
            if (t - south <= 40) until = t + duration - 1;
            high = z;
            south = -Infinity;
        }
        prior = t;
        last = z;
        return t <= until;
    };
}

// Move one tile on cooldown. Prefer the south side, then a flank.
// Require a clear cast from the destination and keep within two tiles.
export function spacingTile(v: MobileView, walk?: Line, sight?: Line): [number, number] | undefined {
    if (!walk || !sight || v.foe.distance !== 1) return;
    const X = v.foeX!, Z = v.foeZ!;
    for (const [dx,dz] of [[0,-1],[-1,-1],[1,-1],[-1,0],[1,0],[0,1],[-1,1],[1,1]]) {
        const x = v.x+dx, z = v.z+dz;
        if (z >= (v.duelFloor ?? EDGE_Z) && Math.max(Math.abs(x-X),Math.abs(z-Z)) === 2 &&
            walk(0,v.x,v.z,x,z) && sight(0,x,z,X,Z)) return [x,z];
    }
}
