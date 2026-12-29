import { readFile, statfs } from 'node:fs/promises';

export type MonitorWorker = {
    placement?: import('./adapter-compatibility').AdapterPlacement;
    /** Present when a task shares its client process. */
    kind?: 'task';
    localFrames?: number;
    bot: string;
    delivery?: 'full' | 'patch' | 'pending';
    patches?: number;
    resyncs?: number;
    heapBytes?: number;
    profile?: { sdkStages?: import('./runtime-profile').SdkStages; heapTotal?: number; externalBytes?: number;
        cpuPercent: number; cpuMsPerTick?: number; ticks: number; intervalMs: number;
        measuredAt?: number; endTick?: number; stages?: Record<string, { cpuMs: number; wallMs: number }>;
        sampledAt?: number; packets?: number; readAttempts?: number; skippedReads?: number; stateCpuMs?: number; peakStateMs?: number; peakStateTick?: number;
        operations?: number; operation?: string; operationCpuMs?: number; heapMode?: 'small' | 'default'; activity?: string };
};

export type MonitorProcess = {
    sdkHost?: import('./runtime-sdk-host-profile').SdkHostSample;
    adapter?: import('../server/gateway/adapter-profile').AdapterSample;
    workers?: MonitorWorker[];
    kind: 'client' | 'task' | 'pathfinder' | 'toolkit-planner';
    bot: string | null;
    pid: number;
    startedAt: string;
    implementation?: 'native' | 'bun';
    nativeWorkerHost?: boolean;
    nativeWorker?: { pid: number; startedAt: string };
    groupName?: string;
    bots?: string[];
};

export type MonitorReading = MonitorProcess & { rawCpuPercent?: number; delayedMs?: number; rssBytes: number | null; cpuPercent: number | null };
export type MonitorHost = {
    cores?: number;
    cpu?: NonNullable<ReturnType<ReturnType<typeof hostAccounting>>>;
    cpuIssue?: 'capacity' | 'steal' | 'execution' | 'timing' | 'no-host' | 'partial';
    stealPercent?: number | null;
    availableBytes: number | null;
    memoryFullAvg10: number | null;
    ioFullAvg10: number | null;
    plannerWorkers: number;
};
export type MonitorSample = { at: number; processes: MonitorReading[]; host?: MonitorHost };
type MonitorFilesystem = { totalBytes: number; usedBytes: number; availableBytes: number };
export type MonitorSnapshot = {
    sampledAt: number | null;
    sampleIntervalMs: number;
    processes: MonitorReading[];
    history: MonitorSample[];
    downsampled: boolean;
    spikes?: Spike[];
    summary?: ReturnType<typeof summarizeMonitorHistory>;
    host?: MonitorHost;
    supervisor?: { pid: number; rssBytes: number };
    storage?: { runtime: MonitorFilesystem | null; state: MonitorFilesystem | null; cache?: MonitorFilesystem | null };
};

export async function readMonitorFilesystem(path: string): Promise<MonitorFilesystem | null> {
    try {
        const { bsize, blocks, bfree, bavail } = await statfs(path);
        const totalBytes = blocks * bsize;
        const usedBytes = (blocks - bfree) * bsize;
        const availableBytes = bavail * bsize;
        if (totalBytes <= 0 || usedBytes < 0 || availableBytes < 0) return null;
        return { totalBytes, usedBytes, availableBytes };
    } catch {
        return null;
    }
}

type ProcStat = { parentPid: number; startTicks: number; cpuTicks: number; rssPages: number };
type ProcUnits = { cores: number; clockTicks: number; pageBytes: number; bootAt: number | null };
type ProcessBaseline = { startTicks: number; cpuTicks: number | null; monotonicAt: number };

const SAMPLE_INTERVAL_MS = 500;
const RETENTION_MS = 60 * 60 * 1000;
const MAX_SAMPLES = RETENTION_MS / SAMPLE_INTERVAL_MS + 1;
const MAX_HISTORY_POINTS = 240;

