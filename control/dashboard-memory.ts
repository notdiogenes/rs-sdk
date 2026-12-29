import { readFile, readdir, readlink } from 'node:fs/promises';

import { createRequire } from 'node:module';
import { parseProcStat } from './dashboard-monitor.ts';

const read = (path: string) => readFile(path, 'utf8').catch(() => '');
const slice = '/sys/fs/cgroup/system.slice';

// /proc reports KiB, cgroup v2 memory.stat reports bytes.
export function counters(raw: string, fields: string[], unit = 1024) {
    const values: Record<string, number> = {};
    for (const line of raw.split('\n')) {
        const match = /^([a-zA-Z_()]+):?\s+(\d+)(?:\s+kB)?$/.exec(line);
        if (match && fields.includes(match[1]!)) values[match[1]!] = Number(match[2]) * unit;
    }
    return values;
}

const hostFields = ['MemTotal','MemFree','MemAvailable','Buffers','Cached','SwapCached','SwapTotal','SwapFree',
    'AnonPages','Mapped','Shmem','Slab','SReclaimable','SUnreclaim','KernelStack','PageTables','Dirty','Writeback',
    'Active(file)','Inactive(file)','Active(anon)','Inactive(anon)','Unevictable','Zswap','Zswapped'];

// Cumulative host ticks use the same units as process ticks. Subtract two
// reports and match (pid, startTicks) to handle exits and PID reuse.
export function cpuCounters(raw: string) {
    const fields = /^cpu[ \t]+(.+)$/m.exec(raw)?.[1]?.trim().split(/\s+/, 8).map(Number);
    if (fields?.length !== 8 || !fields.every(n => Number.isSafeInteger(n) && n >= 0)) return undefined;
    const cores = (raw.match(/^cpu\d+ /gm) ?? []).length;
    if (!cores) return undefined;
    const totalTicks = fields.reduce((sum, n) => sum + n, 0);
    return { cores, totalTicks, busyTicks: totalTicks - fields[3]! - fields[4]! - fields[7]!, stealTicks: fields[7]! };
}

export async function processUsage(pid: number, load = read) {
    const base = '/proc/' + pid;
    const status = await load(base + '/status');
    const memory = counters(status, ['VmRSS','RssAnon','RssFile','RssShmem','VmSwap','VmHWM']);
    if (!memory.VmRSS && !memory.VmSwap) return null;
    const name = /^Name:\s*([^\n]+)/m.exec(status)?.[1]?.trim().slice(0, 30) ?? '?';
    const group = /^0::.*\/([\w@.-]+\.service)(?:\/|$)/m.exec(await load(base + '/cgroup'))?.[1];
    const fair = counters(await load(base + '/smaps_rollup'), ['Pss','Pss_Anon','Pss_File','Pss_Shmem','SwapPss']);
    const stat = parseProcStat(await load(base + '/stat'));
    const cpu = stat && { parentPid: stat.parentPid, startTicks: stat.startTicks, cpuTicks: stat.cpuTicks };
    return { pid, name, group, ...cpu, rss: memory.VmRSS ?? 0, ...memory, ...fair };
}

// Report counts only, never paths, arguments, source text or heap contents.
export function policyCount(names: string[]) {
    return names.filter(name => /\/\.fleet-policy-[^/]+\/policy\.mjs$/.test(name)).length;
}

