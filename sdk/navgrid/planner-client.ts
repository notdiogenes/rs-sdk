import { Worker } from 'node:worker_threads';
import type { Coord, Leg, PlanOpts } from './levels';

export type RouteRequest = { id: number; from: Coord; to: Coord; opts: PlanOpts };
export type RouteReply = { id: number; plan: Leg[] | null; error?: string; reason?: 'search_budget_exhausted' | 'route_search_unavailable' };

let worker: Worker | undefined;
let nextId = 0;
const pending = new Map<number, (result: RouteReply) => void>();

function plannerWorker(): Worker {
    if (worker) return worker;
    const current = new Worker(new URL('./planner-worker.ts', import.meta.url));
    worker = current;
    current.on('message', (result: RouteReply) => pending.get(result.id)?.(result));
    const fail = (error: string) => {
        if (worker !== current) return;
        worker = undefined;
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
    return new Promise(resolve => {
        const finish = (result: RouteReply) => {
            clearTimeout(timeout);
            signal?.removeEventListener('abort', abort);
            pending.delete(id);
            resolve(result);
        };
        const abort = () => finish({ id, plan: null });
        const timeout = setTimeout(() => finish({ id, plan: null, reason: 'route_search_unavailable',
            error: 'The toolkit planner did not reply within its request window.' }), (opts.maxMs ?? 8000) + 4000);
        signal?.addEventListener('abort', abort, { once: true });
        pending.set(id, finish);
        try { plannerWorker().postMessage({ id, from, to, opts } satisfies RouteRequest); }
        catch (error) { finish({ id, plan: null, error: error instanceof Error ? error.message : String(error) }); }
    });
}
