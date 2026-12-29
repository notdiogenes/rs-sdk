import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, rm, statfs } from 'node:fs/promises';
import { join } from 'node:path';
import { hostAccounting, type MonitorHost, createSpikeRecorder, validateCpu, createDashboardMonitor, downsampleMonitorHistory, summarizeMonitorHistory, parseMonitorHost, parseProcStat, readMonitorFilesystem, type MonitorProcess, type MonitorSnapshot } from './dashboard-monitor';
import { createSupervisorHandler } from './dashboard-supervisor-policy';
import { taskSnapshotCache } from './dashboard-revisions';
import type { RuntimeCall } from './dashboard-runtime-transport';

test('reports filesystem blocks available to the service and handles a missing path', async () => {
    const stat = await statfs(process.cwd());
    const usage = await readMonitorFilesystem(process.cwd());
    expect(usage?.totalBytes).toBe(stat.blocks * stat.bsize);
    expect(usage?.usedBytes).toBeGreaterThanOrEqual(0);
    expect(usage?.availableBytes).toBeGreaterThanOrEqual(0);
    expect(usage!.usedBytes + usage!.availableBytes).toBeLessThanOrEqual(usage!.totalBytes);
    expect(await readMonitorFilesystem(join(process.cwd(), 'dashboard-monitor-test-missing', 'mount'))).toBeNull();
});

test('the monitor adds supervisor RSS and filesystem usage when the runtime returns an older snapshot', async () => {
    const stateDir = await mkdtemp(join(process.cwd(), '.fleet-monitor-'));
    const snapshot = { sampledAt: 10, sampleIntervalMs: 500, processes: [], history: [], downsampled: false };
    const call = (async (operation: string) => {
        if (operation === 'authenticate') return 'test-session';
        if (operation === 'monitor') return snapshot;
        if (operation === 'monitorEvents') return [];
        throw new Error(`Unexpected runtime operation: ${operation}`);
    }) as RuntimeCall;
    try {
        await mkdir(taskSnapshotCache(stateDir));
        const handler = createSupervisorHandler(call, {
            async load() { throw new Error('The monitor should not load an activity update.'); },
            changedPaths: async () => [],
        }, stateDir);
        const response = await handler(new Request('https://fleet.test/bots/activity?view=monitor'));
        expect(response.status).toBe(200);
        const reading = await response.json();
        expect(reading).toMatchObject(snapshot);
        expect(reading.supervisor.pid).toBe(process.pid);
        expect(reading.supervisor.rssBytes).toBeGreaterThan(0);
        expect(reading.processes).toEqual([]);
        const stat = await statfs(stateDir);
        expect(reading.storage.state.totalBytes).toBe(stat.blocks * stat.bsize);
        expect(reading.storage.cache.totalBytes).toBe(stat.blocks * stat.bsize);
        expect(reading.storage).toHaveProperty('runtime');
    } finally {
        await rm(stateDir, { recursive: true, force: true });
    }
});

test('parses CPU ticks, RSS, and process birth despite spaces and parentheses in comm', () => {
    const fields = Array.from({ length: 24 }, () => '0');
    fields[2] = 'R';
    fields[3] = '31';
    fields[13] = '123';
    fields[14] = '77';
    fields[21] = '6543';
    fields[23] = '42';
    const stat = () => `321 (controller (bot)) ${fields.slice(2).join(' ')}`;
    expect(parseProcStat(stat())).toEqual({ parentPid: 31, cpuTicks: 200, startTicks: 6543, rssPages: 42 });
    fields[2] = 'Z';
    expect(parseProcStat(stat())).toBeNull();
    expect(parseProcStat('malformed')).toBeNull();
});

test('parses available bytes and full pressure, with missing host metrics reported separately', () => {
    expect(parseMonitorHost('MemFree: 10 kB\nMemAvailable: 90 kB\n', 'some avg10=15.20 avg60=8.44\nfull avg10=4.25 avg60=2.93\n',
        'full avg10=0.00 avg60=0.17\n', 2)).toEqual({
        availableBytes: 90 * 1024, memoryFullAvg10: 4.25, ioFullAvg10: 0, plannerWorkers: 2,
    });
    expect(parseMonitorHost('MemFree: 10 kB\n', 'some avg10=14.00\n', '', 0)).toEqual({
        availableBytes: null, memoryFullAvg10: null, ioFullAvg10: null, plannerWorkers: 0,
    });
});