export function parseProcStat(line: string): ProcStat | null {
    // Linux allows spaces and parentheses in comm. The fields after the last
    // closing parenthesis start at field 3 (state), followed by numeric fields.
    const end = line.lastIndexOf(')');
    if (end < 0) return null;
    const fields = line.slice(end + 1).trim().split(/\s+/);
    if (fields[0] === 'Z' || fields[0] === 'X') return null;
    const parentPid = Number(fields[1]);
    const userTicks = Number(fields[11]);
    const systemTicks = Number(fields[12]);
    const startTicks = Number(fields[19]);
    const rssPages = Number(fields[21]);
    if (![parentPid, userTicks, systemTicks, startTicks, rssPages].every(value => Number.isSafeInteger(value) && value >= 0)) return null;
    return { parentPid, startTicks, cpuTicks: userTicks + systemTicks, rssPages };
}

async function procUnits(): Promise<ProcUnits | null> {
    if (process.platform !== 'linux') return null;
    try {
        const result = Bun.spawnSync(['getconf', '-a'], { stderr: 'ignore' });
        if (!result.success) return null;
        const text = result.stdout.toString();
        const clockTicks = Number(/^CLK_TCK\s+(\d+)$/m.exec(text)?.[1]);
        const pageBytes = Number(/^(?:PAGESIZE|PAGE_SIZE)\s+(\d+)$/m.exec(text)?.[1]);
        if (!(clockTicks > 0 && pageBytes > 0)) return null;
        const stat = await readFile('/proc/stat', 'utf8').catch(() => '');
        const bootSeconds = Number(/^btime (\d+)$/m.exec(stat)?.[1]);
        const cores = Number(/^_NPROCESSORS_ONLN\s+(\d+)$/m.exec(text)?.[1]) || (stat.match(/^cpu\d+ /gm) ?? []).length;
        return { cores, clockTicks, pageBytes, bootAt: bootSeconds > 0 ? bootSeconds * 1000 : null };
    } catch {
        return null;
    }
}

type TimedStat = ProcStat & { measuredAt: number; latency: number };

async function processStat(pid: number): Promise<TimedStat | null> {
    if (!Number.isSafeInteger(pid) || pid <= 0) return null;
    try {
        const start = performance.now();
        const raw = await readFile(`/proc/${pid}/stat`, 'utf8');
        const latency = performance.now() - start;
        const stat = parseProcStat(raw);
        return stat && { ...stat, measuredAt: start + latency / 2, latency };
    } catch {
        return null;
    }
}

export function parseMonitorHost(meminfo: string, memoryPressure: string, ioPressure: string, plannerWorkers: number): MonitorHost {
    const available = /^MemAvailable:\s+(\d+)\s+kB\s*$/m.exec(meminfo);
    const fullAvg10 = (pressure: string) => {
        const match = /^full\s+avg10=(\d+(?:\.\d+)?)(?:\s|$)/m.exec(pressure);
        return match ? Number(match[1]) : null;
    };
    return {
        availableBytes: available ? Number(available[1]) * 1024 : null,
        memoryFullAvg10: fullAvg10(memoryPressure),
        ioFullAvg10: fullAvg10(ioPressure),
        plannerWorkers,
    };
}

// Each /proc/stat delta partitions the host's CPU ticks. Guest and guest_nice
// are already included in user and nice. Never bridge a missing or reset read.
export function hostAccounting() {
    let previous: { fields: number[]; at: number; latency: number } | undefined;
    return (stat: string, at: number, latency: number) => {
        const fields = /^cpu[ \t]+(.+)$/m.exec(stat)?.[1]?.trim().split(/\s+/, 8).map(Number);
        const before = previous;
        if (fields?.length !== 8 || fields.some(n => !Number.isSafeInteger(n) || n < 0)) {
            previous = undefined;
            return null;
        }
        previous = { fields, at, latency };
        if (!before) return null;
        const delta = fields.map((n, i) => n - before.fields[i]!);
        if (delta.some(n => n < 0)) return null;
        const total = delta.reduce((a, b) => a + b, 0);
        if (!total) return null;
        const busy = delta[0]! + delta[1]! + delta[2]! + delta[5]! + delta[6]!;
        return {
            stealPercent: 100 * delta[7]! / total, busyPercent: 100 * busy / total,
            elapsedMs: at - before.at, totalTicks: total, readMs: Math.max(latency, before.latency),
        };
    };
}

