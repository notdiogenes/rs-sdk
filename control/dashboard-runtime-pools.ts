import { sdkCounters, type SdkStages } from './runtime-profile';
import { fleetDecoder, type FleetDelta, type FleetStateFrame } from '../sdk/fleet-telemetry';
import { acceptsAdapterRelease, releaseIssue, type AdapterCheck, type AdapterPlacement } from './adapter-compatibility';
import { sharedEntry, taskControlDirectory, type TaskBinding } from './shared-entry';
import type { TaskRelease } from './dashboard-task-policy-contract';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { MonitorProcess, MonitorWorker } from './dashboard-monitor';
import type { LiteBackend, RuntimeGroup } from './dashboard-runtime-groups';

function readProfile(value: unknown): MonitorWorker['profile'] {
    if (!value || typeof value !== 'object') return;
    const v = value as Record<string, unknown>;
    const number = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : undefined;
    const label = (s: unknown) => typeof s === 'string' && /^[a-z0-9_.-]{1,96}$/i.test(s) ? s : undefined;
    const cpuPercent = number(v.cpuPercent), ticks = number(v.ticks), intervalMs = number(v.intervalMs);
    if (cpuPercent == null || ticks == null || !intervalMs) return;
    const sampledAt = Date.now();
    const end = number(v.measuredAt);
    const measuredAt = end != null && end <= sampledAt && sampledAt - end < 30_000 ? end : undefined;
    const stages: Record<string, { cpuMs: number; wallMs: number }> = {};
    if (v.stages && typeof v.stages === 'object') {
        for (const key of ['character', 'collision', 'locations', 'entities', 'other', 'output']) {
            const stage = (v.stages as Record<string, any>)[key];
            const cpuMs = number(stage?.cpuMs), wallMs = number(stage?.wallMs);
            if (cpuMs != null && wallMs != null) stages[key] = { cpuMs, wallMs };
        }
    }
    const raw = v.sdkStages as Partial<SdkStages> | undefined;
    const sdkStages = raw && sdkCounters.every(key => number(raw[key]) != null)
        ? Object.fromEntries(sdkCounters.map(key => [key, raw[key]])) as SdkStages : undefined;
    return { sdkStages, heapTotal: number(v.heapTotal), externalBytes: number(v.externalBytes), cpuPercent, ticks, intervalMs, measuredAt, endTick: number(v.endTick),
        ...(Object.keys(stages).length === 6 && { stages }), cpuMsPerTick: number(v.cpuMsPerTick),
        sampledAt, packets: number(v.packets), readAttempts: number(v.readAttempts), skippedReads: number(v.skippedReads),
        stateCpuMs: number(v.stateCpuMs), peakStateMs: number(v.peakStateMs), peakStateTick: number(v.peakStateTick),
        operations: number(v.operations), operation: label(v.operation), operationCpuMs: number(v.operationCpuMs),
        activity: label(v.activity), heapMode: v.heapMode === 'small' || v.heapMode === 'default' ? v.heapMode : undefined };
}

type RuntimeKind = 'lite' | 'sdk';
type ProcessSignal = 'SIGINT' | 'SIGTERM' | 'SIGKILL';

export type RuntimeProcess = {
    readonly pid: number;
    readonly placement?: AdapterPlacement;
    readonly exitCode: number | null;
    readonly exited: Promise<number>;
    readonly groupId?: string;
    readonly backend?: LiteBackend;
    readonly exitDetail?: string;
    send(message: unknown): void;
    kill(signal: ProcessSignal): void;
};

export type RuntimeTaskProcess = RuntimeProcess & {
    stdout: ReadableStream<Uint8Array>;
    stderr: ReadableStream<Uint8Array>;
};

type LiteStart = { gatewayDir?: string; bot: string; envFile: string; cacheDir: string; receive(message: unknown): void };
type SdkStart = { binding?: TaskBinding; pinned?: TaskRelease; adapterCheck?: AdapterCheck; browser?: boolean; bot: string; script: string; cwd: string; env: Record<string, string | undefined>; receive(message: unknown): void };
type PoolChild = Pick<Bun.Subprocess, 'pid' | 'exited' | 'exitCode' | 'send' | 'kill'>;
type PoolOptions = {
    runtimeRevision?: string;
    webclient?: string;
    nativeCacheDir?: string;
    configDir?: string;
    dependencies?: string;
    spawn?(kind: RuntimeKind, receive: (message: unknown) => void, backend: LiteBackend): PoolChild;
};