test('keeps endpoints and process and host extremes in a bounded history', () => {
    const common = { kind: 'task' as const, startedAt: '2026-11-27T00:00:00.000Z' };
    const points = Array.from({ length: 7200 }, (_, index) => ({
        at: index * 500,
        host: {
            availableBytes: index === 2113 ? 0 : 1000,
            memoryFullAvg10: index === 2277 ? 71 : 0,
            ioFullAvg10: index === 3993 ? 43 : 0,
            plannerWorkers: index === 6681 ? 3 : 0,
        },
        processes: [
            { ...common, bot: 'Atlas', pid: 10, rssBytes: index === 1511 ? 500 : 10, cpuPercent: index === 2541 ? 85 : 3 },
            { ...common, bot: 'Scout', pid: 11, rssBytes: index === 4962 ? 200 : 20, cpuPercent: index === 6891 ? 45 : 2 },
            { ...common, bot: null, groupName: 'A', bots: ['Birch'], pid: 12, rssBytes: index === 3021 ? 550 : 30, cpuPercent: index === 5131 ? 75 : 4 },
            { ...common, bot: null, groupName: 'B', bots: ['Fir'], pid: 13, rssBytes: index === 3022 ? 450 : 40, cpuPercent: index === 5132 ? 65 : 5 },
        ],
    }));
    const sampled = downsampleMonitorHistory(points);
    const indexes = sampled.map(point => point.at / 500);
    expect(sampled.length).toBeLessThanOrEqual(240);
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
    expect(indexes[0]).toBe(0);
    expect(indexes.at(-1)).toBe(7199);
    for (const index of [1511, 2541, 4962, 6891, 3021, 3022, 5131, 5132, 2113, 2277, 3993, 6681]) expect(indexes).toContain(index);
});

async function waitFor(monitor: ReturnType<typeof createDashboardMonitor>, condition: (snapshot: MonitorSnapshot) => boolean) {
    for (let attempt = 0; attempt < 300; attempt++) {
        const snapshot = monitor.read();
        if (condition(snapshot)) return snapshot;
        await Bun.sleep(10);
    }
    throw new Error('Timed out waiting for a resource sample.');
}

test.skipIf(process.platform !== 'linux')('samples each PID once and ignores missing or reused descriptors', async () => {
    const child = Bun.spawn([process.execPath, '-e', 'setInterval(() => {}, 60_000)'], {
        stdin: 'ignore', stdout: 'ignore', stderr: 'ignore',
    });
    const live = { kind: 'task', bot: 'Atlas', pid: child.pid, startedAt: new Date().toISOString() } satisfies MonitorProcess;
    const reused = { ...live, bot: 'Scout', startedAt: new Date(Date.now() - 60_000).toISOString() };
    const missing = { ...live, kind: 'client' as const, pid: 2 ** 31 - 1 };
    const group = { ...live, bot: null, groupName: 'Gathering', bots: ['Atlas', 'Scout'] };
    let descriptors: MonitorProcess[] = [live, reused, missing, group];
    const monitor = createDashboardMonitor(() => descriptors);

    try {
        expect(monitor.read()).toMatchObject({ sampledAt: null, processes: [], history: [] });
        monitor.start();
        const first = await waitFor(monitor, value => value.sampledAt !== null);
        expect(first.processes).toHaveLength(2);
        expect(first.processes[0]?.cpuPercent).toBeNull();
        expect(first.processes[0]!.rssBytes).toBeGreaterThan(0);
        expect(first.processes[0]).toMatchObject(group);
        expect(first.processes[1]).toMatchObject({ rssBytes: null, cpuPercent: null });
        descriptors = [{ ...group, bots: ['Scout'] }, missing];
        const second = await waitFor(monitor, value => value.processes[0]?.bots?.length === 1);
        expect(second.processes[0]!.cpuPercent).toBeGreaterThanOrEqual(0);
        expect(second.history.length).toBeGreaterThanOrEqual(2);
        expect(monitor.read(0).history).toEqual([]);
        descriptors = [reused, missing];
        const stale = await waitFor(monitor, value => value.processes[0]?.bot === reused.bot);
        expect(stale.processes[0]).toMatchObject({ rssBytes: null, cpuPercent: null });
        child.kill();
        await child.exited;
        descriptors = [group, missing];
        const third = await waitFor(monitor, value => value.processes[0]?.groupName === group.groupName);
        expect(third.processes[0]).toMatchObject({ rssBytes: null, cpuPercent: null });
    } finally {
        monitor.stop();
        if (child.exitCode === null) child.kill();
        await child.exited;
    }
});

