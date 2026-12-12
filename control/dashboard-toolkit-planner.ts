import { nativeRoutes, plannerAvailable, type NativePlanner } from './dashboard-native-routes';
import { plannerInputs } from './planner-inputs';
import { lstatSync, unlinkSync } from 'node:fs';
import type { MonitorProcess } from './dashboard-monitor';
import type { dashboardRevisions } from './dashboard-revisions';

const START_TIMEOUT_MS = 60_000;
const TRANSPORT_CHECK_MS = 5_000;
const TRANSPORT_INSTALL_TIMEOUT_MS = 20_000;
const transportPath = 'sdk/navgrid/transports.json';

type InstallReply = { type: 'transports-installed'; token: string; ok: boolean; changed?: boolean; error?: string };
type PlannerMessage = InstallReply | { type: 'ready'; hotTransportCatalog?: boolean };
type TransportRelease = { revision: string; text: string };
type RunningPlanner = {
    compatibilityActive?(): boolean;
    install(text: string): Promise<InstallReply | undefined>;
    installedRevision: string | undefined;
    checkedRevision?: string;
    refresh?: Promise<void>;
};

export function toolkitPlannerInputChanged(path: string) {
    // Client transport and movement execution do not change the shared solver.
    if (path === 'sdk/navgrid/planner-client.ts' || path === 'sdk/navgrid/travel-executor.ts') return false;
    return path.startsWith('sdk/navgrid/') || path === 'sdk/collision-data.json'
        || path.startsWith('server/vendor/rsmod-pathfinder/')
        || path === 'server/content/pack/loc.pack' || (path.startsWith('server/content/scripts/') && path.endsWith('.loc'));
}

