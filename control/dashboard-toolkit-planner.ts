import { nativeRoutes, plannerAvailable, type NativePlanner } from './dashboard-native-routes';
import { plannerInputs } from './planner-inputs';
import { lstatSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { plannerRollout, probePlanner, rejectionReasons, type Pin, type Saved, type Service } from './planner-rollout';
import type { MonitorProcess } from './dashboard-monitor';
import type { dashboardRevisions } from './dashboard-revisions';
export { toolkitPlannerInputChanged } from './planner-rollout';

type Message = { type: 'ready'; hotTransportCatalog?: boolean }
    | { type: 'transports-installed'; token: string; ok: boolean };

function clearSocket(path: string) {
    const stale = lstatSync(path, { throwIfNoEntry: false });
    if (!stale) return;
    if (!stale.isSocket()) throw Error('Toolkit socket path already in use');
    unlinkSync(path);
}

function readState(path?: string): Saved | undefined {
    if (!path) return;
    try {
        const value = JSON.parse(readFileSync(path, 'utf8')) as Saved;
        const valid = (id: string) => /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(id);
        if (valid(value.good) && (!value.rejected || valid(value.rejected)) &&
            (!value.catalog || valid(value.catalog))) {
            if (!value.rejected || !value.reason || !rejectionReasons.includes(value.reason)) delete value.reason;
            const old = value.fallback;
            if (old && (!valid(old.revision) || !valid(old.catalog) || !Number.isSafeInteger(old.since)
                || old.revision === value.good)) delete value.fallback;
            return value;
        }
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('[fleet-toolkit-planner] State unavailable', error);
    }
}

// Older state files only recorded the rejected pin. Recover a known reason
// from this service's own rollback notices when the journal is readable.
// Never forward arbitrary journal messages or delay startup for diagnostics.
async function previousRollback(saved: Saved) {
    if (saved.reason || !saved.rejected || process.platform !== 'linux') return saved.reason;
    const suffix = ' · using ' + saved.good.slice(0, 8);
    const prefix = '[fleet-toolkit-planner] Route planner rolled back · ';
    try {
        const child = Bun.spawn(['/usr/bin/journalctl', '--unit=rs-sdk-fleet-runtime.service',
            '--no-pager', '--output=cat', '--lines=1', '--since=7 days ago',
            '--grep=^\\[fleet-toolkit-planner\\] Route planner rolled back · .+' + suffix + '$'],
            { stdin: 'ignore', stdout: 'pipe', stderr: 'ignore' });
        const timeout = setTimeout(() => child.kill(), 2000);
        try {
            const line = (await new Response(child.stdout).text()).trim();
            if (await child.exited === 0) return rejectionReasons.find(reason => line === prefix + reason + suffix);
        } finally { clearTimeout(timeout); }
    } catch { /* No journal on some installations. */ }
}

type PlannerTransport = {
    clear(endpoint: string): void;
    listen(endpoint: string, handle: (request: Request) => Promise<Response>): void;
    request(endpoint: string, path: string, init: RequestInit): Promise<Response>;
};
const unixTransport: PlannerTransport = {
    clear: clearSocket,
    listen(endpoint, handle) {
        Bun.serve({ unix: endpoint, maxRequestBodySize: 65_536,
            fetch(request, server) {
                server.timeout(request, 0);
                return handle(request);
            },
        });
    },
    request(endpoint, path, init) {
        return fetch('http://toolkit-planner' + path, { ...init, unix: endpoint });
    },
};

export function dashboardToolkitPlanner(socket: string, revisions: ReturnType<typeof dashboardRevisions>,
    native?: { repo: string; ready(): Promise<void>; current(): NativePlanner | undefined }, statePath?: string,
    transport: PlannerTransport = unixTransport) {
    let processReading: MonitorProcess | null = null;
    let start: Promise<void> | undefined;
    const events: Array<{ at: number; bot: string; label: string; kind: 'planner-start' }> = [];
    const backend = socket + '.worker';
    const saved = readState(statePath);
    let stored = JSON.stringify(saved);
    function save(state: Saved) {
        const text = JSON.stringify(state);
        if (!statePath || text === stored) return;
        try {
            const temporary = statePath + '.tmp';
            writeFileSync(temporary, text, { mode: 0o600 });
            renameSync(temporary, statePath);
            stored = text;
        } catch (error) { console.error('[fleet-toolkit-planner] Cannot persist planner release', error); }
    }

    async function launch(pin: Pin, revision: string, signal: AbortSignal): Promise<Service> {
        if (native) {
            const target = native.current();
            if (target && await plannerAvailable(target.socket, await plannerInputs(native.repo, revision))) {
                const router = nativeRoutes(pin.path, native.current);
                const install = async (text: string) => (await router.install(text))?.ok === true;
                const candidate = { live: () => native.current()?.pid === target.pid, install,
                    request: router.request, close: router.close, compatibilityActive: router.compatibilityActive };
                try {
                    if (await install(await revisions.toolkitTransportCatalog(revision))) {
                        await probePlanner(candidate, signal);
                        return candidate;
                    }
                } catch (error) { console.error('[fleet-toolkit-planner] Native probe failed', error); }
                await router.close();
            }
        }
        signal.throwIfAborted();
        transport.clear(backend);
        const ready = Promise.withResolvers<boolean>();
        let pending: { token: string; finish(ok: boolean): void } | undefined;
        const child = Bun.spawn([process.execPath, '--no-env-file', pin.path, backend], {
            stdout: 'inherit', stderr: 'inherit', stdin: 'ignore',
            env: { ...process.env, NAV_GRAPH: undefined, NAV_REACH_GATE: undefined, NAV_TRAVEL: undefined },
            ipc(message: Message | undefined) {
                if (message?.type === 'ready') ready.resolve(!!message.hotTransportCatalog);
                if (message?.type === 'transports-installed' && message.token === pending?.token) pending?.finish(message.ok);
            },
        });
        const at = Date.now();
        processReading = { kind: 'toolkit-planner', bot: null, pid: child.pid, startedAt: new Date(at).toISOString() };
        events.push({ at, bot: 'Shared toolkit planner', kind: 'planner-start', label: 'Route planner ' + revision.slice(0, 8) });
        while (events.length > 60) events.shift();
        let running = true;
        const exited = child.exited.then(() => {
            running = false;
            processReading = null;
            ready.resolve(false);
            pending?.finish(false);
        });
        async function close() {
            if (running) child.kill('SIGKILL');
            await exited;
            transport.clear(backend);
        }
        const cancel = () => ready.resolve(false);
        signal.addEventListener('abort', cancel, { once: true });
        const capable = await ready.promise;
        signal.removeEventListener('abort', cancel);
        if (!running || signal.aborted || !capable) {
            await close();
            signal.throwIfAborted();
            throw Error('Planner failed to start or lacks transport support');
        }
        return {
            close, live: () => running,
            async request(request) {
                const path = new URL(request.url).pathname;
                if (path !== '/route' && path !== '/validate-transport' && path !== '/health')
                    return new Response(null, { status: 404 });
                return transport.request(backend, path, {
                    method: request.method, keepalive: false,
                    headers: { 'Content-Type': 'application/json' },
                    body: request.method === 'POST' ? await request.text() : undefined,
                    signal: AbortSignal.any([request.signal, AbortSignal.timeout(60_000)]),
                });
            },
            install(text) {
                if (!running) return Promise.resolve(false);
                const token = crypto.randomUUID();
                return new Promise<boolean>(resolve => {
                    const finish = (ok: boolean) => {
                        clearTimeout(timer);
                        pending = undefined;
                        resolve(ok);
                    };
                    const timer = setTimeout(() => finish(false), 20_000);
                    pending = { token, finish };
                    try { child.send({ type: 'install-transports', token, text }); }
                    catch { finish(false); }
                });
            },
        };
    }

    let overloaded: (() => boolean) | undefined;
    const rollout = plannerRollout({ source: revisions, launch, saved, save,
        overloaded: () => overloaded?.() ?? false,
        changed: message => { if (message) console.log('[fleet-toolkit-planner]', message); },
    });
    function check() {
        return rollout.check().catch(error => console.error('[fleet-toolkit-planner] Release check failed', error));
    }
    async function prepare() {
        if (saved?.rejected) {
            void previousRollback(saved).then(reason => {
                if (!reason) return;
                events.push({ at: Date.now(), bot: 'Shared toolkit planner', kind: 'planner-start',
                    label: 'Previous rollback of ' + saved.rejected!.slice(0, 8) + ' · ' + reason });
            });
        }
        transport.clear(socket);
        transport.listen(socket, request => rollout.request(request).catch(() => new Response(null, { status: 503 })));
        await native?.ready().catch(() => {});
        await check();
        setInterval(check, 5000).unref();
    }
    return {
        prepare(cpuPressure?: () => boolean) {
            overloaded ??= cpuPressure;
            return start ??= prepare();
        },
        // Existing task snapshots speak the stable route/validation protocol.
        // Solver recovery does not change which task snapshot owns a run.
        async socketFor(_taskRevision: string | undefined) {
            await (start ??= prepare());
            void check();
            return socket;
        },
        taskRevision: rollout.taskRevision,
        status: rollout.status,
        monitoredProcess: () => processReading,
        compatibilityActive: rollout.compatibilityActive,
        monitorTimeline: (since: number) => events.filter(event => event.at >= since),
    };
}