test.skipIf(process.platform !== 'linux')('samples a shared native child once across accounts, exit and replacement', async () => {
    const host: MonitorProcess = {
        kind: 'client', bot: null, bots: ['Atlas', 'Birch', 'Scout'], groupName: 'Gathering', nativeWorkerHost: true,
        pid: process.pid, startedAt: new Date(Date.now() - process.uptime() * 1000).toISOString(),
    };
    const monitor = createDashboardMonitor(() => [
        ...host.bots!.map(bot => ({ kind: host.kind, pid: host.pid, startedAt: host.startedAt, bot })), host,
    ]);
    function spawnWorker() {
        const child = Bun.spawn([process.execPath, '-e', 'setInterval(() => { const end = performance.now() + 8; while (performance.now() < end) {} }, 30)'],
            { stdin: 'ignore', stdout: 'ignore', stderr: 'ignore' });
        host.nativeWorker = { pid: child.pid, startedAt: new Date().toISOString() };
        return child;
    }
    let child = spawnWorker();
    try {
        monitor.start();
        const first = await waitFor(monitor, s => s.processes.some(row => row.pid === child.pid && (row.cpuPercent ?? 0) > 0));
        expect(first.processes.map(row => row.pid)).toEqual([host.pid, child.pid]);
        expect(first.processes[1]).toMatchObject({ implementation: 'native', bots: host.bots, groupName: host.groupName });
        expect(first.processes.every(row => (row.rssBytes ?? 0) > 0)).toBe(true);
        child.kill(); await child.exited;
        await waitFor(monitor, s => s.processes.length === 1);
        child = spawnWorker();
        const restarted = await waitFor(monitor, s => s.processes.some(row => row.pid === child.pid));
        expect(restarted.processes.map(row => row.pid)).toEqual([host.pid, child.pid]);
        expect(restarted.processes[1]!.cpuPercent).toBeNull();
        // An unrelated process or a recycled PID must never be charged to the pool.
        host.nativeWorker = { pid: process.ppid, startedAt: host.startedAt };
        await waitFor(monitor, s => s.processes.length === 1);
        host.nativeWorker = { pid: child.pid, startedAt: new Date(0).toISOString() };
        const stale = await waitFor(monitor, s => s.processes[0]?.nativeWorker?.startedAt === new Date(0).toISOString());
        expect(stale.processes.map(row => row.pid)).toEqual([host.pid]);
    } finally {
        monitor.stop();
        if (child.exitCode === null) child.kill();
        await child.exited;
    }
}, 10000);

test('raw monitor distributions exclude incomplete totals and separate reused PIDs', () => {
    const common = { kind: 'task' as const, bot: null, startedAt: 'one' };
    const history = Array.from({ length: 1001 }, (_, i) => ({
        at: i,
        processes: [
            { ...common, pid: 1, cpuPercent: i === 0 ? null : i, rssBytes: 100, startedAt: i < 500 ? 'one' : 'two' },
            { ...common, pid: 2, cpuPercent: 10, rssBytes: i === 1 ? null : 10 },
        ],
    }));
    const summary = summarizeMonitorHistory(history);
    expect(downsampleMonitorHistory(history).length).toBeLessThan(summary.samples);
    expect(summary.fleet.cpuPercent).toEqual({ count: 1000, mean: 510.5, p50: 510, p95: 960, max: 1010 });
    expect(summary.fleet.rssBytes).toEqual({ count: 1000, mean: 110, p50: 110, p95: 110, max: 110 });
    expect(summary.processes.map(row => row.cpuPercent?.count)).toEqual([499, 1001, 501]);
    expect(summarizeMonitorHistory([]).fleet.cpuPercent).toBeNull();
});

