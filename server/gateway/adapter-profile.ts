// One counter set per embedded gateway process. Never retain payloads or names.
import { readFileSync } from 'node:fs';

function empty() {
    return { frames: 0, nativeChars: 0, parseMs: 0, rowFrames: 0, reused: 0, changed: 0,
        rosterFull: 0, rosterDelta: 0, ipcMs: 0, sdkFrames: 0, sdkChars: 0,
        sdkRows: 0, stringifyMs: 0, sendMs: 0, maxLagMs: 0 };
}
export let adapter: ReturnType<typeof empty> | undefined;
export type AdapterSample = ReturnType<typeof empty> & {
    measuredAt: number; intervalMs: number; heapBytes: number; externalBytes: number;
    rssBytes: number; heapChange: number; cpuMs: number; mainMs?: number;
};

function mainTime(): number | undefined {
    if (process.platform !== 'linux') return;
    try {
        const ms = Number(readFileSync('/proc/thread-self/schedstat', 'utf8').split(' ')[0]) / 1e6;
        if (Number.isFinite(ms)) return ms;
    } catch { /* schedstat is optional */ }
}

export function startAdapterProfile(report: (profile: AdapterSample) => void) {
    adapter = empty();
    let cpu = process.cpuUsage(), main = mainTime(), heap = process.memoryUsage().heapUsed;
    let start = performance.now(), last = start;
    const timer = setInterval(() => {
        const now = performance.now();
        const counters = adapter!;
        counters.maxLagMs = Math.max(counters.maxLagMs, now - last - 100);
        last = now;
        if (now - start < 490) return;
        const next = process.cpuUsage(), thread = mainTime(), mem = process.memoryUsage();
        report({ ...counters, measuredAt: Date.now(), intervalMs: now - start,
            heapBytes: mem.heapUsed, heapChange: mem.heapUsed - heap, externalBytes: mem.external,
            rssBytes: mem.rss, cpuMs: (next.system + next.user - cpu.system - cpu.user) / 1000,
            ...(thread !== undefined && main !== undefined && thread >= main && { mainMs: thread - main }) });
        cpu = next;
        main = thread;
        start = now;
        heap = mem.heapUsed;
        adapter = empty();
    }, 100);
    timer.unref();
    return () => { clearInterval(timer); adapter = undefined; };
}
