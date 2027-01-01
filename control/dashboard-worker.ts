import { lstatSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createDashboardRuntime } from './dashboard-runtime';
import { dashboardRevisions, taskSnapshotCache } from './dashboard-revisions';
import * as builtInPolicy from './dashboard-task-policy';
import { isTaskPolicy, type DashboardTaskPolicy, type DashboardWorkerUpdates } from './dashboard-task-policy-contract';
import type { MonitorProcess } from './dashboard-monitor';
import { bunPathfinder, pathfinderHealthy, selectPathfinder } from './dashboard-pathfinder';
import { dashboardToolkitPlanner } from './dashboard-toolkit-planner';
import { dashboardRuntimeHandler, dashboardRuntimeOperations } from './dashboard-runtime-api';
import { watchGameServer } from './dashboard-game-server';

const [botsDir, configDir, socket, mode] = process.argv.slice(2);
if (!botsDir || !configDir || !socket || (mode !== undefined && mode !== '--runtime')) {
    throw new Error('Expected the bot directory, control config directory, private socket, and optional --runtime');
}
const pathfindingSocket = join(dirname(socket), 'pathfinding.sock');
const repo = dirname(import.meta.dir);
const PATHFINDING_START_TIMEOUT = 60_000;
let pathfindingReady = false;
let monitoredPathfinder: MonitorProcess | null = null;
const stateDir = join(dirname(configDir), 'rs-sdk-public-status');
const revisions = dashboardRevisions(import.meta.dir, dirname(socket), taskSnapshotCache(stateDir));
const toolkit = dashboardToolkitPlanner(join(dirname(socket), 'toolkit.sock'), revisions, {
    repo, ready: waitForPathfinding,
    current: () => pathfindingReady && monitoredPathfinder?.implementation === 'native'
        ? { socket: pathfindingSocket, pid: monitoredPathfinder.pid } : undefined,
}, join(stateDir, 'planner-release.json'));
const releaseOptions = {
    resolveRevision: toolkit.taskRevision,
    taskScripts: (policy: DashboardTaskPolicy) => policy.activityIds.map(id => policy.activity(id).script),
};
const legacy = mode === '--runtime' ? undefined : await import('./dashboard-worker-policy');
const reloadLegacy = legacy && revisions.load<NonNullable<typeof legacy>>('dashboard-worker-policy.ts', legacy.isWorkerPolicy, 'worker policy', legacy, releaseOptions);
const reload = reloadLegacy ?? revisions.load('dashboard-task-policy.ts', isTaskPolicy, 'task policy', builtInPolicy, releaseOptions);
let policy: DashboardTaskPolicy = builtInPolicy;
const updates: DashboardWorkerUpdates = {
    async load() {
        const release = await reload();
        policy = release.value;
        return release;
    },
    current: () => policy,
    pinTask: revisions.pinTask,
    changedPaths: revisions.changedPaths,
};

async function supervisePathfinding() {
    let useRollback = false;
    for (;;) {
        try {
            // A worker that was stopped abruptly may leave its socket behind.
            const staleSocket = lstatSync(pathfindingSocket, { throwIfNoEntry: false });
            if (staleSocket) {
                if (!staleSocket.isSocket()) throw new Error('The pathfinder socket path is already in use.');
                unlinkSync(pathfindingSocket);
            }
            const launch = useRollback ? bunPathfinder(repo, pathfindingSocket)
                : await selectPathfinder(repo, configDir!, pathfindingSocket);
            console.log(`[fleet-pathfinding] Starting ${launch.implementation} pathfinder.`);
            let child;
            try {
                child = Bun.spawn(launch.command, {
                    stdin: 'ignore', stdout: 'inherit', stderr: 'inherit',
                    ...(launch.implementation === 'native' && { env: { ...process.env, RS_PATHFINDING_PARENT_PID: String(process.pid) } }),
                    // The legacy Bun child exits on IPC disconnect if its parent dies.
                    ...(launch.implementation === 'bun' && { ipc() {} }),
                });
            } catch (error) {
                if (launch.implementation === 'native') {
                    useRollback = true;
                    console.error('[fleet-pathfinding] Native release failed to launch. Falling back to Bun.', error);
                }
                throw error;
            }
            monitoredPathfinder = {
                kind: 'pathfinder', implementation: launch.implementation, bot: null, pid: child.pid, startedAt: new Date().toISOString(),
            };
            try {
                let running = true;
                const exited = child.exited.then(code => { running = false; return code; });
                const deadline = performance.now() + PATHFINDING_START_TIMEOUT;
                while (running && performance.now() < deadline) {
                    if (await pathfinderHealthy(pathfindingSocket) && running) {
                        pathfindingReady = true;
                        break;
                    }
                    await Bun.sleep(100);
                }
                if (!pathfindingReady) {
                    if (launch.implementation === 'native') {
                        useRollback = true;
                        console.error('[fleet-pathfinding] Native release failed its startup health check. Falling back to Bun.');
                    }
                    if (running) child.kill('SIGKILL');
                }
                const code = await exited;
                console.error(`[fleet-pathfinding] The ${launch.implementation} pathfinder exited (${code}). Restarting it.`);
            } finally {
                pathfindingReady = false;
                monitoredPathfinder = null;
            }
        } catch (error) {
            console.error('[fleet-pathfinding] Could not start the pathfinder.', error);
        }
        await Bun.sleep(1000);
    }
}

async function waitForPathfinding() {
    const deadline = performance.now() + PATHFINDING_START_TIMEOUT;
    while (!pathfindingReady) {
        if (performance.now() >= deadline) throw new Error('The shared pathfinder is unavailable.');
        await Bun.sleep(100);
    }
}

void supervisePathfinding();
await toolkit.prepare();
await updates.load();
const runtime = await createDashboardRuntime(botsDir, configDir, {
    socket: pathfindingSocket,
    ensureReady: waitForPathfinding,
    monitoredProcess: () => monitoredPathfinder,
    toolkit,
}, updates, watchGameServer());
const handle = reloadLegacy ? async (request: Request) => {
    const release = await reloadLegacy();
    policy = release.value;
    return release.value.handleWorkerRequest(request, runtime.execution);
} : dashboardRuntimeHandler(dashboardRuntimeOperations(runtime.execution));
Bun.serve({
    unix: socket,
    maxRequestBodySize: mode === '--runtime' ? 128 * 1024 : 16_384,
    fetch(request, server) {
        if (mode === '--runtime') server.timeout(request, 95);
        return handle(request);
    },
});
// Start only after the worker owns its socket and has restored the runtime.
revisions.startSnapshotCleanup();