export function hostScheduling() {
    const account = hostAccounting();
    return (stat: string) => account(stat, performance.now(), 0)?.stealPercent ?? null;
}

async function readMonitorHost(plannerWorkers: number, scheduling: ReturnType<typeof hostAccounting>): Promise<MonitorHost> {
    if (process.platform !== 'linux') return parseMonitorHost('', '', '', plannerWorkers);
    const read = (path: string) => readFile(path, 'utf8').catch(() => '');
    const start = performance.now();
    const counters = read('/proc/stat').then(stat => {
        const latency = performance.now() - start;
        return scheduling(stat, start + latency / 2, latency);
    });
    const [meminfo, memoryPressure, ioPressure, cpu] = await Promise.all([
        read('/proc/meminfo'), read('/proc/pressure/memory'), read('/proc/pressure/io'), counters,
    ]);
    return { ...parseMonitorHost(meminfo, memoryPressure, ioPressure, plannerWorkers),
        stealPercent: cpu?.stealPercent ?? null, ...(cpu && { cpu }) };
}

function uniqueMonitorProcesses(processes: MonitorProcess[]): MonitorProcess[] {
    const byPid = new Map<number, MonitorProcess>();
    for (const process of processes) {
        const current = byPid.get(process.pid);
        if (!current || Date.parse(process.startedAt) > Date.parse(current.startedAt) ||
            (process.startedAt === current.startedAt && process.groupName && !current.groupName)) {
            byPid.set(process.pid, process);
        }
    }
    return [...byPid.values()];
}

function distribution(values: number[]) {
    if (!values.length) return null;
    values.sort((a, b) => a - b);
    const percentile = (fraction: number) => values[Math.ceil(values.length * fraction) - 1]!;
    return {
        count: values.length,
        mean: values.reduce((n, v) => n + v, 0) / values.length,
        p50: percentile(0.5), p95: percentile(0.95), max: values[values.length - 1]!,
    };
}

// The chart deliberately favors peaks. Compute distributions on raw readings,
// keeping different lifetimes of a reused PID separate. Missing CPU during
// startup invalidates the fleet CPU total for that sample, but RSS may be valid.
export function summarizeMonitorHistory(history: MonitorSample[]) {
    const bucket = () => ({ cpuPercent: [] as number[], rssBytes: [] as number[] });
    const fleet = bucket();
    const reasons: Record<string, number> = {};
    let busyTicks = 0, hostTicks = 0, hostSamples = 0;
    let validMs = 0, fleetCpuMs = 0;
    const rows = new Map<string, ReturnType<typeof bucket> & { pid: number; startedAt: string }>();
    for (const sample of history) {
        const host = sample.host, counter = host?.cpu;
        const issue = host?.cpuIssue ?? (!sample.processes.length || sample.processes.some(p => p.cpuPercent == null) ? 'partial' : undefined);
        if (issue) reasons[issue] = (reasons[issue] ?? 0) + 1;
        // Include valid host intervals even if the process counter disagrees.
        if (counter && issue !== 'timing' && issue !== 'no-host') {
            busyTicks += counter.busyPercent / 100 * counter.totalTicks;
            hostTicks += counter.totalTicks;
            hostSamples++;
        }
        if (!sample.processes.length) continue;
        let cpu = 0;
        let rss = 0;
        for (const { pid, startedAt, cpuPercent, rssBytes } of sample.processes) {
            const key = pid + '/' + startedAt;
            let row = rows.get(key);
            if (!row) rows.set(key, row = { pid, startedAt, ...bucket() });
            if (cpuPercent != null) row.cpuPercent.push(cpuPercent);
            if (rssBytes != null) row.rssBytes.push(rssBytes);
            cpu += cpuPercent ?? NaN;
            rss += rssBytes ?? NaN;
        }
        if (!issue && Number.isFinite(cpu)) {
            fleet.cpuPercent.push(cpu);
            if (counter && host?.cores) {
                validMs += counter.elapsedMs;
                fleetCpuMs += cpu / 100 * counter.elapsedMs / host.cores;
            }
        }
        if (Number.isFinite(rss)) fleet.rssBytes.push(rss);
    }
    const summarize = (b: ReturnType<typeof bucket>) => ({
        cpuPercent: distribution(b.cpuPercent), rssBytes: distribution(b.rssBytes),
    });
    return {
        samples: history.length, from: history[0]?.at ?? null, to: history.at(-1)?.at ?? null,
        fleet: summarize(fleet),
        accounting: {
            accepted: fleet.cpuPercent.length, excluded: history.length - fleet.cpuPercent.length, reasons,
            hostSamples, hostBusyPercent: hostTicks ? 100 * busyTicks / hostTicks : null,
            fleetMachinePercent: validMs ? 100 * fleetCpuMs / validMs : null, validMs,
        },
        stealPercent: distribution(history.flatMap(row => row.host?.stealPercent == null ? [] : [row.host.stealPercent])),
        processes: [...rows.values()].map(row => ({ pid: row.pid, startedAt: row.startedAt, ...summarize(row) })),
    };
}