type Session = MonitorWorker & {
    runtime: RuntimeKind;
    decode?: ReturnType<typeof fleetDecoder>;
    start: Record<string, unknown>;
    launched: boolean;
    exitCode: number | null;
    exitDetail?: string;
    receive(message: unknown): void;
    resolveExit(code: number): void;
    stdout?: ReturnType<typeof outputStream>;
    stderr?: ReturnType<typeof outputStream>;
};

type Host = {
    snapshots?: Map<string, () => Promise<void>>;
    newestSnapshot?: string;
    kind: RuntimeKind;
    readonly backend: LiteBackend;
    sdkHost?: MonitorProcess['sdkHost'];
    adapter?: MonitorProcess['adapter'];
    nativeWorker?: MonitorProcess['nativeWorker'];
    group: RuntimeGroup;
    child: PoolChild;
    startedAt: string;
    sessions: Map<string, Session>;
    ready: boolean;
    retiring: boolean;
    startup?: ReturnType<typeof setTimeout>;
    idle?: ReturnType<typeof setTimeout>;
};

const STARTUP_TIMEOUT = 30_000;
const IDLE_TIMEOUT = 30_000;

function outputStream() {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    let closed = false;
    const stream = new ReadableStream<Uint8Array>({
        start: target => { controller = target; },
        cancel: () => { closed = true; },
    });
    const encoder = new TextEncoder();
    return {
        stream,
        write: (chunk: string) => { if (!closed) controller.enqueue(encoder.encode(chunk)); },
        close: () => {
            if (closed) return;
            closed = true;
            controller.close();
        },
    };
}

