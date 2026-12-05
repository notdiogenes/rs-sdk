import type { Coord } from './levels';
import type { RouteReply, RouteRequest } from './planner-client';
import { solveToolkitRoute, warmToolkitPlanner } from './planner-engine';

function coordinate(value: Partial<Coord> | undefined): boolean {
    return !!value && [value.x, value.z, value.level].every(Number.isSafeInteger);
}

export async function handleToolkitPlannerRequest(request: Request, solve = solveToolkitRoute): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === '/health' && request.method === 'GET') return Response.json({ status: 'ok' });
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
    const result: RouteReply = request.signal.aborted || startedAt >= received.queueDeadline
        ? { id: query.id, plan: null, reason: 'route_search_unavailable', error: 'The shared toolkit planner queue timed out.' }
        : solve(query);
    return Response.json({
        ...result, shared: { pid: process.pid, queueMs: Math.max(0, startedAt - received.queuedAt), searchMs: Date.now() - startedAt },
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
    if (process.connected) process.send?.({ type: 'ready' });
    console.log('[fleet-toolkit-planner] ready', JSON.stringify({
        pid: process.pid, elapsedMs: Math.round(performance.now() - startedAt),
        rssBytes: process.memoryUsage.rss(), peakRssKiB: process.resourceUsage().maxRSS,
    }));
}