export async function supervisorMemory() {
    const { rss, heapTotal, heapUsed, external } = process.memoryUsage();
    const bytes: Record<string, number> = { rss, heapTotal, heapUsed, external };
    const counts: Record<string, number> = { pid: process.pid, uptimeSeconds: Math.floor(process.uptime()) };
    try {
        counts.policyModules = policyCount(Object.keys(createRequire(import.meta.url).cache));
    } catch { /* The module registry is runtime-dependent. */ }
    try {
        const jsc = await import('bun:jsc');
        const stats = jsc.heapStats();
        bytes.heapCapacity = stats.heapCapacity;
        bytes.heapSize = stats.heapSize;
        bytes.extraMemory = stats.extraMemorySize;
        counts.jsObjects = stats.objectCount;
        bytes.allocatorCommit = jsc.memoryUsage().currentCommit;
    } catch { /* Node tests and older runtimes lack these counters. */ }
    const fds = await readdir('/proc/self/fd').catch(() => []);
    if (fds.length) {
        counts.openDescriptors = fds.length;
        counts.sqliteFiles = 0;
        counts.metricsFiles = 0;
        counts.writeAheadLogs = 0;
        counts.descriptorsChecked = Math.min(4096, fds.length);
        for (let i = 0; i < counts.descriptorsChecked; i += 32) {
            const names = await Promise.all(fds.slice(i,i+32).map(fd => readlink('/proc/self/fd/' + fd).catch(() => '')));
            for (const name of names) {
                if (name.endsWith('.sqlite')) counts.sqliteFiles++;
                if (name.endsWith('/lightsail-metrics.sqlite')) counts.metricsFiles++;
                if (name.endsWith('.sqlite-wal')) counts.writeAheadLogs++;
            }
        }
    }
    return { bytes, counts };
}

async function sampleMemory() {
    const host = counters(await read('/proc/meminfo'), hostFields);
    if (!host.MemTotal) throw Error('Memory counters unavailable');
    const pids = (await readdir('/proc')).filter(name => /^\d+$/.test(name)).map(Number);
    const processes = [];
    // Bound parallel filesystem work and avoid sampling on the 500 ms Monitor loop.
    for (let i = 0; i < Math.min(pids.length, 1024); i += 8) {
        const rows = await Promise.all(pids.slice(i, i + 8).map(pid => processUsage(pid)));
        for (const row of rows) if (row) processes.push(row);
    }
    processes.sort((a,b) => b.rss - a.rss);
    const groups = new Set(processes.map(p => p.group).filter((g): g is string => !!g));
    const services = [];
    for (const name of [...groups].slice(0, 64)) {
        const data = counters(await read(slice + '/' + name + '/memory.stat'),
            ['anon','file','shmem','kernel','slab_reclaimable','slab_unreclaimable','inactive_file','pagetables'], 1);
        const cpu = counters(await read(slice + '/' + name + '/cpu.stat'), ['usage_usec'], 1);
        if (Object.keys(data).length || Object.keys(cpu).length) services.push({ name, ...data, ...cpu });
    }
    const vm = counters(await read('/proc/vmstat'), ['pswpin','pswpout','pgmajfault','oom_kill'], 1);
    const cpu = cpuCounters(await read('/proc/stat'));
    return { sampledAt: Date.now(), ...(cpu && { cpu }), host, vm, services, processes, truncated: pids.length > 1024 || groups.size > 64 };
}

export function memoryReport(sample = sampleMemory) {
    let last = 0;
    let supervisor: ReturnType<typeof supervisorMemory> | undefined;
    let measured = 0;
    let pending: ReturnType<typeof sample> | undefined;
    return async (request: Request, authenticate: (request: Request) => Promise<unknown>) => {
        const reply = (data: unknown, status = 200) => Response.json(data, {
            status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
        });
        if (request.method !== 'GET') return reply({ error: 'Use GET.' }, 405);
        if (!await authenticate(request).catch(() => undefined)) return reply({ error: 'Sign in to Fleet Desk.' }, 401);
        if (new URL(request.url).search === '?view=supervisor-memory') {
            if (!supervisor || Date.now() - measured >= 10_000) {
                measured = Date.now();
                supervisor = supervisorMemory();
            }
            try { return reply({ sampledAt: measured, ...await supervisor }); }
            catch { return reply({ error: 'Supervisor memory unavailable.' }, 503); }
        }
        if (new URL(request.url).search !== '?view=memory-report') return reply({ error: 'No options supported.' }, 400);
        if (!pending || Date.now() - last >= 5000) {
            last = Date.now();
            pending = sample();
        }
        try { return reply(await pending); }
        catch { return reply({ error: 'Memory counters unavailable.' }, 503); }
    };
}