export function createDashboardRuntimePools(options: PoolOptions = {}) {
    const webclient = options.webclient ?? join(import.meta.dir, '../server/webclient');
    const pools = new Map<string, Host>();
    const shared = webclient === join(import.meta.dir, '../server/webclient') &&
        (process.env.RS_FLEET_SHARED_TASKS === '1' || (!!options.runtimeRevision && process.env.RS_FLEET_SHARED_TASKS !== '0'));
    const sessions = new Set<string>();
    const hostKey = (kind: RuntimeKind, group: RuntimeGroup) => `${kind}\0${group.id}\0${kind === 'lite' ? (group.backend ?? 'bun') : ''}`;
    const botKey = (kind: RuntimeKind, bot: string) => `${kind}\0${bot.toLowerCase()}`;

    function spawn(kind: RuntimeKind, receive: (message: unknown) => void, backend: LiteBackend): PoolChild {
        if (options.spawn) return options.spawn(kind, receive, backend);
        const lite = kind === 'lite';
        return Bun.spawn([process.execPath, '--no-env-file',
            lite ? join(webclient, 'src/lite/pool.ts') : join(import.meta.dir, 'runtime-task-host.ts')], {
            cwd: lite ? webclient : import.meta.dir,
            stdin: 'ignore', stdout: 'inherit', stderr: 'inherit',
            ipc: receive,
            env: {
                ...process.env,
                ...(lite && { GATEWAY_DIRECT: 'false', RS_LITE_BACKEND: backend }),
                ...(lite && shared && backend === 'rust' && {
                    RS_FLEET_SHARED_TASKS: '1', RS_ACTIVITY_AUDIT: '1', RS_FLEET_RUNTIME_REVISION: options.runtimeRevision ?? '',
                }),
                ...(lite && backend === 'rust' && options.nativeCacheDir && {
                    RS_LITE_RUST_CACHE_DIR: process.env.RS_LITE_RUST_CACHE_DIR || options.nativeCacheDir,
                }),
                ...(lite && backend === 'rust' && options.configDir && { RS_CONTROL_CONFIG_DIR: options.configDir }),
                ...(lite && options.dependencies && { NODE_PATH: options.dependencies }),
            },
        });
    }

    // Keep the most recent import root warm and older ones only while in use.
    // A single adapter may host several independently pinned Git snapshots.
    function collectSnapshots(host: Host) {
        if (!host.snapshots) return;
        for (const [revision, release] of host.snapshots) {
            if (!host.retiring && (host.newestSnapshot === revision ||
                [...host.sessions.values()].some(s => s.placement?.task === revision))) continue;
            host.snapshots.delete(revision);
            void release().catch(error => console.error('[fleet-runtime] Could not release the task snapshot.', error));
        }
    }

    function finish(host: Host, sessionId: string, code: number, error?: string, exitDetail?: string) {
        const session = host.sessions.get(sessionId);
        if (!session) return;
        host.sessions.delete(sessionId);
        collectSnapshots(host);
        sessions.delete(botKey(session.runtime, session.bot));
        session.exitCode = code;
        session.exitDetail = exitDetail;
        try {
            if (error) session.stderr?.write(error + '\n');
            session.stdout?.close();
            session.stderr?.close();
        } finally {
            session.resolveExit(code);
        }
        if (!host.sessions.size && !host.retiring) {
            host.idle = setTimeout(() => {
                host.retiring = true;
                if (host.child.exitCode === null) host.child.kill('SIGTERM');
            }, IDLE_TIMEOUT);
            host.idle.unref();
        }
    }

    function sendStart(host: Host, sessionId: string, session: Session) {
        try {
            host.child.send({ type: `${session.runtime}-start`, sessionId, ...session.start });
            session.launched = true;
        } catch {
            finish(host, sessionId, 1, 'Could not start a session in the runtime group.');
        }
    }

    function receive(host: Host, payload: unknown) {
        if (!payload || typeof payload !== 'object') return;
        const { type, sessionId, exitCode, error, chunk, message, sessionEnd } = payload as Record<string, unknown>;
        if (type === 'sdk-host-profile' && host.kind === 'sdk') {
            const h = (payload as { profile?: MonitorProcess['sdkHost'] }).profile;
            if (h && h.intervalMs > 0 && Number.isFinite(h.measuredAt) && Number.isFinite(h.cpuMs) &&
                Number.isSafeInteger(h.workers) && Object.values(h).every(n => n == null || (Number.isFinite(n) && n >= 0))) {
                const { measuredAt, intervalMs, workers, cpuMs, mainMs, memoryAt, anonymousBytes, pssBytes,
                    privateDirtyBytes, allocatedBytes, committedBytes } = h;
                host.sdkHost = { measuredAt, intervalMs, workers, cpuMs, mainMs, memoryAt, anonymousBytes,
                    pssBytes, privateDirtyBytes, allocatedBytes, committedBytes };
            }
            return;
        }
        if (type === 'lite-adapter' && host.kind === 'lite' && host.backend === 'rust') {
            const profile = (payload as { profile?: MonitorProcess['adapter'] }).profile;
            if (profile && Number.isFinite(profile.measuredAt) && profile.intervalMs > 0 &&
                Object.values(profile).every(Number.isFinite)) host.adapter = profile;
            return;
        }
        if (type === 'lite-worker' && host.kind === 'lite' && host.backend === 'rust') {
            const { worker } = payload as { worker?: { pid?: unknown; startedAt?: unknown } | null };
            if (worker === null) host.nativeWorker = undefined;
            else if (typeof worker?.pid === 'number' && Number.isSafeInteger(worker.pid) && worker.pid > 0 &&
                typeof worker.startedAt === 'string' && Number.isFinite(Date.parse(worker.startedAt))) {
                host.nativeWorker = { pid: worker.pid, startedAt: worker.startedAt };
            }
            return;
        }
        if (type === `${host.kind}-ready`) {
            if (host.retiring || host.ready) return;
            clearTimeout(host.startup);
            host.ready = true;
            for (const [id, session] of host.sessions) sendStart(host, id, session);
            return;
        }
        if (typeof sessionId !== 'string') return;
        const target = host.sessions.get(sessionId);
        if (!target || !target.launched) return;
        switch (type) {
            case `${target.runtime}-message`:
                if (message && typeof message === 'object') {
                    const { type, mode, heapBytes, profile, patches, resyncs, localFrames } = message as Record<string, unknown>;
                    if (target.runtime === 'lite' && host.backend === 'rust' && (type === 'fleet-state' || type === 'fleet-delta')) {
                        const frame = (target.decode ??= fleetDecoder())(message as FleetStateFrame | FleetDelta);
                        if (frame) target.receive(frame);
                        break;
                    }
                    if (type === target.runtime + '-stream') {
                        if (typeof localFrames === 'number' && Number.isSafeInteger(localFrames) && localFrames >= 0) target.localFrames = localFrames;
                        if (mode === 'patch' || mode === 'full' || mode === 'pending') target.delivery = mode;
                        if (typeof patches === 'number' && Number.isSafeInteger(patches) && patches >= 0) target.patches = patches;
                        if (typeof resyncs === 'number' && Number.isSafeInteger(resyncs) && resyncs >= 0) target.resyncs = resyncs;
                        break;
                    }
                    if (target.runtime === 'lite' && type === 'lite-profile') {
                        target.profile = readProfile(message);
                        break;
                    }
                    if (target.runtime === 'sdk' && type === 'worker-heap') {
                        target.profile = readProfile(profile);
                        if (typeof heapBytes === 'number' && Number.isSafeInteger(heapBytes) && heapBytes >= 0) target.heapBytes = heapBytes;
                        break;
                    }
                }
                target.receive(message);
                break;
            case `${target.runtime}-stdout`:
                if (typeof chunk === 'string') target.stdout?.write(chunk);
                break;
            case `${target.runtime}-stderr`:
                if (typeof chunk === 'string') target.stderr?.write(chunk);
                break;
            case `${target.runtime}-ended`:
                finish(host, sessionId, typeof exitCode === 'number' && Number.isSafeInteger(exitCode) ? exitCode : 1,
                    typeof error === 'string' ? error : undefined,
                    target.runtime === 'lite' && typeof sessionEnd === 'string' ? sessionEnd.slice(0, 256) : undefined);
                break;
        }
    }

    function hostFor(kind: RuntimeKind, group: RuntimeGroup) {
        const key = hostKey(kind, group);
        const existing = pools.get(key);
        if (existing && !existing.retiring && existing.child.exitCode === null) {
            existing.group = group;
            clearTimeout(existing.idle);
            return existing;
        }
        const backend = group.backend ?? 'bun';
        const child = spawn(kind, message => receive(host, message), backend);
        const host: Host = { kind, backend, group, child, startedAt: new Date().toISOString(), sessions: new Map(), ready: false, retiring: false };
        pools.set(key, host);
        host.startup = setTimeout(() => {
            host.retiring = true;
            if (child.exitCode === null) child.kill('SIGKILL');
        }, STARTUP_TIMEOUT);
        host.startup.unref();
        void child.exited.then(exitCode => {
            clearTimeout(host.startup);
            clearTimeout(host.idle);
            host.retiring = true;
            if (pools.get(key) === host) pools.delete(key);
            collectSnapshots(host);
            for (const id of host.sessions.keys()) finish(host, id, exitCode || 1, 'The runtime group process exited.',
                `Shared ${kind === 'lite' ? 'Lite adapter' : 'SDK host'} exited (code ${exitCode})`);
        }).catch(error => console.error('[fleet-runtime] Could not observe group process exit.', error));
        return host;
    }

    function launch(kind: RuntimeKind, group: RuntimeGroup, bot: string, start: Record<string, unknown>,
        onMessage: (message: unknown) => void, channels?: { stdout: Session['stdout']; stderr: Session['stderr'] }, pinned?: TaskRelease, check?: AdapterCheck, browser?: boolean) {
        const key = botKey(kind, bot);
        if (sessions.has(key)) throw new Error(`${bot} already has an active ${kind === 'lite' ? 'Lite' : 'SDK'} runtime session.`);
        const lite = pools.get(hostKey('lite', group));
        const env = start.env as SdkStart['env'];
        function fallback() {
            if (browser) return 'Browser session';
            if (!shared) return 'Adapter sharing disabled';
            if (group.mode !== 'client-and-task') return 'Client-only group';
            if (group.backend !== 'rust') return 'Requires Rust Lite';
            if (!lite || lite.retiring || lite.child.exitCode !== null) return 'Adapter unavailable';
            if (![...lite.sessions.values()].some(s => s.runtime === 'lite' && s.launched && s.start.gatewayDir && s.bot === bot))
                return 'No embedded Lite client';
            if (typeof start.script !== 'string' || !taskControlDirectory(start.script, pinned?.revision, options.configDir) ||
                (pinned?.revision && (pinned.path !== start.script || !pinned.retain))) return 'Unverified task snapshot';
            if (env.RS_ACTIVITY_AUDIT !== '1') return 'Activity audit unavailable';
            if (!/^ws:\/\/127\.0\.0\.1:\d+\/gateway$/.test(env.GATEWAY_URL ?? '')) return 'External gateway';
            if (!env.RS_PATHFINDING_SOCKET || !env.RS_TOOLKIT_PLANNER_SOCKET) return 'Shared routes unavailable';
            if (!sharedEntry(start.script, env, pinned?.revision, options.configDir, start.binding as TaskBinding | undefined)) {
                if (start.binding) throw new Error('Fleet Desk activity does not match its assigned shared task');
                return 'Activity not supported';
            }
        }
        const unavailable = kind === 'sdk' ? fallback() : undefined;
        const mismatch = kind === 'sdk' && !unavailable && pinned?.revision &&
            !acceptsAdapterRelease(check, options.runtimeRevision, pinned.revision);
        const reason = mismatch ? releaseIssue(check) : unavailable;
        const placement: AdapterPlacement | undefined = kind === 'sdk' ? {
            mode: reason ? 'sdk' : 'adapter', reason, task: pinned?.revision, runtime: options.runtimeRevision,
            ...(mismatch && { restartRequired: true as const }),
        } : undefined;
        const host = hostFor(placement?.mode === 'adapter' ? 'lite' : kind, group);
        if (placement?.mode === 'adapter' && pinned?.revision && pinned.retain) {
            host.snapshots ??= new Map();
            if (!host.snapshots.has(pinned.revision)) host.snapshots.set(pinned.revision, pinned.retain());
            host.newestSnapshot = pinned.revision;
            collectSnapshots(host);
            if (pinned.revision !== options.runtimeRevision) start.adapterCheck = check;
        }
        const id = randomUUID();
        const exit = Promise.withResolvers<number>();
        const session: Session = { runtime: kind, bot, placement, start, receive: onMessage, resolveExit: exit.resolve, launched: false, exitCode: null, ...channels };
        sessions.add(key);
        host.sessions.set(id, session);
        if (host.ready) sendStart(host, id, session);
        return {
            pid: host.child.pid,
            placement,
            groupId: group.id,
            backend: kind === 'lite' ? group.backend ?? 'bun' : undefined,
            get exitCode() { return session.exitCode; },
            get exitDetail() { return session.exitDetail; },
            exited: exit.promise,
            send(message: unknown) {
                if (session.exitCode !== null || !session.launched) throw new Error('The runtime session is unavailable.');
                host.child.send({ type: kind === 'lite' ? 'lite-send' : 'sdk-message', sessionId: id, message });
            },
            kill(signal: ProcessSignal) {
                if (session.exitCode !== null) return;
                if (!session.launched) {
                    finish(host, id, 0);
                    return;
                }
                if (host.child.exitCode !== null) return;
                try { host.child.send({ type: `${kind}-stop`, sessionId: id, force: signal === 'SIGKILL' }); }
                catch { /* Keep ownership until the child reports an exit. */ }
            },
        } satisfies RuntimeProcess;
    }

    function startLite(group: RuntimeGroup, { bot, envFile, cacheDir, receive, gatewayDir }: LiteStart): RuntimeProcess {
        return launch('lite', group, bot, { bot, envFile, cacheDir, gatewayDirect: false,
            ...(group.backend === 'rust' && { fleetDelta: true }),
            ...(gatewayDir && group.backend === 'rust' && { gatewayDir }) }, receive);
    }

    function startSdk(group: RuntimeGroup, { bot, script, cwd, env, receive, pinned, adapterCheck, browser, binding }: SdkStart): RuntimeTaskProcess {
        const stdout = outputStream();
        const stderr = outputStream();
        return Object.assign(launch('sdk', group, bot, { bot, script, cwd, env, ...(binding && { binding }) }, receive, { stdout, stderr }, pinned, adapterCheck, browser),
            { stdout: stdout.stream, stderr: stderr.stream });
    }

    function monitoredProcesses(): MonitorProcess[] {
        return [...pools.values()].flatMap(host => host.child.exitCode === null ? [{
            kind: host.kind === 'lite' ? 'client' : 'task',
            bot: null,
            groupName: host.group.name,
            ...(host.kind === 'lite' && host.backend === 'rust' && { nativeWorkerHost: true, nativeWorker: host.nativeWorker }),
            ...(host.sdkHost && { sdkHost: host.sdkHost }),
            ...(host.adapter && { adapter: host.adapter }),
            bots: [...new Set([...host.sessions.values()].map(session => session.bot))],
            ...([...host.sessions.values()].some(s => s.delivery || s.profile || s.placement || s.heapBytes != null) && {
                workers: [...host.sessions.values()].map(({ runtime, bot, delivery, heapBytes, patches, resyncs, localFrames, profile, placement }) =>
                    ({ ...(placement && { placement }), ...(localFrames != null && { localFrames }), ...(runtime !== host.kind && { kind: 'task' as const }), bot, delivery, heapBytes, patches, resyncs, ...(profile && { profile }) })),
            }),
            pid: host.child.pid,
            startedAt: host.startedAt,
        } satisfies MonitorProcess] : []);
    }

    function refreshGroup(group: RuntimeGroup) {
        for (const host of pools.values()) {
            if (host.group.id === group.id) host.group = group;
        }
    }

    return { startLite, startSdk, monitoredProcesses, refreshGroup };
}

export type DashboardRuntimePools = ReturnType<typeof createDashboardRuntimePools>;
