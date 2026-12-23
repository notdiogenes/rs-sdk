import { readFileSync } from 'node:fs';
import { hostMemory } from '../sdk/planner-memory';

// One thread owns one isolated SDK worker. Never substitute process.cpuUsage()
// here because that would charge all the other tasks to the current bot.
export function threadMillis() {
    try {
        if (process.platform !== 'linux') return;
        const raw = readFileSync('/proc/thread-self/schedstat', 'utf8');
        const ns = Number(raw.split(' ', 1)[0]);
        if (Number.isFinite(ns) && ns > 0) return ns / 1e6;
    } catch { /* Missing thread accounting is displayed as unavailable. */ }
}

export const sdkCounters = ['parseMs', 'patchMs', 'listenersMs', 'dispatchMs', 'auditMs', 'postMs',
    'frames', 'dispatches', 'auditLines', 'auditBatches'] as const;
export type SdkStages = Record<typeof sdkCounters[number], number>;
function counters(): SdkStages {
    return { parseMs: 0, patchMs: 0, listenersMs: 0, dispatchMs: 0, auditMs: 0, postMs: 0,
        frames: 0, dispatches: 0, auditLines: 0, auditBatches: 0 };
}

export type WorkerProfile = {
    sdkStages: SdkStages;
    cpuPercent?: number; cpuMsPerTick?: number; ticks: number; operations: number; intervalMs: number;
    activity: string; heapMode: 'small' | 'default';
    operation?: string; operationCpuMs?: number;
};

export function workerProfile(activity: string, heapMode: WorkerProfile['heapMode'],
    cpu = threadMillis, now = () => performance.now()) {
    let start = now(), prior = cpu(), ticks = 0, operations = 0;
    let stages = counters();
    let lastTick: number | undefined;
    let op: { name: string; cpu: number | undefined } | undefined;
    let lastOp: string | undefined, lastCost: number | undefined;
    function observe(kind: string, value: string | number) {
        if (typeof value === 'number' && Object.hasOwn(stages, kind) && Number.isFinite(value) && value >= 0) {
            stages[kind as keyof SdkStages] += value;
            return;
        }
        if (kind === 'tick' && typeof value === 'number' && value !== lastTick) {
            lastTick = value;
            ticks++;
        }
        if (kind === 'intent' && typeof value === 'string') {
            operations++;
            if (!op) op = { name: value, cpu: cpu() };
        }
        if (kind === 'result' && value === op?.name && op) {
            const end = cpu();
            const cost = end != null && op.cpu != null && end >= op.cpu ? end - op.cpu : undefined;
            if (cost != null && (lastCost == null || cost > lastCost)) {
                lastOp = op.name;
                lastCost = cost;
            }
            op = undefined;
        }
    }
    function sample(): WorkerProfile {
        const current = cpu(), end = now(), intervalMs = end - start;
        const used = prior != null && current != null && current >= prior ? current - prior : undefined;
        const out = { sdkStages: stages, activity, heapMode, intervalMs, ticks, operations,
            cpuPercent: used != null && intervalMs > 0 ? 100 * used / intervalMs : undefined,
            cpuMsPerTick: used != null && ticks ? used / ticks : undefined,
            operation: lastOp, operationCpuMs: lastCost };
        stages = counters();
        start = end; prior = current; ticks = operations = 0;
        lastCost = lastOp = undefined;
        return out;
    }
    return { observe, sample };
}

// A small, bounded comparison group. Keep the low-memory setting on
// constrained hosts, after two larger heaps, or when memory is unknown.
export function useSmallHeap(mode: string | undefined, defaults: number, available?: number) {
    return mode !== 'paired' || defaults >= 2 || (available ?? hostMemory()?.available ?? 0) < 704 * 1024 ** 2;
}
