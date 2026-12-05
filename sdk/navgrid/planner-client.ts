import { Worker } from 'node:worker_threads';
import { auditEnabled, auditEvent } from '../audit-trace';
import type { Coord, Leg, PlanOpts } from './levels';

export type RouteRequest = { id: number; from: Coord; to: Coord; opts: PlanOpts };
export type RouteReply = { id: number; plan: Leg[] | null; error?: string; reason?: 'search_budget_exhausted' | 'route_search_unavailable' };

let worker: Worker | undefined;
let nextId = 0;
const pending = new Map<number, (result: RouteReply) => void>();

function plannerWorker(plannerId: number): Worker {
    if (worker) return worker;
    const current = new Worker(new URL('./planner-worker.ts', import.meta.url));
    worker = current;
    current.on('message', (result: RouteReply) => pending.get(result.id)?.(result));
    const fail = (error: string) => {
        if (worker !== current) return;
        worker = undefined;
        auditEvent('task-event', 'toolkit-planner-stopped', { plannerId, observedAt: Date.now() });
        for (const [id, respond] of pending) respond({ id, plan: null, error });
        void current.terminate();
    };
    current.on('error', error => fail(error.message));
    current.on('exit', code => fail(`Toolkit planner exited (${code}).`));
    current.unref();
    return current;
}

export function requestToolkitRoute(from: Coord, to: Coord, opts: PlanOpts, signal?: AbortSignal): Promise<RouteReply> {
    const id = ++nextId;
    if (signal?.aborted) return Promise.resolve({ id, plan: null });
    const cold = !worker;
    const trace = cold && auditEnabled ? {
        plannerId: id, route: { from, to }, startedAt: performance.now(),
        poolRssBeforeBytes: process.memoryUsage.rss(),
    } : undefined;
    return new Promise(resolve => {
        const settle = (result: RouteReply, outcome: string) => {
            if (!pending.delete(id)) return;
            clearTimeout(timeout);
            signal?.removeEventListener('abort', abort);
            if (trace) auditEvent('task-event', 'toolkit-planner-cold-finished', {
                plannerId: trace.plannerId, route: trace.route, observedAt: Date.now(), outcome,
                elapsedMs: Math.round(performance.now() - trace.startedAt),
                poolRssBeforeBytes: trace.poolRssBeforeBytes, poolRssAfterBytes: process.memoryUsage.rss(),
            });
            resolve(result);
        };
        const finish = (result: RouteReply) => settle(result, result.error ? 'error' : 'replied');
        const abort = () => settle({ id, plan: null }, 'aborted');
        const timeout = setTimeout(() => settle({ id, plan: null, reason: 'route_search_unavailable',
            error: 'The toolkit planner did not reply within its request window.' }, 'timeout'), (opts.maxMs ?? 8000) + 4000);
        signal?.addEventListener('abort', abort, { once: true });
        pending.set(id, finish);
        try {
            if (trace) auditEvent('task-event', 'toolkit-planner-cold-started', {
                plannerId: trace.plannerId, route: trace.route, observedAt: Date.now(), poolRssBeforeBytes: trace.poolRssBeforeBytes,
            });
            plannerWorker(id).postMessage({ id, from, to, opts } satisfies RouteRequest);
        } catch (error) {
            if (trace && !worker) auditEvent('task-event', 'toolkit-planner-stopped', { plannerId: id, observedAt: Date.now() });
            finish({ id, plan: null, error: error instanceof Error ? error.message : String(error) });
        }
    });
}
