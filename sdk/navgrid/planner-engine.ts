import { allPortals, allTransports, areaPortals, genericLadders, planMultiLevel, withV3Cuts } from './levels';
import { coinsForTransportRoute } from './requirements';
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

export function solveToolkitRoute({ id, from, to, opts }: RouteRequest): RouteReply {
    try {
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