export function downsampleMonitorHistory(history: MonitorSample[]): MonitorSample[] {
    if (history.length <= MAX_HISTORY_POINTS) return history;
    const selected = new Set([0, history.length - 1]);
    const peaks = new Map<string, { rss: number; rssAt: number; cpu: number; cpuAt: number }>();
    const totals: { rss: number; cpu: number }[] = [];

    for (const [index, sample] of history.entries()) {
        let rss = 0;
        let cpu = 0;
        for (const reading of sample.processes) {
            const key = JSON.stringify([reading.kind, reading.bot, reading.groupName, reading.implementation]);
            const peak = peaks.get(key) ?? { rss: -1, rssAt: index, cpu: -1, cpuAt: index };
            if (reading.rssBytes != null) {
                rss += reading.rssBytes;
                if (reading.rssBytes > peak.rss) {
                    peak.rss = reading.rssBytes;
                    peak.rssAt = index;
                }
            }
            if (reading.cpuPercent != null) {
                cpu += reading.cpuPercent;
                if (reading.cpuPercent > peak.cpu) {
                    peak.cpu = reading.cpuPercent;
                    peak.cpuAt = index;
                }
            }
            peaks.set(key, peak);
        }
        totals.push({ rss, cpu });
    }

    // Save each process's highest visible readings and leave at least half
    // the budget for peaks across successive intervals.
    for (const peak of peaks.values()) {
        if (selected.size >= MAX_HISTORY_POINTS / 2) break;
        if (peak.rss >= 0) selected.add(peak.rssAt);
        if (peak.cpu >= 0) selected.add(peak.cpuAt);
    }
    for (const field of ['availableBytes', 'memoryFullAvg10', 'ioFullAvg10', 'plannerWorkers'] as const) {
        let extreme: number | null = null;
        let extremeAt = 0;
        for (const [index, sample] of history.entries()) {
            const value = sample.host?.[field];
            if (value == null) continue;
            if (extreme === null || (field === 'availableBytes' ? value < extreme : value > extreme)) {
                extreme = value;
                extremeAt = index;
            }
        }
        if (extreme !== null) selected.add(extremeAt);
    }
    const buckets = Math.floor((MAX_HISTORY_POINTS - selected.size) / 2);
    for (let bucket = 0; bucket < buckets; bucket++) {
        const start = Math.floor(bucket * history.length / buckets);
        const end = Math.floor((bucket + 1) * history.length / buckets);
        let rssAt = start;
        let cpuAt = start;
        for (let index = start + 1; index < end; index++) {
            if (totals[index]!.rss > totals[rssAt]!.rss) rssAt = index;
            if (totals[index]!.cpu > totals[cpuAt]!.cpu) cpuAt = index;
        }
        selected.add(rssAt);
        selected.add(cpuAt);
    }
    return [...selected].sort((a, b) => a - b).map(index => history[index]!);
}

