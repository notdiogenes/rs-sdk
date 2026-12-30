import { expect, spyOn, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { auditPrefix } from '../sdk/audit-trace';
import { dashboardAudit } from './dashboard-audit';
import { readDashboardAudit } from './dashboard-audit-report';
import { dashboardDemo } from './dashboard-demo';
import type { MonitorSample } from './dashboard-monitor';
import type { RuntimeGroup } from './dashboard-runtime-groups';
import type { ActivityId } from './dashboard-task-catalog';
import * as workerPolicy from './dashboard-worker-policy';
import { createDashboardRuntimePools } from './dashboard-runtime-pools';

type Packet = { type: string; sessionId?: string; bot?: string; message?: unknown; force?: boolean };
const alpha = { id: 'alpha', name: 'Alpha', mode: 'client-and-task' } satisfies RuntimeGroup;
const beta = { id: 'beta', name: 'Beta', mode: 'client-and-task' } satisfies RuntimeGroup;

function fakePools(autoReady = true, options: { runtimeRevision?: string; configDir?: string } = {}) {
    const traffic: Packet[] = [];
    const hosts: Array<{
        pid: number;
        kind: 'lite' | 'sdk';
        packets: Packet[];
        signals: unknown[];
        hang: boolean;
        receive(message: unknown): void;
        exit(code: number): void;
    }> = [];
    const pools = createDashboardRuntimePools({
        ...options,
        spawn(kind, receive) {
            const result = Promise.withResolvers<number>();
            let exitCode: number | null = null;
            const host = {
                pid: hosts.length + 1000, kind, packets: [] as Packet[], signals: [] as unknown[], receive, hang: false,
                exit(code: number) { exitCode = code; result.resolve(code); },
            };
            hosts.push(host);
            if (autoReady) queueMicrotask(() => receive({ type: `${kind}-ready` }));
            return {
                pid: host.pid,
                get exitCode() { return exitCode; },
                exited: result.promise,
                send(raw: unknown) {
                    const packet = raw as Packet;
                    traffic.push(packet);
                    host.packets.push(packet);
                    if (packet.type === `${kind}-stop` && !host.hang) queueMicrotask(() =>
                        receive({ type: `${kind}-ended`, sessionId: packet.sessionId, exitCode: kind === 'sdk' ? 143 : 0 }));
                },
                kill(signal) { host.signals.push(signal); host.exit(1); },
            };
        },
    });
    return { pools, hosts, traffic };
}

async function until<T>(value: () => T | undefined) {
    for (let attempt = 0; attempt < 150; attempt++) {
        const result = value();
        if (result !== undefined) return result;
        await Bun.sleep(20);
    }
    throw new Error('Expected runtime group transition did not occur.');
}

test('queues Lite starts until readiness, drops cancelled starts, and closes only the selected session', async () => {
    const { pools, hosts } = fakePools(false);
    const messages: unknown[] = [];
    const config = { envFile: 'bot.env', cacheDir: 'cache', receive: (message: unknown) => { messages.push(message); } };
    const cancelled = pools.startLite(alpha, { ...config, bot: 'Cancelled' });
    cancelled.kill('SIGINT');
    expect(await cancelled.exited).toBe(0);
    const first = pools.startLite(alpha, { ...config, bot: 'First' });
    const second = pools.startLite(alpha, { ...config, bot: 'Second', receive: () => {} });
    const host = hosts[0]!;
    expect(host.packets).toEqual([]);
    expect(first.pid).toBe(second.pid);
    host.receive({ type: 'lite-ready' });
    expect(host.packets.map(packet => packet.bot)).toEqual(['First', 'Second']);
    const firstId = host.packets[0]!.sessionId!;
    const secondId = host.packets[1]!.sessionId!;
    expect(firstId).not.toBe(secondId);
    host.receive({ type: 'lite-message', sessionId: firstId, message: 'first-only' });
    host.receive({ type: 'lite-message', sessionId: secondId, message: 'second-only' });
    expect(messages).toEqual(['first-only']);
    first.send({ type: 'inventory-command' });
    expect(host.packets.at(-1)).toMatchObject({ type: 'lite-send', sessionId: firstId });
    expect(pools.monitoredProcesses()).toMatchObject([{ pid: first.pid, groupName: 'Alpha', bots: ['First', 'Second'] }]);
    first.kill('SIGINT');
    expect(await first.exited).toBe(0);
    expect(host.signals).toEqual([]);
    expect(second.exitCode).toBeNull();
    expect(pools.monitoredProcesses()[0]?.bots).toEqual(['Second']);
    host.exit(9);
    expect(await second.exited).toBe(9);
    expect(second.exitDetail).toBe('Shared Lite adapter exited (code 9)');
    expect(pools.monitoredProcesses()).toEqual([]);
});

test('reports state loss and a pooled session exit with the last local frame', async () => {
    const f = fixture('void 0;');
    try {
        expect((await f.clientStart()).status).toBe(202);
        f.online();
        const backend = f.worker.planBackend('Scout');
        const host = await until(() => f.hosts.find(host => host.kind === 'lite'));
        const sessionId = (await until(() => host.packets.find(p => p.type === 'lite-start'))).sessionId;
        host.receive({ type: 'lite-message', sessionId,
            message: { type: 'fleet-state', at: Date.now(), state: sample(42) } });
        await backend.start('pickpocket-men');
        const runId = backend.activeUpdate()!.runId;
        f.setStateAge(42_000);
        expect(await backend.observe()).toBeNull();
        backend.recordStateLoss(25_001);
        const lost = f.worker.recentEvents().find(event => event.message.startsWith('Plan lost live state'));
        expect(lost?.message).toContain('gateway: stale (42000 ms old) · gateway tick 1');
        expect(lost?.message).toContain('local tick 42');
        host.receive({ type: 'lite-ended', sessionId, exitCode: 1,
            sessionEnd: 'disconnected: game peer closed account session' });
        await until(() => f.worker.status('Scout').client ? undefined : true);
        const messages = f.worker.recentEvents().map(event => event.message);
        expect(messages).toContain('Task stop requested · SIGTERM · client exit');
        expect(messages.find(message => message.startsWith('client exited')))
            .toContain('code 1 · disconnected: game peer closed account session · local tick 42');
        expect(host.signals).toEqual([]);
        const db = new Database(join(f.directory, 'activity-audit.sqlite'), { readonly: true });
        try {
            const report = readDashboardAudit(db, Date.now(), new URLSearchParams({ run: runId, kind: 'worker' }));
            if (!report || !('events' in report)) throw new Error('Expected audit run');
            expect(report.events?.find(event => event.name === 'plan-state-lost')?.data)
                .toMatchObject({ gateway: 'stale', gatewayAgeMs: 42_000, feedTick: 42 });
            expect(report.events?.find(event => event.name === 'task-stop-requested')?.data)
                .toMatchObject({ source: 'client exit', signal: 'SIGTERM' });
        } finally { db.close(); }
    } finally { await f.close(); }
});

test('preserves SDK virtual exit codes, pipelines, and bidirectional checkpoint IPC', async () => {
    const { pools, hosts } = fakePools(false);
    const messages: unknown[] = [];
    const run = pools.startSdk(alpha, { bot: 'First', script: '/task.ts', cwd: '/', env: { RS_ACTIVITY: 'fixture' },
        receive: message => messages.push(message) });
    const host = hosts[0]!;
    host.receive({ type: 'sdk-ready' });
    const id = host.packets[0]!.sessionId;
    run.send({ type: 'checkpoint' });
    expect(host.packets.at(-1)).toMatchObject({ type: 'sdk-message', sessionId: id });
    host.receive({ type: 'sdk-message', sessionId: id, message: { type: 'ready' } });
    host.receive({ type: 'sdk-stdout', sessionId: id, chunk: 'task evidence\n' });
    host.receive({ type: 'sdk-stderr', sessionId: id, chunk: 'task diagnostic\n' });
    host.receive({ type: 'sdk-ended', sessionId: id, exitCode: 13 });
    expect(messages).toEqual([{ type: 'ready' }]);
    expect(await run.exited).toBe(13);
    expect(run.exitCode).toBe(13);
    expect(await new Response(run.stdout).text()).toBe('task evidence\n');
    expect(await new Response(run.stderr).text()).toBe('task diagnostic\n');
    host.exit(0);
});

function sample(tick: number) {
    return {
        tick, inGame: true, player: { worldX: 3222, worldZ: 3218, level: 0, hp: 10, maxHp: 10, isDead: false, combatLevel: 5, combat: { inCombat: false, lastDamageTick: -1 } },
        modalOpen: false, dialog: { isOpen: false }, interface: { isOpen: false }, bank: { isOpen: false }, shop: { isOpen: false },
        skills: [], nearbyNpcs: [], inventory: [], gameMessages: [], opFeedback: {},
    };
}

function fixture(dedicatedScript?: string, monitorSample?: () => MonitorSample) {
    const directory = mkdtempSync(join(process.cwd(), '.runtime-test-'));
    writeFileSync(join(directory, 'bot.env'), 'BOT_USERNAME=Scout\nPASSWORD=fixture\nSERVER=rs-sdk.maxbittker.com\n');
    const token = 'a'.repeat(64);
    let assignment: RuntimeGroup | null = alpha;
    let gameOnline = false;
    let stateAge = 0;
    const runtime = fakePools();
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    let blocked = false;
    const readState = Object.assign(async () => {
        if (blocked) { entered.resolve(); await release.promise; }
        return gameOnline ? Response.json({ state: sample(1), stateAge, botStatus: 'active' }) : new Response(null, { status: 404 });
    }, { preconnect: fetch.preconnect });
    const mock = spyOn(globalThis, 'fetch').mockImplementation(readState);
    const audit = dedicatedScript ? dashboardAudit(directory) : undefined;
    const pinned: Array<string | undefined> = [];
    const revisions = dedicatedScript && {
        load: async () => ({ revision: pinned.length ? 'next' : 'original', value: workerPolicy }),
        current: () => workerPolicy,
        async pinTask(revision: string | undefined) {
            pinned.push(revision);
            return { path: join(directory, 'task.ts'), revision, sha: 'fixture', async release() {} };
        },
    };
    if (dedicatedScript) writeFileSync(join(directory, 'task.ts'), dedicatedScript);
    const worker = dashboardDemo(directory, directory, directory, token, () => {}, { name: 'Scout', directory },
        audit, undefined, undefined, revisions || undefined, { pools: runtime.pools, assignment: () => assignment, monitorSample });
    const request = (body: object = {}) => new Request('http://localhost/test', { method: 'POST',
        headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    return {
        ...runtime, worker, pinned, directory,
        assign: (group: RuntimeGroup | null) => { assignment = group; },
        online: () => { gameOnline = true; },
        setStateAge: (ms: number) => { stateAge = ms; },
        unattendedStart: () => worker.handleActivity(request({ bot: 'Scout', action: 'start', task: 'pickpocket-men' }), token),
        blockState: () => { blocked = true; return { entered: entered.promise, release: release.resolve }; },
        clientStart: () => worker.handle(request(), 'client/start'),
        taskStart: () => worker.handle(request({ task: 'pickpocket-men' }), 'task/start'),
        request,
        async close() {
            release.resolve();
            for (const host of runtime.hosts) host.exit(0);
            await worker.takeOffline().catch(() => {});
            mock.mockRestore();
            audit?.close();
            rmSync(directory, { recursive: true, force: true });
        },
    };
}

test('correlates a pooled planner start with monitor markers and retained audit evidence', async () => {
    const hostSample = { at: Date.now(), processes: [], host: {
        availableBytes: 320 * 1048576, memoryFullAvg10: 5.2, ioFullAvg10: 2.4, plannerWorkers: 0,
    } };
    const f = fixture('void 0;', () => hostSample);
    try {
        expect((await f.clientStart()).status).toBe(202);
        f.online();
        const backend = f.worker.planBackend('Scout');
        await backend.start('pickpocket-men');
        const runId = backend.activeUpdate()!.runId;
        const host = await until(() => f.hosts.find(host => host.kind === 'sdk'));
        const sessionId = (await until(() => host.packets.find(p => p.type === 'sdk-start'))).sessionId;
        const record = (name: string, details: Record<string, unknown>) => host.receive({
            type: 'sdk-stdout', sessionId,
            chunk: auditPrefix + JSON.stringify({ kind: 'task-event', name, ...details }) + '\n',
        });
        const observedAt = Date.now();
        const route = { from: { x: 2615, z: 3332, level: 0 }, to: { x: 3203, z: 3397, level: 0 } };
        record('toolkit-planner-cold-started', { plannerId: 1, observedAt, route, poolRssBeforeBytes: 600 * 1048576 });
        await until(() => f.worker.livePlannerWorkers() === 1 ? true : undefined);
        expect(f.worker.monitorTimeline(observedAt)).toContainEqual({
            at: observedAt, bot: 'Scout', kind: 'planner-start', label: 'Cold route planner start',
        });
        record('toolkit-planner-cold-finished', {
            plannerId: 1, observedAt, route, outcome: 'replied', elapsedMs: 120,
            poolRssBeforeBytes: 600 * 1048576, poolRssAfterBytes: 920 * 1048576,
        });
        record('toolkit-planner-stopped', { plannerId: 1, observedAt });
        await until(() => f.worker.livePlannerWorkers() === 0 ? true : undefined);
        const db = new Database(join(f.directory, 'activity-audit.sqlite'), { readonly: true });
        try {
            const report = readDashboardAudit(db, Date.now(), new URLSearchParams({ run: runId, kind: 'key' }));
            if (!report || !('events' in report) || !report.events) throw new Error('Expected audit run');
            const plannerEvents = report.events.filter(event => event.name.startsWith('toolkit-planner-'));
            expect(plannerEvents.map(event => event.name).sort()).toEqual([
                'toolkit-planner-cold-finished', 'toolkit-planner-cold-started',
            ]);
            expect(plannerEvents.find(event => event.name.endsWith('finished'))?.data).toMatchObject({
                runId, pid: host.pid, revision: 'original', elapsedMs: 120, route,
                poolRssAfterBytes: 920 * 1048576, hostSample: { at: hostSample.at, ...hostSample.host },
            });
        } finally { db.close(); }
        record('toolkit-planner-cold-started', { plannerId: 3, observedAt, route });
        await until(() => f.worker.livePlannerWorkers() === 1 ? true : undefined);
        host.receive({ type: 'sdk-ended', sessionId, exitCode: 0 });
        await until(() => f.worker.livePlannerWorkers() === 0 ? true : undefined);
    } finally { await f.close(); }
});

test('retains audit phases, handoffs and failures for a task added after worker startup', async () => {
    const f = fixture('void 0;');
    // A hot-loaded catalog can contain an ID that the startup catalog has never seen.
    const addedQuest = 'newly-released-quest' as ActivityId;
    const release = {
        revision: 'added-quest',
        value: {
            ...workerPolicy,
            activity: (id: ActivityId) => workerPolicy.activity(id === addedQuest ? 'merlins-crystal' : id),
            activityIds: [...workerPolicy.activityIds, addedQuest],
            isActivity: (id: unknown): id is ActivityId => id === addedQuest || workerPolicy.isActivity(id),
        },
    };
    const altar = 'merlins-crystal-read-altar';
    const checkpoint = {
        kind: 'check', name: 'merlins-crystal-handoff', step: 'read-altar', journalStage: 4,
        evidence: { state: { tick: 40, player: { x: 3239, z: 3607, plane: 0 }, inventory: [{ id: 35, count: 1 }] } },
    };
    const failure = { kind: 'failure', name: 'merlins-crystal-controller', message: 'Quest test failure.' };
    try {
        expect((await f.clientStart()).status).toBe(202);
        f.online();
        const backend = f.worker.planBackend('Scout');
        const runId = await backend.start(addedQuest, undefined, undefined, undefined, release);
        const host = await until(() => f.hosts.find(host => host.kind === 'sdk'));
        const sessionId = (await until(() => host.packets.find(p => p.type === 'sdk-start'))).sessionId;
        const events = [{ kind: 'phase', name: altar }, checkpoint, failure];
        host.receive({ type: 'sdk-stdout', sessionId,
            chunk: events.map(event => auditPrefix + JSON.stringify(event) + '\n').join('') });
        host.receive({ type: 'sdk-ended', sessionId, exitCode: 1 });
        await until(() => backend.status().lastTask?.finishedAt);
        const db = new Database(join(f.directory, 'activity-audit.sqlite'), { readonly: true });
        try {
            const report = readDashboardAudit(db, Date.now(), new URLSearchParams({ run: runId }));
            if (!report || !('events' in report) || !report.events) throw new Error('Expected audit run');
            expect(report.run).toMatchObject({ task: addedQuest, revision: release.revision,
                failure_phase: altar, failure_message: failure.message });
            expect(report.events.map(event => event.data)).toEqual([
                expect.objectContaining({ name: 'task-started' }), ...events,
                expect.objectContaining({ name: 'task-exited' }),
            ]);
        } finally { db.close(); }
    } finally { await f.close(); }
});

test('moves at the next task launch, pins placement while waiting, and drains task before Lite on offline', async () => {
    const test = fixture();
    try {
        expect((await test.clientStart()).status).toBe(202);
        expect(test.worker.activeGroupId()).toBe(alpha.id);
        test.online();
        test.assign(beta);
        const launch = test.taskStart();
        const moved = await until(() => test.hosts[1]?.packets.find(packet => packet.type === 'lite-start'));
        expect(test.hosts[0]!.packets.map(packet => packet.type)).toEqual(['lite-start', 'lite-stop']);
        const second = test.hosts[1]!;
        const frame = (tick: number) => second.receive({ type: 'lite-message', sessionId: moved.sessionId,
            message: { type: 'fleet-state', at: Date.now(), state: sample(tick) } });
        frame(1);
        await Bun.sleep(300);
        expect(test.hosts).toHaveLength(2);
        test.assign(alpha);
        frame(2);
        expect((await launch).status).toBe(202);
        expect(test.worker.activeGroupId()).toBe(beta.id);
        expect(test.pools.monitoredProcesses().find(process => process.kind === 'task')?.groupName).toBe('Beta');
        await test.worker.takeOffline();
        expect(test.traffic.slice(-2).map(packet => packet.type)).toEqual(['sdk-stop', 'lite-stop']);
        expect(test.worker.activeGroupId()).toBeNull();
        expect(test.hosts.every(host => host.signals.length === 0)).toBe(true);
    } finally { await test.close(); }
});

test('taking a bot offline cancels a pending group migration before its SDK launch', async () => {
    const test = fixture();
    try {
        expect((await test.clientStart()).status).toBe(202);
        test.online();
        test.assign(beta);
        const launch = test.taskStart();
        await until(() => test.hosts[1]?.packets.find(packet => packet.type === 'lite-start'));
        await test.worker.takeOffline();
        expect((await launch).status).toBe(503);
        expect(test.worker.activeGroupId()).toBeNull();
        expect(test.hosts.every(host => host.kind === 'lite' && host.signals.length === 0)).toBe(true);
    } finally { await test.close(); }
});

test('taking a bot offline cancels Fleet Desk startup before a client handle exists', async () => {
    const test = fixture();
    try {
        const pending = test.blockState();
        expect((await test.unattendedStart()).status).toBe(202);
        await pending.entered;
        const stopping = test.worker.takeOffline();
        pending.release();
        await stopping;
        expect(test.hosts).toHaveLength(0);
        expect(test.worker.activeGroupId()).toBeNull();
    } finally { await test.close(); }
});

test('a silent pool stop times out without killing the shared host or releasing session ownership', async () => {
    const test = fixture();
    try {
        expect((await test.clientStart()).status).toBe(202);
        const host = test.hosts[0]!;
        host.hang = true;
        await expect(test.worker.takeOffline()).rejects.toThrow('did not confirm this bot stopped');
        expect(host.packets.slice(-2)).toMatchObject([
            { type: 'lite-stop', force: false }, { type: 'lite-stop', force: true },
        ]);
        expect(host.signals).toEqual([]);
        expect(test.worker.activeGroupId()).toBe(alpha.id);
        expect(() => test.pools.startLite(alpha, { bot: 'Scout', envFile: '', cacheDir: '', receive() {} })).toThrow('already');
    } finally { await test.close(); }
}, 12_000);

async function runStandalone(f: ReturnType<typeof fixture>) {
    expect((await f.clientStart()).status).toBe(202);
    f.online();
    expect((await f.taskStart()).status).toBe(202);
    const host = f.hosts.find(host => host.kind === 'sdk')!;
    const sessionId = (await until(() => host.packets.find(packet => packet.type === 'sdk-start'))).sessionId;
    return { host, sessionId, runId: f.worker.standaloneActivity()!.running.runId };
}

async function publishReplacementClient(f: ReturnType<typeof fixture>) {
    const host = await until(() => f.hosts.filter(host => host.kind === 'lite')[1]);
    const start = await until(() => host.packets.find(packet => packet.type === 'lite-start'));
    const frame = (tick: number) => host.receive({ type: 'lite-message', sessionId: start.sessionId,
        message: { type: 'fleet-state', at: Date.now(), state: sample(tick) } });
    frame(1);
    await Bun.sleep(300);
    frame(2);
}

test('standalone safe moves wait for both a fresh safe state and an accepted checkpoint', async () => {
    const f = fixture();
    try {
        const { host, sessionId, runId } = await runStandalone(f);
        f.assign(beta);
        expect(f.worker.requestStandaloneRelaunch(runId, 'safe', () => true)).toBe('next-launch');
        const send = (message: object) => host.receive({ type: 'sdk-message', sessionId, message });
        send({ type: 'fleet-update-supported' });
        f.setStateAge(5000);
        expect(f.worker.requestStandaloneRelaunch(runId, 'safe', () => true)).toBe('queued');
        const request = host.packets.at(-1)!.message as { type: string; id: string };
        expect(request.type).toBe('fleet-update-request');
        const packetCount = host.packets.length;
        expect(f.worker.requestStandaloneRelaunch(runId, 'safe', () => true)).toBe('queued');
        send({ type: 'fleet-update-ready', id: request.id });
        expect(f.worker.requestStandaloneRelaunch(runId, 'safe', () => true)).toBe('queued');
        expect(host.packets).toHaveLength(packetCount);
        await Bun.sleep(600);
        expect(host.packets.at(-1)!.message).toEqual(request);
        f.setStateAge(0);
        await until(() => host.packets.find(packet =>
            (packet.message as { type?: string })?.type === 'fleet-update-commit'));
        expect(f.worker.requestStandaloneRelaunch(runId, 'immediate', () => true)).toBe('relaunching');
        send({ type: 'fleet-update-accepted', id: request.id });
        expect(f.worker.requestStandaloneRelaunch(runId, 'safe', () => true)).toBe('relaunching');
        expect(host.packets).toHaveLength(packetCount + 1);
        host.receive({ type: 'sdk-ended', sessionId, exitCode: 0 });
        await publishReplacementClient(f);
        await until(() => f.worker.runtimeTaskGroupId() === beta.id ? true : undefined);
        expect(f.worker.standaloneActivity()?.step.task).toBe('pickpocket-men');
        expect(f.traffic.filter(packet => packet.type === 'sdk-start')).toHaveLength(2);
    } finally { await f.close(); }
});

test('immediate standalone move starts a new run even when the old script does not offer checkpoints', async () => {
    const f = fixture();
    try {
        const { runId } = await runStandalone(f);
        f.assign(beta);
        f.setStateAge(5000);
        expect(f.worker.requestStandaloneRelaunch(runId, 'immediate', () => true)).toBe('relaunching');
        await publishReplacementClient(f);
        await until(() => f.worker.runtimeTaskGroupId() === beta.id ? true : undefined);
        expect(f.worker.standaloneActivity()?.running.runId).not.toBe(runId);
    } finally { await f.close(); }
});

test('a stop during standalone placement wins and a naturally completed run is never replayed', async () => {
    const f = fixture();
    try {
        const { host, sessionId, runId } = await runStandalone(f);
        host.receive({ type: 'sdk-message', sessionId, message: { type: 'fleet-update-supported' } });
        f.assign(beta);
        expect(f.worker.requestStandaloneRelaunch(runId, 'safe', () => true)).toBe('queued');
        host.receive({ type: 'sdk-ended', sessionId, exitCode: 0 });
        await Bun.sleep(600);
        expect(f.worker.standaloneActivity()).toBeUndefined();
        expect(f.traffic.filter(packet => packet.type === 'sdk-start')).toHaveLength(1);

        f.assign(alpha);
        expect((await f.taskStart()).status).toBe(202);
        const next = f.worker.standaloneActivity()!.running.runId;
        f.assign(beta);
        expect(f.worker.requestStandaloneRelaunch(next, 'immediate', () => true)).toBe('relaunching');
        await until(() => f.hosts.filter(host => host.kind === 'lite')[1]?.packets.find(packet => packet.type === 'lite-start'));
        expect((await f.worker.handle(f.request(), 'task/stop')).status).toBe(200);
        await Bun.sleep(300);
        expect(f.worker.standaloneActivity()).toBeUndefined();
        expect(f.traffic.filter(packet => packet.type === 'sdk-start')).toHaveLength(2);
    } finally { await f.close(); }
});

test('changing a pending safe move lets the newer standalone request take priority', async () => {
    const f = fixture();
    try {
        const { host, sessionId, runId } = await runStandalone(f);
        host.receive({ type: 'sdk-message', sessionId, message: { type: 'fleet-update-supported' } });
        f.assign(beta);
        let first = true;
        expect(f.worker.requestStandaloneRelaunch(runId, 'safe', () => first)).toBe('queued');
        const firstCheckpoint = host.packets.at(-1)!.message as { id: string };
        first = false;
        const gamma = { ...beta, id: 'gamma', name: 'Gamma' };
        f.assign(gamma);
        expect(f.worker.requestStandaloneRelaunch(runId, 'safe', () => !first)).toBe('queued');
        const nextCheckpoint = host.packets.at(-1)!.message as { id: string };
        expect(host.packets.at(-2)?.message).toEqual({ type: 'fleet-update-cancel', id: firstCheckpoint.id });
        expect(nextCheckpoint.id).not.toBe(firstCheckpoint.id);
        expect(f.worker.requestStandaloneRelaunch(runId, 'immediate', () => !first)).toBe('relaunching');
        expect(host.packets.at(-2)?.message).toEqual({ type: 'fleet-update-cancel', id: nextCheckpoint.id });
        await publishReplacementClient(f);
        await until(() => f.worker.runtimeTaskGroupId() === gamma.id ? true : undefined);
        expect(f.traffic.filter(packet => packet.type === 'sdk-start')).toHaveLength(2);
    } finally { await f.close(); }
});

test('changing only SDK sharing in either direction preserves the Lite PID and the running release', async () => {
    // A real dedicated worker exits cleanly when Fleet Desk signals it.
    const f = fixture(`
        process.on('SIGTERM', () => process.exit(0));
        process.send({ type: 'fleet-update-supported' });
        setInterval(() => {}, 1000);
    `);
    const clientOnly = { ...alpha, mode: 'client' } as const;
    try {
        f.assign(clientOnly);
        expect((await f.clientStart()).status).toBe(202);
        const lite = f.pools.monitoredProcesses().find(process => process.kind === 'client')!;
        f.online();
        expect((await f.taskStart()).status).toBe(202);
        const original = await until(() => {
            const run = f.worker.standaloneActivity()?.running;
            return run?.supported ? run.runId : undefined;
        });
        expect(f.worker.runtimeTaskGroupId()).toBeNull();
        f.assign(alpha);
        expect(f.worker.requestStandaloneRelaunch(original, 'immediate', () => true)).toBe('relaunching');
        const pooled = await until(() => f.worker.runtimeTaskGroupId() === alpha.id ? f.worker.standaloneActivity()?.running : undefined);
        expect(pooled.revision).toBe('original');

        f.assign(clientOnly);
        expect(f.worker.requestStandaloneRelaunch(pooled.runId, 'immediate', () => true)).toBe('relaunching');
        await until(() => f.worker.runtimeTaskGroupId() === null && f.worker.standaloneActivity()?.running.supported ? true : undefined);
        expect(f.pinned).toEqual(['original', 'original', 'original']);
        expect(f.pools.monitoredProcesses().find(row => row.kind === 'client')?.pid).toBe(lite.pid);
        expect(f.traffic.filter(packet => packet.type.startsWith('lite-')).map(packet => packet.type)).toEqual(['lite-start']);
    } finally { await f.close(); }
});

test('a final success flushed during an immediate stop prevents replay of a completed standalone activity', async () => {
    const f = fixture('void 0;');
    try {
        const { host, sessionId, runId } = await runStandalone(f);
        host.hang = true;
        f.assign(beta);
        expect(f.worker.requestStandaloneRelaunch(runId, 'immediate', () => true)).toBe('relaunching');
        host.receive({ type: 'sdk-stdout', sessionId, chunk:
            auditPrefix + JSON.stringify({ kind: 'milestone', name: 'script-finish', outcome: 'complete' }) + '\n' });
        host.receive({ type: 'sdk-ended', sessionId, exitCode: 0 });
        await until(() => f.worker.status('Scout').lastTask?.finishedAt);
        await Bun.sleep(30);
        expect(f.traffic.map(packet => packet.type)).toEqual(['lite-start', 'sdk-start', 'sdk-stop']);
    } finally { await f.close(); }
});

for (const mode of ['safe', 'immediate'] as const) {
    test(`an interrupted standalone run resumes in the latest assignment after a handoff in ${mode} mode`, async () => {
        const f = fixture();
        try {
            const { host, sessionId, runId } = await runStandalone(f);
            host.hang = true;
            const send = (message: object) => host.receive({ type: 'sdk-message', sessionId, message });
            send({ type: 'fleet-update-supported' });
            f.assign(beta);
            let targetCurrent = true;
            f.worker.requestStandaloneRelaunch(runId, mode, () => targetCurrent);
            let checkpointId = '';
            if (mode === 'safe') {
                checkpointId = (host.packets.at(-1)!.message as { id: string }).id;
                send({ type: 'fleet-update-ready', id: checkpointId });
                await until(() => host.packets.find(packet => (packet.message as { type?: string })?.type === 'fleet-update-commit'));
            } else {
                expect(host.packets.at(-1)?.type).toBe('sdk-stop');
            }
            // A later edit cannot leave the old task running anymore.
            // Placement replays must pick up this newer target even if the old
            // stop/checkpoint is still awaiting its exit acknowledgement.
            const gamma = { ...beta, id: 'gamma', name: 'Gamma' };
            targetCurrent = false;
            f.assign(gamma);
            f.worker.requestStandaloneRelaunch(runId, mode, () => true);
            if (mode === 'safe') send({ type: 'fleet-update-accepted', id: checkpointId });
            host.receive({ type: 'sdk-ended', sessionId, exitCode: mode === 'safe' ? 0 : 143 });
            await publishReplacementClient(f);
            await until(() => f.worker.runtimeTaskGroupId() === gamma.id ? true : undefined);
            expect(f.worker.activeGroupId()).toBe(gamma.id);
            expect(f.traffic.filter(packet => packet.type === 'sdk-start')).toHaveLength(2);
        } finally { await f.close(); }
    });
}

test('the real plan backend preserves last-minute bank proof and rejects a stale move run ID', async () => {
    const f = fixture('void 0;');
    try {
        expect((await f.clientStart()).status).toBe(202);
        f.online();
        const backend = f.worker.planBackend('Scout');
        await backend.start('mine-iron-bank', undefined, 5000);
        const runId = backend.activeUpdate()!.runId;
        const host = await until(() => f.hosts.find(host => host.kind === 'sdk'));
        const sessionId = (await until(() => host.packets.find(p => p.type === 'sdk-start'))).sessionId;
        host.hang = true;
        expect(await backend.stopForRuntimeMove('previous-run')).toBe(false);
        expect(host.packets.map(p => p.type)).toEqual(['sdk-start']);
        const done = backend.stopForRuntimeMove(runId);
        expect(host.packets.at(-1)?.type).toBe('sdk-stop');
        host.receive({ type: 'sdk-stdout', sessionId, chunk: auditPrefix + JSON.stringify({
            kind: 'milestone', name: 'mining-bank-target-confirmed', target: 5000, banked: 5000, items: [440],
        }) + '\n' });
        host.receive({ type: 'sdk-ended', sessionId, exitCode: 0 });
        expect(await done).toBe(true);
        expect(backend.status().lastTask).toMatchObject({ name: 'mine-iron-bank', exitCode: 0, completion: 'bank-stock' });
        expect(await backend.stopForRuntimeMove(runId)).toBe(false);
    } finally { await f.close(); }
});

test('a planned launch follows the newest placement during the Lite login wait', async () => {
    const f = fixture();
    try {
        expect((await f.clientStart()).status).toBe(202);
        f.online();
        f.assign(beta);
        const backend = f.worker.planBackend('Scout');
        const launch = backend.start('pickpocket-men');
        await until(() => f.hosts.filter(host => host.kind === 'lite')[1]?.packets.find(p => p.type === 'lite-start'));
        const gamma = { ...beta, id: 'gamma', name: 'Gamma' };
        f.assign(gamma);
        const target = await until(() => f.hosts.filter(host => host.kind === 'lite')[2]);
        const sessionId = (await until(() => target.packets.find(p => p.type === 'lite-start'))).sessionId;
        for (const tick of [1, 2]) {
            target.receive({ type: 'lite-message', sessionId, message: { type: 'fleet-state', at: Date.now(), state: sample(tick) } });
            if (tick === 1) await Bun.sleep(300);
        }
        await launch;
        expect(f.worker.activeGroupId()).toBe(gamma.id);
        expect(f.worker.runtimeTaskGroupId()).toBe(gamma.id);
        expect(f.traffic.filter(packet => packet.type === 'sdk-start')).toHaveLength(1);
    } finally { await f.close(); }
});

test('backend handoff keeps accounts isolated and reuses each backend host when switching back', async () => {
    const { pools, hosts } = fakePools();
    const config = { envFile: 'bot.env', cacheDir: 'cache', receive: () => {} };
    const bun = pools.startLite(alpha, { ...config, bot: 'Atlas' });
    const rustGroup = { ...alpha, backend: 'rust' as const };
    pools.refreshGroup(rustGroup);
    expect(() => pools.startLite(rustGroup, { ...config, bot: 'Atlas' })).toThrow();
    const rust = pools.startLite(rustGroup, { ...config, bot: 'Birch' });
    expect(rust.pid).not.toBe(bun.pid);
    expect(rust.backend).toBe('rust');
    const worker = { pid: 9876, startedAt: new Date().toISOString() };
    hosts[1]!.receive({ type: 'lite-worker', worker });
    pools.refreshGroup(alpha);
    expect(pools.monitoredProcesses().find(row => row.pid === bun.pid)?.nativeWorkerHost).toBeUndefined();
    expect(pools.monitoredProcesses().find(row => row.pid === rust.pid)).toMatchObject({ nativeWorkerHost: true, nativeWorker: worker });
    hosts[1]!.receive({ type: 'lite-worker', worker: null });
    expect(pools.monitoredProcesses().find(row => row.pid === rust.pid)?.nativeWorker).toBeUndefined();
    await Bun.sleep(0);
    bun.kill('SIGTERM');
    await bun.exited;
    const second = pools.startLite(rustGroup, { ...config, bot: 'Atlas' });
    expect(second.pid).toBe(rust.pid);
    second.kill('SIGTERM');
    await second.exited;
    const rollback = pools.startLite(alpha, { ...config, bot: 'Atlas' });
    expect(rollback.pid).toBe(bun.pid);
    expect(rollback.backend).toBe('bun');
    rollback.kill('SIGTERM');
    rust.kill('SIGTERM');
    await Promise.all([rollback.exited, rust.exited]);
});

test('stream and heap telemetry are scoped to a live worker and stay out of task IPC', async () => {
    const { pools, hosts } = fakePools();
    const inbox: unknown[] = [];
    const task = pools.startSdk(alpha, { bot: 'Scout', script: 'task.ts', cwd: '.', env: {}, receive: m => inbox.push(m) });
    const host = hosts[0]!;
    const start = await until(() => host.packets.find(p => p.type === 'sdk-start'));
    const emit = (message: unknown) => host.receive({ type: 'sdk-message', sessionId: start.sessionId, message });
    emit({ type: 'sdk-stream', mode: 'patch', patches: 60, resyncs: 1 });
    emit({ type: 'sdk-stream', mode: 'patch', patches: -1, resyncs: 'invalid' });
    emit({ type: 'worker-heap', heapBytes: 123 });
    emit({ type: 'worker-heap', heapBytes: -1 });
    expect(pools.monitoredProcesses()[0]?.workers).toEqual([{ bot: 'Scout', delivery: 'patch', heapBytes: 123, patches: 60, resyncs: 1, placement: { mode: 'sdk', reason: 'Adapter sharing disabled' } }]);
    const profile = { ticks: 25, intervalMs: 10000, cpuPercent: 4, cpuMsPerTick: 16, heapMode: 'small', packets: 5, skippedReads: 50, peakStateMs: 1.5 };
    emit({ type: 'worker-heap', profile: { ...profile, unwanted: 'ignore' } });
    const sampled = pools.monitoredProcesses()[0]?.workers?.[0]?.profile;
    expect(sampled).toMatchObject(profile);
    expect(sampled?.sampledAt).toBeGreaterThan(0);
    expect(sampled).not.toHaveProperty('unwanted');
    const measuredAt = Date.now() - 500;
    const stages = Object.fromEntries(['character', 'collision', 'locations', 'entities', 'other', 'output']
        .map(key => [key, { cpuMs: 1.25, wallMs: 2 }]));
    emit({ type: 'worker-heap', profile: { ...profile, measuredAt, stages: { ...stages, extra: 'ignore' } } });
    const timed = pools.monitoredProcesses()[0]?.workers?.[0]?.profile;
    expect(timed?.measuredAt).toBe(measuredAt);
    expect(timed?.stages).toEqual(stages);
    emit({ type: 'worker-heap', profile: { ...profile, stages: { ...stages, output: { cpuMs: -1, wallMs: 1 } } } });
    expect(pools.monitoredProcesses()[0]?.workers?.[0]?.profile?.stages).toBeUndefined();
    emit({ type: 'sdk-stream', mode: 'pending' });
    expect(pools.monitoredProcesses()[0]?.workers?.[0]?.delivery).toBe('pending');
    expect(inbox).toEqual([]);
    task.kill('SIGTERM');
    await task.exited;
    emit({ type: 'sdk-stream', mode: 'full' });
    expect(pools.monitoredProcesses()[0]?.workers).toBeUndefined();
});

test('unverified snapshots cannot opt in by using an allowed task filename', async () => {
    const previous = process.env.RS_FLEET_SHARED_TASKS;
    const revision = 'a'.repeat(40);
    const group = { ...alpha, backend: 'rust' as const };
    const env = { RS_ACTIVITY_AUDIT: '1', GATEWAY_URL: 'ws://127.0.0.1:3131/gateway',
        RS_PATHFINDING_SOCKET: '/fleet/routes', RS_TOOLKIT_PLANNER_SOCKET: '/fleet/toolkit' };
    const base = '/fleet/rs-sdk-public-status/task-snapshots/.fleet-tasks-' + revision + '-Ab12XY/control/tasks/';
    try {
        for (const enabled of [true, false]) {
            if (enabled) delete process.env.RS_FLEET_SHARED_TASKS;
            else process.env.RS_FLEET_SHARED_TASKS = '0';
            const { pools, hosts } = fakePools(true, { configDir: '/fleet/rs-sdk-control', runtimeRevision: revision });
            let holders = 0;
            for (const [bot, path, rev, eligible] of [
                ['one', base + 'pickpocket.ts', revision, true],
                ['two', base + 'fish-sharks.ts', revision, true],
                ['three', base + 'train-cows.ts', revision, true],
                ['stale', base + 'train-cows.ts', 'b'.repeat(40), false],
                ['old', base + 'pickpocket.ts', 'b'.repeat(40), false],
                ['external', '/elsewhere/control/tasks/pickpocket.ts', revision, false],
                ['custom', base + 'other.ts', revision, false],
            ] as const) {
                const client = pools.startLite(group, { bot, gatewayDir: '/fleet', envFile: 'bot.env', cacheDir: 'cache', receive() {} });
                await Bun.sleep(0);
                const task = pools.startSdk(group, { bot, script: path, cwd: '/fleet',
                    env: { ...env, RS_ACTIVITY: path.endsWith('fish-sharks.ts') ? 'fish-sharks'
                        : path.endsWith('train-cows.ts') ? 'train-cows' : 'pickpocket-heroes' }, receive() {},
                    pinned: { revision: rev, path, sha: null, async release() {},
                        retain() { holders++; return async () => { holders--; }; } } });
                expect(task.pid === client.pid).toBe(eligible && enabled);
            }
            expect(holders).toBe(enabled ? 1 : 0);
            for (const host of hosts) host.exit(0);
            await Bun.sleep(0);
            expect(holders).toBe(0);
        }
    } finally {
        if (previous === undefined) delete process.env.RS_FLEET_SHARED_TASKS;
        else process.env.RS_FLEET_SHARED_TASKS = previous;
    }
});

test('compatible snapshots share across releases, retain independent leases and explain every fallback', async () => {
    const { checkAdapterRelease } = await import('./adapter-release');
    const runtime = '1'.repeat(40), next = '2'.repeat(40);
    const group = { ...alpha, backend: 'rust' as const };
    const { pools, hosts, traffic } = fakePools(true, { configDir: '/fleet/rs-sdk-control', runtimeRevision: runtime });
    const counts = new Map<string, number>();
    const compatible = await checkAdapterRelease({ changedPaths: async () => ['README.md', 'control/tasks/pickpocket.ts', 'sdk/runner.ts', 'control/fleet-task.ts'] }, runtime, next);
    const changed = await checkAdapterRelease({ changedPaths: async () => ['sdk/local-sdk-frames.ts'] }, runtime, next);
    const unknown = await checkAdapterRelease({ changedPaths: async () => { throw new Error('Missing Git object'); } }, runtime, next);
    async function launch(bot: string, script: string, task: string, rev = next, check = compatible, browser = false) {
        const path = '/fleet/rs-sdk-public-status/task-snapshots/.fleet-tasks-' + rev + '-Ab12XY/control/tasks/' + script;
        const env = { RS_ACTIVITY_AUDIT: '1', GATEWAY_URL: 'ws://127.0.0.1:3131/gateway', RS_ACTIVITY: task,
            RS_PATHFINDING_SOCKET: '/fleet/routes', RS_TOOLKIT_PLANNER_SOCKET: '/fleet/toolkit' };
        const client = pools.startLite(group, { bot, gatewayDir: '/fleet', envFile: 'bot.env', cacheDir: 'cache', receive() {} });
        await Bun.sleep(0);
        const child = pools.startSdk(group, { bot, script: path, cwd: '/fleet', env, receive() {}, browser, adapterCheck: check,
            pinned: { revision: rev, path, sha: null, async release() {}, retain() {
                counts.set(rev, (counts.get(rev) ?? 0) + 1);
                return async () => { counts.set(rev, counts.get(rev)! - 1); };
            } } });
        const entry = pools.monitoredProcesses().find(proc => proc.pid === child.pid)?.workers?.find(row => row.bot === bot && row.placement);
        expect(child.placement).toBeDefined();
        expect(entry?.placement).toEqual(child.placement!);
        expect(child.pid === client.pid).toBe(entry?.placement?.mode === 'adapter');
        return child;
    }
    try {
        const original = await launch('original', 'train-cows.ts', 'train-cows', runtime, { runtime, task: runtime });
        const giant = await launch('giant', 'train-hill-giants.ts', 'train-hill-giants');
        const fletcher = await launch('fletcher', 'train-artisan.ts', 'fletch-yew-strung-longbow-bank');
        expect([original.pid, giant.pid, fletcher.pid]).toEqual([original.pid, original.pid, original.pid]);
        expect(giant.placement).toMatchObject({ mode: 'adapter', runtime, task: next });
        expect(traffic.find(p => p.bot === 'giant' && p.type === 'sdk-start')).toMatchObject({ adapterCheck: compatible });
        expect(counts.get(runtime)).toBe(1);
        expect(counts.get(next)).toBe(1);
        expect((await launch('wood', 'train-artisan.ts', 'train-woodcutting')).pid).toBe(original.pid);
        expect((await launch('alch', 'high-alch-yew-longbows.ts', 'high-alch-yew-longbows')).pid).toBe(original.pid);
        expect((await launch('quest', 'quests/dorics-quest.ts', 'dorics-quest')).pid).toBe(original.pid);
        expect((await launch('wrong', 'train-artisan.ts', 'train-cows')).placement?.reason).toBe('Activity not supported');
        expect((await launch('foreign', 'train-hill-giants.ts', 'train-hill-giants', next, compatible, true)).placement?.reason).toBe('Browser session');
        expect((await launch('old', 'pickpocket.ts', 'pickpocket-heroes', next, changed)).placement?.reason).toBe('Shared adapter dependencies changed');
        expect((await launch('gitless', 'pickpocket.ts', 'pickpocket-heroes', next, unknown)).placement?.reason).toBe('Adapter compatibility unverified');
        expect((await launch('stale', 'pickpocket.ts', 'pickpocket-heroes', '3'.repeat(40))).placement)
            .toMatchObject({ mode: 'sdk', restartRequired: true });
        const packet = traffic.find(p => p.bot === 'original' && p.type === 'sdk-start')!;
        hosts.find(h => h.pid === original.pid)!.receive({ type: 'sdk-ended', sessionId: packet.sessionId, exitCode: 0 });
        expect(counts.get(runtime)).toBe(0);
        expect(counts.get(next)).toBe(1);
    } finally {
        hosts.forEach(h => h.exit(0));
        await Bun.sleep(0);
        expect(counts.get(next)).toBe(0);
    }
});

test('Barrows supervisor accepts only the confirmed chest bank milestone from its own launch', async () => {
    const f = fixture('void 0;');
    try {
        expect((await f.clientStart()).status).toBe(202);
        f.online();
        const backend = f.worker.planBackend('Scout');
        const receipt = { kind: 'milestone', name: 'barrows-chest-banked', brothers: 6, potential: 1012, loot: { 995: 780, 4759: 1 } };
        for (const task of ['barrows', 'pickpocket-men'] as const) {
            await backend.start(task);
            const runId = backend.activeUpdate()!.runId;
            const host = await until(() => f.hosts.find(host => host.kind === 'sdk'));
            const sessionId = (await until(() => host.packets.findLast(p => p.type === 'sdk-start'))).sessionId;
            host.receive({ type: 'sdk-stdout', sessionId, chunk: auditPrefix + JSON.stringify(receipt) + '\n' });
            host.receive({ type: 'sdk-ended', sessionId, exitCode: 0 });
            const exit = await until(() => backend.status().lastTask ?? undefined);
            if (task === 'barrows') {
                expect(exit).toMatchObject({ name: task, runId, exitCode: 0, completion: 'complete',
                    proof: { runId, observed: 1, items: [995, 4759], barrows: receipt } });
            } else {
                expect(exit.proof).toBeUndefined();
                expect(exit.completion).toBeUndefined();
            }
        }
    } finally { await f.close(); }
});
