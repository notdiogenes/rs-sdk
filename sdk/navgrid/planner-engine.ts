import { allPortals, allTransports, areaPortals, genericLadders, planMultiLevel, withV3Cuts } from './levels';
import { coinsForTransportRoute } from './requirements';
import { findPathToLoc, reachedLoc, inNpcSight, clearWalk } from './routing-collision';
import { buildReach } from './reach';
import type { RouteReply, RouteRequest } from './planner-client';

export function warmToolkitPlanner() {
    buildReach();
    allPortals();
    genericLadders();
    areaPortals();
    allTransports();
    withV3Cuts(() => {});
}

// Prefer the shortest clear move to a shot outside melee range. Never use
// a nearest-path fallback as evidence that a projectile can reach the NPC.
function firingPosition(from: RouteRequest['from'], to: RouteRequest['to'], size: number, range: number) {
    for (let r = 1; r <= 6; r++) {
        for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
            const x = from.x + dx, z = from.z + dz;
            const gap = Math.max(to.x - x, to.z - z, x - to.x - size + 1, z - to.z - size + 1);
            if (gap < 2 || gap > range || !inNpcSight(from.level, x, z, to.x, to.z, size, range)) continue;
            if (clearWalk(from.level, from.x, from.z, x, z)) return { level: from.level, x, z };
        }
    }
}

export function solveToolkitRoute({ id, from, to, opts }: RouteRequest): RouteReply {
    try {
        // NPC operations use the engine's exclusive rectangle (-2). A walk to the
        // NPC tile or the nearest fallback is not proof of interaction range.
        if (opts.npcSize !== undefined) {
            const size = opts.npcSize;
            if (from.level !== to.level || !Number.isSafeInteger(size) || size < 1 || size > 64) return { id, plan: null };
            return withV3Cuts(() => {
                if (opts.npcRange !== undefined) {
                    const range = opts.npcRange;
                    // Never move a ranged attacker out of cover to force a melee interaction.
                    if (!Number.isInteger(range) || range < 1 || range > 10) return { id, plan: null };
                    if (inNpcSight(from.level, from.x, from.z, to.x, to.z, size, range)) {
                        return { id, plan: null, npcStand: from };
                    }
                    if (range > 2) {
                        const npcStand = opts.repositionRanged ? firingPosition(from, to, size, range) : undefined;
                        return { id, plan: null, npcStand, shortApproach: !!npcStand };
                    }
                }
                const reached = (p: typeof from) =>
                    reachedLoc(p.level, p.x, p.z, to.x, to.z, size, size, 0, -2);
                const stand = reached(from) ? from :
                    findPathToLoc(from.level, from.x, from.z, to.x, to.z, size, size, 0, -2).at(-1);
                if (!stand || !reached(stand)) return { id, plan: null };
                const shortApproach = Math.max(Math.abs(from.x - stand.x), Math.abs(from.z - stand.z)) <= 4 &&
                    clearWalk(from.level, from.x, from.z, stand.x, stand.z);
                return { id, plan: null, npcStand: stand, shortApproach };
            });
        }
        const started = Date.now();
        let exhausted = false;
        const plan = planMultiLevel(from, to, opts, () => { exhausted = true; });
        // Funds are a diagnosis only when a geometrically valid alternative is
        // actually found with a larger wallet. Do not relabel arbitrary no-paths.
        const remaining = opts.maxMs === undefined ? undefined : opts.maxMs - (Date.now() - started);
        if (!plan && !exhausted && opts.transports && (opts.transports.coins ?? 0) < 100_000 &&
            (remaining === undefined || remaining > 0)) {
            const alternative = planMultiLevel(from, to, { ...opts, maxMs: remaining, cache: false,
                transports: { ...opts.transports, coins: 100_000, admissionProbes: [] } });
            const needed = alternative && coinsForTransportRoute(alternative);
            if (needed && needed > (opts.transports.coins ?? 0)) {
                return { id, plan: null, reason: 'insufficient_transport_funds',
                    error: `No affordable route found: a route requires ${needed} gp, but the backpack has ${opts.transports.coins ?? 0} gp.` };
            }
        }
        return exhausted && !plan
            ? { id, plan, reason: 'search_budget_exhausted', error: 'Toolkit route search reached its time limit.' }
            : { id, plan };
    } catch (error) {
        return { id, plan: null, error: error instanceof Error ? error.message : String(error) };
    }
}
