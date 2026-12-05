import { allPortals, allTransports, areaPortals, genericLadders, planMultiLevel, withV3Cuts } from './levels';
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
        let exhausted = false;
        const plan = planMultiLevel(from, to, opts, () => { exhausted = true; });
        return exhausted && !plan
            ? { id, plan, reason: 'search_budget_exhausted', error: 'Toolkit route search reached its time limit.' }
            : { id, plan };
    } catch (error) {
        return { id, plan: null, error: error instanceof Error ? error.message : String(error) };
    }
}