// Fleet CPU uses one core as 100%. Host percentages use the whole machine.
// Allow the two integer counters per process and one host tick per core
// to round differently, but never allow CPU to exceed the non-stolen share.
export function validateCpu(rows: MonitorReading[], cores: number, host?: MonitorHost, hz = 100, skewMs = 0) {
    const measured = rows.filter(row => row.cpuPercent != null);
    const total = measured.reduce((sum, row) => sum + row.cpuPercent!, 0);
    const counters = host?.cpu;
    let reason: MonitorHost['cpuIssue'];
    if (cores && total > cores * 100) reason = 'capacity';
    else if (host) {
        if (!cores || !counters || !hz) reason = 'no-host';
        else {
            const { elapsedMs, readMs, totalTicks, busyPercent, stealPercent } = counters;
            const expected = cores * hz * elapsedMs / 1000;
            const tolerance = 100 * (2 * measured.length + cores) / totalTicks;
            if (elapsedMs < SAMPLE_INTERVAL_MS / 2 || readMs > 50 || skewMs > 50 ||
                Math.abs(totalTicks - expected) > Math.max(cores * 4, expected * 0.1)) reason = 'timing';
            else if (total > cores * (100 - stealPercent) + 1e-6) reason = 'steal';
            else if (total > cores * busyPercent + tolerance) reason = 'execution';
        }
    }
    if (host) {
        host.cores = cores;
        host.cpuIssue = reason ?? (measured.length !== rows.length || !rows.length ? 'partial' : undefined);
    }
    if (!reason) return;
    for (const row of measured) {
        row.rawCpuPercent = row.cpuPercent!;
        row.cpuPercent = null;
    }
}

type Spike = {
    metric: 'cpu' | 'sdk-cpu' | 'rss' | 'timing';
    value: number;
    before?: MonitorSample;
    peak: MonitorSample;
    after?: MonitorSample;
    covering: MonitorSample;
};

