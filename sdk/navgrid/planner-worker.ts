import { parentPort } from 'node:worker_threads';
import { planMultiLevel } from './levels';
import type { RouteRequest, RouteReply } from './planner-client';

parentPort?.on('message', (request: RouteRequest) => {
    let reply: RouteReply;
    try {
        const { id, from, to, opts } = request;
        const start = Date.now();
        const plan = planMultiLevel(from, to, opts);
        const error = !plan && opts.maxMs && Date.now() - start >= opts.maxMs ? 'Toolkit route search reached its time limit.' : undefined;
        reply = { id, plan, error };
    } catch (error) {
        reply = { id: request.id, plan: null, error: error instanceof Error ? error.message : String(error) };
    }
    parentPort?.postMessage(reply);
});
