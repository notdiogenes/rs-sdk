import { parentPort } from 'node:worker_threads';
import { planMultiLevel } from './levels';
import type { RouteRequest, RouteReply } from './planner-client';

parentPort?.on('message', (request: RouteRequest) => {
    let reply: RouteReply;
    try {
        const { id, from, to, opts } = request;
        let exhausted = false;
        const plan = planMultiLevel(from, to, opts, () => { exhausted = true; });
        reply = exhausted && !plan
            ? { id, plan, reason: 'search_budget_exhausted', error: 'Toolkit route search reached its time limit.' }
            : { id, plan };
    } catch (error) {
        reply = { id: request.id, plan: null, error: error instanceof Error ? error.message : String(error) };
    }
    parentPort?.postMessage(reply);
});