// Keep the highest reading per ten seconds, then four peaks per metric
// plus the most recent bucket. Workers publish after the measured work.
export function createSpikeRecorder() {
    let peaks: Spike[] = [];
    const recent: MonitorSample[] = [];
    function record(sample: MonitorSample) {
        const { processes, at } = sample;
        peaks = peaks.filter(item => item.peak.at >= at - RETENTION_MS);
        for (const item of peaks) {
            const age = at - item.peak.at;
            if (!item.after && age >= 5500 && age <= 8000) item.after = sample;
            if (age < 0 || age > 8000) continue;
            // Keep the first profile per worker whose window covers the peak.
            // Matching the process lifetime prevents attaching a replacement.
            for (const source of processes) {
                if (!source.workers) continue;
                const target = item.covering.processes.find(p => p.pid === source.pid && p.startedAt === source.startedAt);
                if (!target?.workers) continue;
                const h = source.sdkHost;
                if (h && h.measuredAt >= item.peak.at && h.measuredAt - h.intervalMs <= item.peak.at &&
                    (!target.sdkHost || target.sdkHost.measuredAt < item.peak.at)) target.sdkHost = h;
                const a = source.adapter;
                if (a && a.measuredAt >= item.peak.at && a.measuredAt - a.intervalMs <= item.peak.at &&
                    (!target.adapter || target.adapter.measuredAt < item.peak.at)) target.adapter = a;
                for (const worker of source.workers) {
                    const p = worker.profile;
                    const end = p?.measuredAt ?? p?.sampledAt;
                    if (!p || !end || end < item.peak.at || end - p.intervalMs > item.peak.at) continue;
                    if (!target.workers.some(w => w.bot === worker.bot && w.kind === worker.kind)) target.workers.push(worker);
                }
            }
        }
        while (recent.length && recent[0]!.at < at - 5500) recent.shift();
        const before = recent[0];
        recent.push(sample);
        if (recent.length > 13) recent.shift();
        if (!processes.length) return;
        function keep(metric: Spike['metric'], value: number) {
            if (!Number.isFinite(value)) return;
            const group = peaks.filter(p => p.metric === metric);
            const same = group.find(p => Math.floor(p.peak.at / 10000) === Math.floor(at / 10000));
            if (same && same.value >= value) return;
            const top = group.filter(p => p !== same).sort((a,b) => b.value - a.value).slice(0, 4);
            peaks = peaks.filter(p => p.metric !== metric);
            const covering = { at, processes: processes.filter(p => p.workers).map(p => ({ ...p, workers: [] })) };
            peaks.push(...top, { metric, value, before, peak: sample, covering });
        }
        const tasks = processes.filter(p => p.kind === 'task');
        if (tasks.length) keep('sdk-cpu', tasks.reduce((sum, row) => sum + (row.cpuPercent ?? NaN), 0));
        keep('cpu', processes.reduce((sum, row) => sum + (row.cpuPercent ?? NaN), 0));
        keep('rss', processes.reduce((sum, row) => sum + (row.rssBytes ?? NaN), 0));
        if (processes.some(row => row.rawCpuPercent != null || row.delayedMs != null)) {
            keep('timing', processes.reduce((sum, row) => sum + (row.rawCpuPercent ?? 0), 0));
        }
    }
    return { record, read: (cutoff: number) => peaks.filter(p => p.peak.at >= cutoff).sort((a,b) => b.peak.at - a.peak.at) };
}