test('out-of-range fleet totals retain raw CPU without changing RSS or capping real peaks', () => {
    const rows = [110, 90].map((cpuPercent, pid) => ({
        kind: 'task' as const, pid, startedAt: 'now', bot: 'Scout', rssBytes: 50, cpuPercent,
    }));
    validateCpu(rows, 2);
    expect(rows[0]?.cpuPercent).toBe(110);
    rows[0]!.cpuPercent++;
    validateCpu(rows, 2);
    expect(rows[0]).toMatchObject({ rawCpuPercent: 111, cpuPercent: null, rssBytes: 50 });
    expect(summarizeMonitorHistory([{ at: 5, processes: rows }]).fleet.cpuPercent).toBeNull();
});

test('retain bounded peaks with matching worker intervals, reject another PID lifetime and expire', () => {
    const recorder = createSpikeRecorder();
    const add = (at: number, cpuPercent: number, startedAt = 'original', measuredAt = at) => recorder.record({ at, processes: [{
        kind: 'task', pid: 1, startedAt, bot: 'Scout', rssBytes: 2, cpuPercent,
        workers: [{ bot: 'Scout', profile: { sampledAt: at, measuredAt, intervalMs: 3000, ticks: 1, cpuPercent } }],
    }] });
    add(5000, 3);
    add(10100, 99);
    add(10800, 4, 'replacement');
    add(10900, 4, 'original', 10000); // received after peak but measured before it
    add(11000, 5);
    add(16000, 3);
    const cpu = recorder.read(0).find(p => p.metric === 'cpu')!;
    expect(cpu.peak.at).toBe(10100);
    expect(cpu.covering.processes[0]?.workers?.[0]?.profile?.sampledAt).toBe(11000);
    expect(cpu.before?.at).toBe(5000);
    expect(cpu.after?.at).toBe(16000);
    for (let i = 2; i < 50; i++) add(i * 10000, i);
    expect(recorder.read(0).length).toBeLessThanOrEqual(15);
    add(5000000, 1);
    expect(recorder.read(0).length).toBe(3);
});

function measured(at: number, cpu: number[], busy: number, steal: number, ms = 500) {
    const processes = cpu.map((cpuPercent, pid) => ({
        cpuPercent, pid, rssBytes: 100, bot: 'Scout', kind: 'task' as const, startedAt: 'same',
    }));
    const host: MonitorHost = { plannerWorkers: 1, availableBytes: null, ioFullAvg10: null, memoryFullAvg10: null,
        stealPercent: steal, cpu: { stealPercent: steal, busyPercent: busy, totalTicks: ms / 5, readMs: 1, elapsedMs: ms } };
    validateCpu(processes, 2, host, 100);
    return { at, processes, host };
}

test('replay the 197.6% peak against 80.2% steal and retain the rejected trace', () => {
    const bad = measured(100, [16, 107, 72.8, 0, 1.8], 19.8, 80.2);
    expect(bad.host.cpuIssue).toBe('steal');
    expect(bad.processes[1]).toMatchObject({ cpuPercent: null, rawCpuPercent: 107, rssBytes: 100 });
    const good = measured(200, [120, 80], 100, 0);
    const recorder = createSpikeRecorder();
    recorder.record(bad);
    recorder.record(good);
    expect(recorder.read(0).find(p => p.metric === 'timing')?.value).toBeCloseTo(197.6);
    expect(recorder.read(0).find(p => p.metric === 'cpu')?.value).toBe(200);
    const summary = summarizeMonitorHistory([bad, good]);
    expect(summary.fleet.cpuPercent).toMatchObject({ mean: 200, count: 1 });
    expect(summary.fleet.rssBytes?.count).toBe(2);
    expect(summary.accounting).toMatchObject({ accepted: 1, excluded: 1, reasons: { steal: 1 },
        hostSamples: 2, fleetMachinePercent: 100 });
    expect(summary.accounting.hostBusyPercent).toBeCloseTo(59.9);
});

