import { join } from 'node:path';
import { dashboardRevisions } from './dashboard-revisions';
import { awsMetricsStore } from './dashboard-aws-metrics';
import { connectDashboardRuntime, fleetSupervisorPolicyVersion, type RuntimeHealth } from './dashboard-runtime-transport';
import type * as SupervisorPolicy from './dashboard-supervisor-policy';
import { isTaskPolicy, type DashboardTaskPolicy } from './dashboard-task-policy-contract';
import type { ActivityUpdateSource } from './dashboard-activity-updates';

export async function createDashboardSupervisorHandler(source: string, stateDir: string, runtime: ReturnType<typeof connectDashboardRuntime>) {
    const deadline = Date.now() + 60_000;
    let health: RuntimeHealth;
    for (;;) {
        try {
            health = await runtime.health();
            break;
        } catch (error) {
            if (Date.now() >= deadline) throw error;
            await Bun.sleep(250);
        }
    }

    const revisions = dashboardRevisions(source, stateDir);
    const sourceRevision = process.env.RS_FLEET_SUPERVISOR_REVISION;
    const updates: ActivityUpdateSource = {
        load: revisions.load<DashboardTaskPolicy>('dashboard-task-policy.ts', isTaskPolicy, 'activity update policy', undefined, {
            resolveRevision: () => runtime.call('policyRevision'),
        }),
        changedPaths: revisions.changedPaths,
    };
    // Keep one database connection and polling schedule across policy swaps,
    // including while a previous policy still has a refresh in flight.
    const metrics = awsMetricsStore(stateDir);
    const handlers = new WeakMap<object, ReturnType<typeof SupervisorPolicy.createSupervisorHandler>>();
    const load = revisions.load<typeof SupervisorPolicy>('dashboard-supervisor-policy.ts', (module: unknown) => {
        const candidate = module as Partial<typeof SupervisorPolicy> | null;
        if (candidate?.supervisorPolicyVersion !== fleetSupervisorPolicyVersion ||
            candidate.runtimeProtocol !== health.protocol || typeof candidate.createSupervisorHandler !== 'function') return false;
        const handle = candidate.createSupervisorHandler(runtime.call, updates, stateDir, metrics);
        if (typeof handle !== 'function') return false;
        handlers.set(candidate, handle);
        return true;
    }, 'supervisor policy', undefined, {
        lastGoodPath: join(stateDir, 'supervisor.last-good'),
        ...(sourceRevision && { resolveRevision: async () => sourceRevision }),
    });

    await load();
    let polling = false;
    const poll = setInterval(async () => {
        if (polling) return;
        polling = true;
        try {
            const release = await load();
            await handlers.get(release.value)?.poll?.();
        } catch (error) {
            console.error('Could not check Fleet Desk queues.', error);
        } finally {
            polling = false;
        }
    }, 2500);
    poll.unref();
    return async (request: Request) => {
        try {
            const release = await load();
            if (new URL(request.url).pathname === '/internal/supervisor-health' && request.method === 'GET') {
                const status = await runtime.health();
                return Response.json({ revision: release.revision, pid: process.pid, runtimePid: status.pid,
                    runtimeProtocol: status.protocol });
            }
            return await handlers.get(release.value)!(request);
        } catch {
            return Response.json({ error: 'Fleet Desk runtime is temporarily unavailable.' },
                { status: 503, headers: { 'Cache-Control': 'no-store' } });
        }
    };
}

if (import.meta.main) {
    const [stateDir, socket, runtimeSocket] = process.argv.slice(2);
    if (!stateDir || !socket || !runtimeSocket || socket === runtimeSocket) {
        throw new Error('Expected the dashboard state directory, supervisor socket and separate runtime socket.');
    }
    const handle = await createDashboardSupervisorHandler(import.meta.dir, stateDir, connectDashboardRuntime(runtimeSocket));
    const server = Bun.serve({
        unix: socket,
        maxRequestBodySize: 16_384,
        fetch(request, server) {
            server.timeout(request, 95);
            return handle(request);
        },
    });
    process.once('SIGTERM', () => {
        void server.stop().then(() => process.exit(0));
    });
}
