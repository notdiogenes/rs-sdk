import { readFile, readdir } from 'node:fs/promises';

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

export async function processUsage(pid: number, load = read) {
    const base = '/proc/' + pid;
    const status = await load(base + '/status');
    const memory = counters(status, ['VmRSS','RssAnon','RssFile','RssShmem','VmSwap','VmHWM']);
    if (!memory.VmRSS && !memory.VmSwap) return null;
    const name = /^Name:\s*([^\n]+)/m.exec(status)?.[1]?.trim().slice(0, 30) ?? '?';
    const group = /^0::.*\/([\w@.-]+\.service)(?:\/|$)/m.exec(await load(base + '/cgroup'))?.[1];
    const fair = counters(await load(base + '/smaps_rollup'), ['Pss','Pss_Anon','Pss_File','Pss_Shmem','SwapPss']);
    return { pid, name, group, rss: memory.VmRSS ?? 0, ...memory, ...fair };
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
        if (Object.keys(data).length) services.push({ name, ...data });
    }
    const vm = counters(await read('/proc/vmstat'), ['pswpin','pswpout','pgmajfault','oom_kill'], 1);
    return { sampledAt: Date.now(), host, vm, services, processes, truncated: pids.length > 1024 || groups.size > 64 };
}

export function memoryReport(sample = sampleMemory) {
    let last = 0;
    let pending: ReturnType<typeof sample> | undefined;
    return async (request: Request, authenticate: (request: Request) => Promise<unknown>) => {
        const reply = (data: unknown, status = 200) => Response.json(data, {
            status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
        });
        if (request.method !== 'GET') return reply({ error: 'Use GET.' }, 405);
        if (!await authenticate(request).catch(() => undefined)) return reply({ error: 'Sign in to Fleet Desk.' }, 401);
        if (new URL(request.url).search !== '?view=memory-report') return reply({ error: 'No options supported.' }, 400);
        if (!pending || Date.now() - last >= 5000) {
            last = Date.now();
            pending = sample();
        }
        try { return reply(await pending); }
        catch { return reply({ error: 'Memory counters unavailable.' }, 503); }
    };
}
