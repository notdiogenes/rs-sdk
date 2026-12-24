// Some sandboxed Linux runners support loopback TCP only.
import { handlePathfindingRequest } from '../../sdk/pathfinding-server';
import { handleToolkitPlannerRequest } from '../../sdk/navgrid/planner-service';
import { warmToolkitPlanner } from '../../sdk/navgrid/planner-engine';
import { initPathfinding } from '../../sdk/pathfinding';
if (!process.env.RS_BENCH_ROUTE_TOKEN) throw Error('Expected a benchmark token');
initPathfinding();
warmToolkitPlanner();
Bun.gc(true);
Bun.serve({ hostname: '127.0.0.1', port: 17781, fetch(request) {
    if (request.headers.get('authorization') !== process.env.RS_BENCH_ROUTE_TOKEN) return new Response(null, { status: 403 });
    return new URL(request.url).pathname === '/query' ? handlePathfindingRequest(request) : handleToolkitPlannerRequest(request);
} });