export function dashboardToolkitPlanner(socket: string, revisions: ReturnType<typeof dashboardRevisions>,
    native?: { repo: string; ready(): Promise<void>; current(): NativePlanner | undefined }) {
    let revision: string | undefined;
    let processReading: MonitorProcess | null = null;
    let start: Promise<void> | undefined;
    let hotTransportCatalog = false;
    let active: RunningPlanner | undefined;
    let lastGood: TransportRelease | undefined;
    const events: Array<{ at: number; bot: string; label: string; kind: 'planner-start' }> = [];

    function refreshTransports(planner: RunningPlanner, pinnedRevision: string) {
        return planner.refresh ??= (async () => {
            const head = await revisions.head();
            if (active !== planner || head === planner.checkedRevision) return;
            const changes = await revisions.changedPaths(pinnedRevision, head);
            if (changes.some(path => path !== transportPath && toolkitPlannerInputChanged(path))) {
                planner.checkedRevision = head;
                return;
            }
            if (planner.installedRevision && !(await revisions.changedPaths(planner.installedRevision, head)).includes(transportPath)) {
                planner.checkedRevision = head;
                return;
            }
            const text = await revisions.toolkitTransportCatalog(head).catch(error => {
                console.error('[fleet-toolkit-planner] Keeping the last valid transport catalog:', error);
                planner.checkedRevision = head;
                return undefined;
            });
            if (text === undefined || head !== await revisions.head() || active !== planner) return;
            const result = await planner.install(text);
            if (active !== planner) return;
            if (!result) {
                // The acknowledgement can arrive late. Reconcile from HEAD on the next check.
                planner.installedRevision = undefined;
                console.error('[fleet-toolkit-planner] Transport catalog install was not acknowledged.');
                return;
            }
            planner.checkedRevision = head;
            if (!result.ok) {
                console.error('[fleet-toolkit-planner] Keeping the last valid transport catalog:', result.error);
                return;
            }
            planner.installedRevision = head;
            lastGood = { revision: head, text };
        })().catch(error => {
            console.error('[fleet-toolkit-planner] Could not check the transport catalog:', error);
        }).finally(() => { planner.refresh = undefined; });
    }

    async function supervise(started: () => void) {
        const pinnedRevision = await revisions.head();
        const release = await revisions.pinToolkitPlanner(pinnedRevision);
        revision = pinnedRevision;
        let backoff = 1000;
        try {
            for (;;) {
                let refreshTimer: ReturnType<typeof setInterval> | undefined;
                try {
                    const stale = lstatSync(socket, { throwIfNoEntry: false });
                    if (stale) {
                        if (!stale.isSocket()) throw new Error('The toolkit planner socket path is already in use.');
                        unlinkSync(socket);
                    }
                    if (native) {
                        await native.ready().catch(() => {});
                        const target = native.current();
                        if (target && await plannerAvailable(target.socket, await plannerInputs(native.repo, pinnedRevision))) {
                            const router = nativeRoutes(release.path, native.current);
                            const planner: RunningPlanner = {
                                installedRevision: undefined, install: router.install, compatibilityActive: router.compatibilityActive,
                            };
                            const text = await revisions.toolkitTransportCatalog(pinnedRevision);
                            if ((await router.install(text))?.ok) {
                                planner.installedRevision = pinnedRevision;
                                lastGood = { revision: pinnedRevision, text };
                                const server = Bun.serve({ unix: socket, maxRequestBodySize: 65_536,
                                    fetch(request, server) {
                                        server.timeout(request, 0);
                                        return router.request(request).catch(() => new Response(null, { status: 503 }));
                                    },
                                });
                                active = planner;
                                hotTransportCatalog = true;
                                const refresh = () => refreshTransports(planner, pinnedRevision);
                                refreshTimer = setInterval(refresh, TRANSPORT_CHECK_MS);
                                refreshTimer.unref();
                                started();
                                // The pathfinder supervisor replaces a failed native process.
                                // Switch to the original planner if it rolls back to Bun.
                                for (;;) {
                                    await Bun.sleep(1000);
                                    if (native.current()) continue;
                                    await native.ready().catch(() => {});
                                    if (!native.current()) break;
                                }
                                server.stop(true);
                                continue;
                            }
                        }
                    }
                    const ready = Promise.withResolvers<{ hotTransportCatalog?: boolean } | undefined>();
                    let pending: { token: string; finish(result?: InstallReply): void } | undefined;
                    const child = Bun.spawn([process.execPath, '--no-env-file', release.path, socket], {
                        stdout: 'inherit', stderr: 'inherit', stdin: 'ignore',
                        env: { ...process.env, NAV_GRAPH: undefined, NAV_REACH_GATE: undefined, NAV_TRAVEL: undefined },
                        ipc(message: PlannerMessage | undefined) {
                            if (message?.type === 'ready') ready.resolve(message);
                            if (message?.type === 'transports-installed' && pending && message.token === pending.token) {
                                pending.finish(message);
                            }
                        },
                    });
                    const at = Date.now();
                    processReading = { kind: 'toolkit-planner', bot: null, pid: child.pid, startedAt: new Date(at).toISOString() };
                    events.push({ at, bot: 'Shared toolkit planner', kind: 'planner-start', label: 'Cold route planner start' });
                    while (events.length > 60) events.shift();
                    const exited = child.exited.then(code => {
                        ready.resolve(undefined);
                        pending?.finish();
                        return code;
                    });
                    const timeout = setTimeout(() => ready.resolve(undefined), START_TIMEOUT_MS);
                    const capability = await ready.promise.finally(() => clearTimeout(timeout));
                    if (capability) {
                        backoff = 1000;
                        hotTransportCatalog = capability.hotTransportCatalog === true;
                        if (hotTransportCatalog) {
                            const planner: RunningPlanner = {
                                installedRevision: pinnedRevision,
                                install(text) {
                                    if (child.exitCode !== null) return Promise.resolve(undefined);
                                    const token = crypto.randomUUID();
                                    return new Promise(resolve => {
                                        const finish = (result?: InstallReply) => {
                                            clearTimeout(timer);
                                            pending = undefined;
                                            resolve(result);
                                        };
                                        const timer = setTimeout(finish, TRANSPORT_INSTALL_TIMEOUT_MS);
                                        pending = { token, finish };
                                        try { child.send({ type: 'install-transports', token, text }); }
                                        catch { finish(); }
                                    });
                                },
                            };
                            if (lastGood) {
                                const result = await planner.install(lastGood.text);
                                planner.installedRevision = result?.ok ? lastGood.revision : undefined;
                            }
                            if (child.exitCode === null) {
                                active = planner;
                                const refresh = () => refreshTransports(planner, pinnedRevision);
                                void refresh();
                                refreshTimer = setInterval(refresh, TRANSPORT_CHECK_MS);
                                refreshTimer.unref();
                            }
                        }
                    } else {
                        console.error('[fleet-toolkit-planner] Did not become ready.');
                        if (child.exitCode === null) child.kill('SIGKILL');
                        await exited;
                    }
                    started();
                    const code = await exited;
                    console.error('[fleet-toolkit-planner] Exited (' + code + '). Restarting.');
                } catch (error) {
                    console.error('[fleet-toolkit-planner] Could not start.', error);
                    started();
                } finally {
                    clearInterval(refreshTimer);
                    active = undefined;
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
            const running = active;
            const pinnedRevision = revision;
            if (!pinnedRevision || !taskRevision) return undefined;
            if (pinnedRevision === taskRevision) return socket;
            const changed = await revisions.changedPaths(pinnedRevision, taskRevision);
            if (changed.some(path => !(hotTransportCatalog && path === transportPath) && toolkitPlannerInputChanged(path))) {
                return undefined;
            }
            if (running && running === active && changed.includes(transportPath)) void refreshTransports(running, pinnedRevision);
            return socket;
        },
        monitoredProcess: () => processReading,
        compatibilityActive: () => active?.compatibilityActive?.() ?? false,
        monitorTimeline: (since: number) => events.filter(event => event.at >= since),
    };
}
