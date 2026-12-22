import { readFile, statfs } from 'node:fs/promises';

export type MonitorWorker = {
    bot: string;
    delivery?: 'full' | 'patch' | 'pending';
    patches?: number;
    resyncs?: number;
    heapBytes?: number;
    profile?: { cpuPercent: number; cpuMsPerTick?: number; ticks: number; intervalMs: number;
        sampledAt?: number; packets?: number; readAttempts?: number; skippedReads?: number; stateCpuMs?: number; peakStateMs?: number; peakStateTick?: number;
        operations?: number; operation?: string; operationCpuMs?: number; heapMode?: 'small' | 'default'; activity?: string };
};

export type MonitorProcess = {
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

// The first eight counters include steal and exclude guest fields already
// counted in user/nice. Treat missing or reset counters as unknown.
export function hostScheduling() {
    let previous: number[] | undefined;
    return (stat: string) => {
        const fields = /^cpu[ \t]+(.+)$/m.exec(stat)?.[1]?.trim().split(/\s+/, 8).map(Number);
        const before = previous;
        if (fields?.length !== 8 || fields.some(n => !Number.isSafeInteger(n) || n < 0)) {
            previous = undefined;
            return null;
        }
        previous = fields;
        if (!before) return null;
        const deltas = fields.map((n, i) => n - before[i]!);
        if (deltas.some(n => n < 0)) return null;
        const total = deltas.reduce((a, b) => a + b, 0);
        return total ? 100 * deltas[7]! / total : null;
    };
}

async function readMonitorHost(plannerWorkers: number, scheduling: ReturnType<typeof hostScheduling>): Promise<MonitorHost> {
    if (process.platform !== 'linux') return parseMonitorHost('', '', '', plannerWorkers);
    const read = (path: string) => readFile(path, 'utf8').catch(() => '');
    const [meminfo, memoryPressure, ioPressure, stat] = await Promise.all([
        read('/proc/meminfo'), read('/proc/pressure/memory'), read('/proc/pressure/io'), read('/proc/stat'),
    ]);
    return { ...parseMonitorHost(meminfo, memoryPressure, ioPressure, plannerWorkers), stealPercent: scheduling(stat) };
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
    const rows = new Map<string, ReturnType<typeof bucket> & { pid: number; startedAt: string }>();
    for (const sample of history) {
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
        if (Number.isFinite(cpu)) fleet.cpuPercent.push(cpu);
        if (Number.isFinite(rss)) fleet.rssBytes.push(rss);
    }
    const summarize = (b: ReturnType<typeof bucket>) => ({
        cpuPercent: distribution(b.cpuPercent), rssBytes: distribution(b.rssBytes),
    });
    return {
        samples: history.length, from: history[0]?.at ?? null, to: history.at(-1)?.at ?? null,
        fleet: summarize(fleet),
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

// Preserve the raw numbers for investigation, but exclude impossible fleet
// totals from the CPU distribution. RSS is independent of counter timing.
export function validateCpu(rows: MonitorReading[], cores: number) {
    if (!cores || rows.reduce((sum, row) => sum + (row.cpuPercent ?? 0), 0) <= cores * 100) return;
    for (const row of rows) {
        if (row.cpuPercent == null) continue;
        row.rawCpuPercent = row.cpuPercent;
        row.cpuPercent = null;
    }
}

type Spike = {
    metric: 'cpu' | 'rss' | 'timing';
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
                for (const worker of source.workers) {
                    const p = worker.profile;
                    if (!p?.sampledAt || p.sampledAt < item.peak.at || p.sampledAt - p.intervalMs > item.peak.at) continue;
                    if (!target.workers.some(w => w.bot === worker.bot)) target.workers.push(worker);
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
    let scheduling = hostScheduling();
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
                const stat = units ? await processStat(child.pid) : null;
                const reading = sampleProcess(child, stat);
                const readings = [reading];
                const worker = child.nativeWorker;
                if (!worker || !child.nativeWorkerHost || !stat || reading.rssBytes === null || seen.has(worker.pid)) return readings;
                const workerStat = await processStat(worker.pid);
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
            validateCpu(processes, units?.cores ?? 0);
            spikes.record({ at, processes, host });
            // Worker heaps are included in RSS. Omit profiles from ordinary history.
            current = processes;
            samples.push({ at, processes: processes.map(({ workers, ...reading }) => reading), host });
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
        scheduling = hostScheduling();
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
