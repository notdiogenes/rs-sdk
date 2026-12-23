import { heapStats } from 'bun:jsc';
import { readFileSync } from 'node:fs';
import { threadMillis } from './runtime-profile';

export type SdkHostSample = {
    measuredAt: number; intervalMs: number; workers: number; cpuMs: number; mainMs?: number;
    memoryAt?: number; anonymousBytes?: number; pssBytes?: number; privateDirtyBytes?: number;
    allocatedBytes?: number; committedBytes?: number;
};

function memory() {
    const fields: Partial<SdkHostSample> = { memoryAt: Date.now() };
    try {
        const maps = readFileSync('/proc/self/smaps_rollup', 'utf8');
        const bytes = (key: string) => {
            const n = maps.match(new RegExp('^' + key + ':\\s+(\\d+) kB', 'm'));
            return n ? Number(n[1]) * 1024 : undefined;
        };
        fields.anonymousBytes = bytes('Anonymous');
        fields.pssBytes = bytes('Pss');
        fields.privateDirtyBytes = bytes('Private_Dirty');
    } catch { /* Linux-only, optional. */ }
    try {
        const allocator = (heapStats() as { mimalloc?: { allocated?: { current: number }; committed?: { current: number } } }).mimalloc;
        fields.allocatedBytes = allocator?.allocated?.current;
        fields.committedBytes = allocator?.committed?.current;
    } catch { /* Allocator statistics depend on Bun version. */ }
    return fields;
}

export function sdkHostSampler() {
    let at = performance.now(), prior = process.cpuUsage(), main = threadMillis();
    let mem: Partial<SdkHostSample> = {}, next = at + 1500;
    return (workers: number): SdkHostSample => {
        const end = performance.now(), current = process.cpuUsage(), thread = threadMillis();
        if (workers && end >= next) {
            next = end + 30_000;
            mem = memory();
        }
        const sample = { ...mem, workers, measuredAt: Date.now(), intervalMs: end - at,
            cpuMs: (current.user - prior.user + current.system - prior.system) / 1000,
            ...(thread != null && main != null && thread >= main && { mainMs: thread - main }) };
        at = end; prior = current; main = thread;
        return sample;
    };
}
