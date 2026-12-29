import { plannerBlock } from '../planner-memory';
import { Worker } from 'node:worker_threads';
import { auditEnabled, auditEvent } from '../audit-trace';
import { executionContext } from '../execution-context';
import type { Coord, Leg, PlanOpts } from './levels';

export type RouteRequest = { id: number; from: Coord; to: Coord; opts: PlanOpts & { npcSize?: number; npcRange?: number } };
export type RouteReply = {
    id: number;
    plan: Leg[] | null;
    error?: string;
    reason?: 'search_budget_exhausted' | 'route_search_unavailable' | 'insufficient_transport_funds';
    shared?: { pid: number; queueMs: number; searchMs: number; queueExpired?: true; cached?: true };
    hotTransportCatalog?: true;
    npcStand?: Coord;
};

export type TransportCheck = 'current' | 'changed' | 'unavailable';

let worker: Worker | undefined;
let nextId = 0;
const pending = new Map<number, (result: RouteReply) => void>();

/** A private search can finish without another world tick. Used by the local bench. */
export function pendingToolkitRoutes(): number {
    return pending.size;
}

function toolkitSocket(): string | null | undefined {
    const scoped = executionContext.getStore()?.toolkitPlannerSocket;
    return scoped === undefined ? process.env.RS_TOOLKIT_PLANNER_SOCKET : scoped;
}

// Retry only the supervisor's explicit drain response. A failed search is
// never replayed. Start the queue budget when the request can be admitted.
async function sharedPost(socket: string, path: string, body: () => string, budget: number, signal?: AbortSignal) {
    const limit = AbortSignal.timeout(190_000);
    const stop = signal ? AbortSignal.any([limit, signal]) : limit;
    for (;;) {
        stop.throwIfAborted();
        const bench = /^bench:[0-9a-f]{40}$/.test(socket);
        const response = await fetch((bench ? 'http://127.0.0.1:17781/' : 'http://toolkit-planner/') + path, {
            ...(!bench && { unix: socket }), method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(bench && { authorization: socket }) },
            body: body(), signal: AbortSignal.any([stop, AbortSignal.timeout(budget)]),
        });
        if (response.status !== 503 || response.headers.get('X-Fleet-Planner') !== 'updating') return response;
        await response.body?.cancel();
        await new Promise(resolve => setTimeout(resolve, 250));
    }
}

export async function checkToolkitTransport(id: string, version: string, signal?: AbortSignal): Promise<TransportCheck> {
    const socket = toolkitSocket();
    if (!socket || signal?.aborted) return 'unavailable';
    try {
        const response = await sharedPost(socket, 'validate-transport', () => JSON.stringify({ id, version }), 30_000, signal);
        if (!response.ok) {
            await response.body?.cancel();
            return 'unavailable';
        }
        const result = await response.json() as { current?: unknown } | null;
        return result?.current === true ? 'current' : result?.current === false ? 'changed' : 'unavailable';
    } catch {
        return 'unavailable';
    }
}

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

async function requestSharedRoute(socket: string, query: RouteRequest, signal?: AbortSignal): Promise<RouteReply> {
    const { id, from, to, opts } = query;
    const queuedAt = Date.now();
    const queueBudgetMs = 30_000;
    const budget = (opts.maxMs ?? 8000) + queueBudgetMs + 4000;
    const navTravel = process.env.NAV_TRAVEL?.toLowerCase();
    const graph = process.env.NAV_GRAPH;
    const teleports = opts.teleports;
    const routeOpts: RouteRequest['opts'] = {
        ...opts,
        graph: opts.graph ?? (graph === 'v3' || graph === 'v2' ? graph : 'base'),
        reachGate: opts.reachGate ?? process.env.NAV_REACH_GATE === '1',
        travel: navTravel === '0' || navTravel === 'false' || navTravel === 'off' ? false : opts.travel,
        teleports: teleports && {
            ...teleports,
            inv: teleports.inv instanceof Map ? Object.fromEntries(teleports.inv) : teleports.inv,
            deny: teleports.deny && Array.from(teleports.deny),
            only: teleports.only && Array.from(teleports.only),
        },
    };
    try {
        const response = await sharedPost(socket, 'route', () => {
            const now = Date.now();
            return JSON.stringify({ id, from, to, opts: routeOpts, queuedAt: now, queueDeadline: now + queueBudgetMs });
        }, budget, signal);
        if (!response.ok) {
            await response.body?.cancel();
            throw new Error(`HTTP ${response.status}`);
        }
        const result = await response.json() as RouteReply;
        if (result.id !== id) throw new Error('Mismatched toolkit planner response');
        if (auditEnabled) auditEvent('task-event', 'toolkit-planner-shared-route', {
            route: { from, to }, outcome: result.error ? 'error' : 'replied', reason: result.reason,
            elapsedMs: Date.now() - queuedAt, plannerPid: result.shared?.pid,
            queueMs: result.shared?.queueMs, searchMs: result.shared?.searchMs,
            queueExpired: result.shared?.queueExpired, cached: result.shared?.cached,
        });
        return result;
    } catch (error) {
        if (signal?.aborted) return { id, plan: null };
        return { id, plan: null, reason: 'route_search_unavailable', error: error instanceof Error && error.name === 'TimeoutError'
            ? 'The shared toolkit planner did not reply within its request window.'
            : 'The shared toolkit planner is unavailable.' };
    }
}

export function requestToolkitRoute(from: Coord, to: Coord, opts: RouteRequest['opts'], signal?: AbortSignal): Promise<RouteReply> {
    const id = ++nextId;
    if (signal?.aborted) return Promise.resolve({ id, plan: null });
    const socket = toolkitSocket();
    if (socket === null) return Promise.resolve({ id, plan: null, reason: 'route_search_unavailable',
        error: 'The shared toolkit planner is unavailable.' });
    if (socket) return requestSharedRoute(socket, { id, from, to, opts }, signal);
    const cold = !worker;
    // Older controllers already supply RS_ACTIVITY and RS_PATHFINDING_SOCKET.
    // This check is deliberately after shared dispatch and before worker creation.
    if (cold && process.platform === 'linux' && (process.env.RS_FLEET_SHARED_PLANNER === '1' ||
        (process.env.RS_ACTIVITY && process.env.RS_PATHFINDING_SOCKET))) {
        const error = plannerBlock('private');
        if (error) {
            auditEvent('task-event', 'toolkit-planner-start-deferred', { error, route: { from, to } });
            return Promise.resolve({ id, plan: null, reason: 'route_search_unavailable', error });
        }
    }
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
