import { parentPort } from 'node:worker_threads';
import { solveToolkitRoute } from './planner-engine';
import type { RouteRequest } from './planner-client';

parentPort?.on('message', (request: RouteRequest) => {
    parentPort?.postMessage(solveToolkitRoute(request));
});