export function createDashboardMonitor(getProcesses: () => MonitorProcess[], getPlannerWorkers = () => 0,
    onSample?: (sample: MonitorSample) => void) {
    let scheduling = hostAccounting();
    let unitsPromise: Promise<ProcUnits | null> | undefined;
    let running = false;
    let sampling = false;
    let generation = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let previous = new Map<string, ProcessBaseline>();
    const samples: MonitorSample[] = [];
    const spikes = createSpikeRecorder();
    let current: MonitorReading[] = [];

    async function sample() {
        const thisGeneration = generation;
        const at = Date.now();
        const monotonicAt = performance.now();
        const next = new Map<string, ProcessBaseline>();
        sampling = true;
        try {
            const units = await (unitsPromise ??= procUnits());
            const children = uniqueMonitorProcesses(getProcesses());
            let shortest = Infinity, longest = 0;
            const sampleProcess = (child: MonitorProcess, stat: TimedStat | null): MonitorReading => {
                const unavailable = { ...child, rssBytes: null, cpuPercent: null };
                if (!units) return unavailable;
                const key = JSON.stringify([child.pid, child.startedAt]);
                const baseline = previous.get(key);
                if (baseline && (!stat || baseline.startTicks !== stat.startTicks)) {
                    // Keep the original birth identity across disappearance or
                    // PID reuse, but restart CPU measurement after missing data.
                    next.set(key, { ...baseline, cpuTicks: null, monotonicAt });
                    return unavailable;
                }
                if (!stat) return unavailable;
                if (!baseline && units.bootAt !== null) {
                    const bornAt = units.bootAt + stat.startTicks * 1000 / units.clockTicks;
                    // btime is expressed in whole seconds; allow clock rounding
                    // and the short interval between spawn and recording it.
                    if (Math.abs(Date.parse(child.startedAt) - bornAt) > 3000) return unavailable;
                }
                const elapsed = baseline ? stat.measuredAt - baseline.monotonicAt : 0;
                if (baseline?.cpuTicks != null && stat.latency <= 50) {
                    shortest = Math.min(shortest, elapsed);
                    longest = Math.max(longest, elapsed);
                }
                const delta = baseline?.cpuTicks == null ? -1 : stat.cpuTicks - baseline.cpuTicks;
                next.set(key, { startTicks: stat.startTicks, cpuTicks: stat.latency > 50 ? null : stat.cpuTicks, monotonicAt: stat.measuredAt });
                return {
                    ...child,
                    rssBytes: stat.rssPages * units.pageBytes,
                    cpuPercent: elapsed > 0 && delta >= 0 && stat.latency <= 50 ? delta * 100_000 / (units.clockTicks * elapsed) : null,
                    ...(stat.latency > 50 && { delayedMs: stat.latency }),
                };
            };
            const seen = new Set(children.map(process => process.pid));
            const readings = children.map(async child => {
                const worker = child.nativeWorker;
                const [stat, workerStat] = await Promise.all([
                    units ? processStat(child.pid) : null,
                    units && worker && child.nativeWorkerHost && !seen.has(worker.pid) ? processStat(worker.pid) : null,
                ]);
                const reading = sampleProcess(child, stat);
                const readings = [reading];
                if (!worker || !child.nativeWorkerHost || !stat || reading.rssBytes === null || seen.has(worker.pid)) return readings;
                if (workerStat?.parentPid === child.pid && workerStat.startTicks >= stat.startTicks && !seen.has(worker.pid)) {
                    seen.add(worker.pid);
                    const workerReading = sampleProcess({
                        kind: 'client', bot: child.bot, groupName: child.groupName, bots: child.bots,
                        ...worker, implementation: 'native',
                    }, workerStat);
                    if (workerReading.rssBytes !== null) readings.push(workerReading);
                }
                return readings;
            });
            const [rows, host] = await Promise.all([Promise.all(readings), readMonitorHost(getPlannerWorkers(), scheduling)]);
            const processes = rows.flat();
            if (!running || thisGeneration !== generation) return;
            previous = next;
            const duration = host.cpu?.elapsedMs ?? 0;
            const skew = longest ? Math.max(Math.abs(shortest - duration), Math.abs(longest - duration)) : 0;
            validateCpu(processes, units?.cores ?? 0, host, units?.clockTicks, skew);
            spikes.record({ at, processes, host });
            // Worker heaps are included in RSS. Omit profiles from ordinary history.
            current = processes;
            samples.push({ at, processes: processes.map(({ workers, adapter, sdkHost, ...reading }) => reading), host });
            onSample?.(samples.at(-1)!);
            while (samples.length > MAX_SAMPLES || (samples[0] && samples[0].at < at - RETENTION_MS)) samples.shift();
        } catch (error) {
            console.error('[fleet-monitor] Could not sample resources.', error);
        } finally {
            sampling = false;
            if (running) {
                timer = setTimeout(() => void sample(), Math.max(0, SAMPLE_INTERVAL_MS - (performance.now() - monotonicAt)));
                timer.unref();
            }
        }
    }

    function start() {
        if (running) return;
        running = true;
        if (!sampling) void sample();
    }

    function stop() {
        running = false;
        generation++;
        scheduling = hostAccounting();
        clearTimeout(timer);
        previous = new Map();
    }

    function read(windowSeconds = 60, includeSpikes = false): MonitorSnapshot {
        const latest = samples.at(-1);
        const windowMs = Number.isFinite(windowSeconds) ? Math.min(RETENTION_MS, windowSeconds * 1000) : 60_000;
        const cutoff = Date.now() - windowMs;
        const history = windowMs > 0 ? samples.filter(point => point.at >= cutoff) : [];
        return {
            ...(includeSpikes && { spikes: spikes.read(cutoff) }),
            sampledAt: latest?.at ?? null,
            sampleIntervalMs: SAMPLE_INTERVAL_MS,
            processes: current,
            summary: summarizeMonitorHistory(history),
            history: downsampleMonitorHistory(history),
            downsampled: history.length > MAX_HISTORY_POINTS,
            host: latest?.host,
        };
    }

    return { start, stop, read, latest: () => samples.at(-1) };
}
