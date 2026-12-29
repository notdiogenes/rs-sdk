import { currentToolkitTransportVersion, installToolkitTransports, type Coord } from './levels';
import type { RouteReply, RouteRequest } from './planner-client';
import { solveToolkitRoute, warmToolkitPlanner } from './planner-engine';

function coordinate(value: Partial<Coord> | undefined): boolean {
    return !!value && [value.x, value.z, value.level].every(Number.isSafeInteger);
}

export function handleToolkitTransportInstall(message: unknown) {
    if (!message || typeof message !== 'object') return;
    const { type, token, text } = message as { type?: unknown; token?: unknown; text?: unknown };
    if (type !== 'install-transports' || typeof token !== 'string') return;
    const reply = { type: 'transports-installed', token };
    try {
        if (typeof text !== 'string') throw new Error('Expected transport records as JSON.');
        const changed = installToolkitTransports(JSON.parse(text));
        return { ...reply, ok: true, changed };
    } catch (error) {
        return { ...reply, ok: false, error: error instanceof Error ? error.message : 'Invalid transport catalog.' };
    }
}

// A newly bound socket can be ready before it has solved a route.
// Keep this per process so a replacement cannot inherit its predecessor's proof.
let lastRouteAt: number | null = null;

export async function handleToolkitPlannerRequest(request: Request, solve = solveToolkitRoute): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === '/health' && request.method === 'GET') return Response.json({ status: 'ok', pid: process.pid, lastRouteAt });
    if (path === '/validate-transport' && request.method === 'POST') {
        const record: { id?: unknown; version?: unknown } | null = await request.json().catch(() => null);
        if (typeof record?.id !== 'string' || !record.id || typeof record.version !== 'string' || !record.version) {
            return new Response(null, { status: 400 });
        }
        return Response.json({ current: currentToolkitTransportVersion(record.id) === record.version });
    }
    if (path !== '/route' || request.method !== 'POST') return new Response(null, { status: 404 });
    const received: (Partial<RouteRequest> & { queuedAt?: number; queueDeadline?: number }) | null =
        await request.json().catch(() => null);
    if (!received || !Number.isSafeInteger(received.id) || !coordinate(received.from) || !coordinate(received.to)
        || !received.opts || typeof received.opts !== 'object' || Array.isArray(received.opts)
        || typeof received.queuedAt !== 'number' || !Number.isFinite(received.queuedAt)
        || typeof received.queueDeadline !== 'number' || !Number.isFinite(received.queueDeadline)) {
        return new Response(null, { status: 400 });
    }
    const startedAt = Date.now();
    // The synchronous solver mutates collision for v3 routes. Let each search
    // finish on this thread before another one touches that collision state.
    const query = received as RouteRequest;
    const queueExpired = startedAt >= received.queueDeadline;
    // Shared clients budget 8 s for an unspecified search. Never let an
    // unbounded search monopolize the synchronous solver and expire its queue.
    if (query.opts.npcSize === undefined && (!Number.isFinite(query.opts.maxMs) || !(query.opts.maxMs! > 0))) {
        query.opts.maxMs = 8000;
    }
    const result: RouteReply = request.signal.aborted || queueExpired
        ? { id: query.id, plan: null, reason: 'route_search_unavailable', error: 'The shared toolkit planner queue timed out.' }
        : solve(query);
    if (result.plan?.length && !result.error) lastRouteAt = Date.now();
    return Response.json({
        ...result, hotTransportCatalog: true,
        shared: { pid: process.pid, queueMs: Math.max(0, startedAt - received.queuedAt), searchMs: Date.now() - startedAt,
            queueExpired: queueExpired || undefined },
    });
}

if (import.meta.main) {
    const socket = process.argv[2];
    if (!socket) throw new Error('Expected the toolkit planner socket as an argument');
    // The runtime owns this child. It must not outlive a runtime shutdown.
    if (process.connected) process.once('disconnect', () => process.exit(0));
    const startedAt = performance.now();
    warmToolkitPlanner();
    Bun.gc(true);
    Bun.serve({ unix: socket, maxRequestBodySize: 65_536,
        fetch(request, server) {
            server.timeout(request, 0);
            return handleToolkitPlannerRequest(request);
        },
    });
    if (process.connected) {
        process.on('message', message => {
            const reply = handleToolkitTransportInstall(message);
            if (reply) process.send?.(reply);
        });
        process.send?.({ type: 'ready', hotTransportCatalog: true });
    }
    console.log('[fleet-toolkit-planner] ready', JSON.stringify({
        pid: process.pid, elapsedMs: Math.round(performance.now() - startedAt),
        rssBytes: process.memoryUsage.rss(), peakRssKiB: process.resourceUsage().maxRSS,
    }));
}
