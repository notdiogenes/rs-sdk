import { lstatSync, unlinkSync } from 'node:fs';
import type { MonitorProcess } from './dashboard-monitor';
import type { dashboardRevisions } from './dashboard-revisions';

const START_TIMEOUT_MS = 60_000;

export function toolkitPlannerInputChanged(path: string) {
    // Client transport and movement execution do not change the shared solver.
    if (path === 'sdk/navgrid/planner-client.ts' || path === 'sdk/navgrid/travel-executor.ts') return false;
    return path.startsWith('sdk/navgrid/') || path === 'sdk/collision-data.json'
        || path.startsWith('server/vendor/rsmod-pathfinder/')
        || path === 'server/content/pack/loc.pack' || (path.startsWith('server/content/scripts/') && path.endsWith('.loc'));
}

export function dashboardToolkitPlanner(socket: string, revisions: ReturnType<typeof dashboardRevisions>) {
    let revision: string | undefined;
    let processReading: MonitorProcess | null = null;
    let start: Promise<void> | undefined;
    const events: Array<{ at: number; bot: string; label: string; kind: 'planner-start' }> = [];

    async function supervise(started: () => void) {
        const pinnedRevision = await revisions.head();
        const release = await revisions.pinToolkitPlanner(pinnedRevision);
        revision = pinnedRevision;
        let backoff = 1000;
        try {
            for (;;) {
                try {
                    const stale = lstatSync(socket, { throwIfNoEntry: false });
                    if (stale) {
                        if (!stale.isSocket()) throw new Error('The toolkit planner socket path is already in use.');
                        unlinkSync(socket);
                    }
                    const ready = Promise.withResolvers<boolean>();
                    const child = Bun.spawn([process.execPath, '--no-env-file', release.path, socket], {
                        stdout: 'inherit', stderr: 'inherit', stdin: 'ignore',
                        env: { ...process.env, NAV_GRAPH: undefined, NAV_REACH_GATE: undefined, NAV_TRAVEL: undefined },
                        ipc(message) {
                            if (message?.type === 'ready') ready.resolve(true);
                        },
                    });
                    const at = Date.now();
                    processReading = { kind: 'toolkit-planner', bot: null, pid: child.pid, startedAt: new Date(at).toISOString() };
                    events.push({ at, bot: 'Shared toolkit planner', kind: 'planner-start', label: 'Cold route planner start' });
                    while (events.length > 60) events.shift();
                    const exited = child.exited.then(code => { ready.resolve(false); return code; });
                    const timeout = setTimeout(() => ready.resolve(false), START_TIMEOUT_MS);
                    if (await ready.promise.finally(() => clearTimeout(timeout))) backoff = 1000;
                    else {
                        console.error('[fleet-toolkit-planner] Did not become ready.');
                        if (child.exitCode === null) child.kill('SIGKILL');
                        await exited;
                    }
                    started();
                    const code = await exited;
                    console.error(`[fleet-toolkit-planner] Exited (${code}). Restarting.`);
                } catch (error) {
                    console.error('[fleet-toolkit-planner] Could not start.', error);
                    started();
                } finally {
                    processReading = null;
                }
                await Bun.sleep(backoff);
                backoff = Math.min(backoff * 2, 30_000);
            }
        } finally {
            await release.release();
        }
    }

    return {
        prepare() {
            return start ??= new Promise<void>(resolve => {
                void supervise(resolve).catch(error => {
                    console.error('[fleet-toolkit-planner] Could not read the planner release.', error);
                    resolve();
                });
            });
        },
        async socketFor(taskRevision: string | undefined) {
            if (!revision || !taskRevision) return undefined;
            if (revision === taskRevision) return socket;
            const changed = await revisions.changedPaths(revision, taskRevision);
            return changed.some(toolkitPlannerInputChanged) ? undefined : socket;
        },
        monitoredProcess: () => processReading,
        monitorTimeline: (since: number) => events.filter(event => event.at >= since),
    };
}