test('reject execution mismatches and missing counters, never disqualify by steal alone', () => {
    expect(measured(1, [82], 20, 0).host.cpuIssue).toBe('execution');
    expect(measured(1, [40], 20, 80).host.cpuIssue).toBeUndefined();
    expect(measured(1, [42], 20, 0).host.cpuIssue).toBeUndefined();
    const reset = measured(1, [35], 20, 0);
    delete reset.host.cpu;
    validateCpu(reset.processes, 2, reset.host);
    expect(reset.host.cpuIssue).toBe('no-host');
    const slow = measured(1, [35], 20, 0);
    validateCpu(slow.processes, 2, slow.host, 100, 65);
    expect(slow.host.cpuIssue).toBe('timing');
    const clock = hostAccounting();
    expect(clock('cpu 0 0 0 0 0 0 0 0', 0, 1)).toBeNull();
    expect(clock('cpu 10 1 4 50 10 2 3 20 10 1', 500, 1)).toMatchObject({
        busyPercent: 20, stealPercent: 20, totalTicks: 100, elapsedMs: 500 });
    expect(clock('cpu 10 1 4 50 9 2 3 20', 1000, 1)).toBeNull();
    const result = summarizeMonitorHistory([measured(1, [30], 20, 0), measured(2, [60], 40, 0, 1000)]);
    expect(result.accounting.fleetMachinePercent).toBeCloseTo(25);
    expect(result.accounting.hostBusyPercent).toBeCloseTo(100 / 3);
});

test('adapter work at a peak must span its timestamp and belong to the same runtime', () => {
    const recorder = createSpikeRecorder();
    const sample = (at: number, cpu: number, measuredAt: number, startedAt = 'one') =>
        recorder.record({ at, processes: [{
            kind: 'client', bot: null, pid: 42, workers: [], startedAt, cpuPercent: cpu, rssBytes: 10,
            adapter: { measuredAt, intervalMs: 500, frames: 9, nativeChars: 100, parseMs: 1, rowFrames: 7,
                reused: 50, changed: 20, rosterFull: 0, rosterDelta: 9, ipcMs: 1, sdkFrames: 9, sdkChars: 98,
                sdkRows: 7, stringifyMs: 1, sendMs: 1, maxLagMs: 2, heapBytes: 3, externalBytes: 4, rssBytes: 10,
                heapChange: -2, cpuMs: 5, mainMs: 4 },
        }] });
    sample(10000, 80, 9900);
    sample(10100, 10, 10100, 'other');
    sample(10200, 10, 9900);
    sample(10500, 10, 10300);
    const peak = recorder.read(0).find(p => p.metric === 'cpu')!;
    expect(peak.covering.processes[0]?.adapter?.measuredAt).toBe(10300);
});

test('SDK peaks survive larger client peaks and only use the matching host interval', () => {
    const recorder = createSpikeRecorder();
    function sample(at: number, cpu: number, startedAt = 'one') {
        recorder.record({ at, processes: [
            { kind: 'task', bot: null, pid: 2, startedAt, workers: [], cpuPercent: cpu, rssBytes: 50,
                sdkHost: { measuredAt: at - 100, intervalMs: 1000, workers: 2, cpuMs: 15 } },
            { kind: 'client', bot: null, pid: 1, startedAt, cpuPercent: cpu === 10 ? 90 : 20, rssBytes: 50 },
        ] });
    }
    sample(10100, 10);
    sample(10500, 50);
    sample(10700, 5, 'new');
    sample(11000, 5);
    const traces = recorder.read(0);
    expect(traces.find(p => p.metric === 'cpu')!.peak.at).toBe(10100);
    const peak = traces.find(p => p.metric === 'sdk-cpu')!;
    expect(peak.value).toBe(50);
    expect(peak.covering.processes[0]?.sdkHost?.measuredAt).toBe(10900);
});
