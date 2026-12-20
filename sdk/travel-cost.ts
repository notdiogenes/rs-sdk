import type { Leg } from './navgrid/levels';

// Cost model (tiles). Walking = Chebyshev sum along the corner path; a climb ~5 tiles (op + telejump);
// a teleport ~15 tiles (IF_BUTTON -> p_delay(2) -> telejump + scatter; runes are NOT weighed).
export const PORTAL_COST_TILES = 5;
export const TELEPORT_COST_TILES = 15;
export const TELEPORT_MIN_SAVE_TILES = 10;
export const TELEPORT_MAX_PROBES = 4;
export function planCost(legs: Leg[] | null, teleportCost = TELEPORT_COST_TILES): number {
    if (!legs) return Infinity;
    let c = 0;
    for (const l of legs) {
        for (let i = 1; i < l.waypoints.length; i++) {
            const a = l.waypoints[i - 1]!, b = l.waypoints[i]!;
            c += Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
        }
        if (l.portal) c += PORTAL_COST_TILES;
        if (l.teleport) c += teleportCost;
    }
    return c;
}
