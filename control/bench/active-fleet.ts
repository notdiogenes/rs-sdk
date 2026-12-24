// Run from the repository root on Linux after building local game content.
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createSaveData } from '../../sdk/test/utils/save-generator';
import { readFleetGateway } from '../fleet-gateway';
import { createDashboardRuntimePools, type RuntimeProcess } from '../dashboard-runtime-pools';
import { createDashboardMonitor } from '../dashboard-monitor';

const root = resolve(import.meta.dir, '../..');
const ticks = Number(process.argv[2] ?? 100);
if (!Number.isSafeInteger(ticks) || ticks < 40 || ticks > 600) throw Error('Expected 40–600 ticks');
const durationSeconds = Number(process.env.RS_BENCH_SECONDS || 0);
if (!Number.isSafeInteger(durationSeconds) || durationSeconds < 0 || durationSeconds > 3600) throw Error('Expected 0–3600 benchmark seconds');
const warmupSeconds = durationSeconds ? Number(process.env.RS_BENCH_WARMUP_SECONDS ?? '60') : 0;
if (!Number.isSafeInteger(warmupSeconds) || warmupSeconds < 0 || warmupSeconds > 300) throw Error('Expected 0–300 warmup seconds');
const tickrate = Number(process.env.RS_BENCH_TICKRATE || 120);
if (!Number.isSafeInteger(tickrate) || tickrate < 120 || tickrate > 1000) throw Error('Expected 120–1000ms game ticks');
const rawSamplesPath = process.env.RS_BENCH_SAMPLES;
if (rawSamplesPath) writeFileSync(rawSamplesPath, '', { flag: 'wx' });
const tmp = mkdtempSync(join(tmpdir(), 'fleet-active-'));
const profile = 'bench' + randomBytes(8).toString('hex');
const saves = join(root, 'server/engine/data/players', profile);
const cacheDir = process.env.RS_LITE_CACHE_DIR || join(tmp, 'cache');
const pool = createDashboardRuntimePools({ nativeCacheDir: cacheDir, configDir: tmp });
const hosts: Bun.Subprocess[] = [];
const members: RuntimeProcess[] = [];
const tasks: RuntimeProcess[] = [];
const group = { name: 'Local', id: 'active', mode: 'client-and-task' as const, backend: 'rust' as const };
const embedded = process.env.RS_BENCH_FLEET_GATEWAY === '1';
const gatewayUrl = 'ws://127.0.0.1:17780';
const size = Number(process.env.RS_BENCH_SIZE ?? 9);
if (!Number.isSafeInteger(size) || size < 1 || size > 100) throw Error('Expected 1–100 bots');
const workload = process.env.RS_BENCH_WORKLOAD ?? 'mixed';
if (!['ardougne', 'mixed'].includes(workload)) throw Error('Expected ardougne or mixed');
const shared = process.env.RS_FLEET_SHARED_TASKS === '1';
const routeSocket = process.env.RS_BENCH_PATHFINDER === '1' ? 'bench:' + randomBytes(20).toString('hex') : undefined;
let planner: Bun.Subprocess | undefined;
const lineup = ['walk', 'bank', 'cook', 'fish', 'fish', 'hero', 'hero', 'hero', 'hero'];
const positions = [
    [3222, 3218],
    [2586, 3419],
    [2616, 3398],
    [2611, 3414],
    [2604, 3420],
    [2647, 3306],
    [2649, 3308],
    [2630, 3288],
    [2631, 3288],
];
const slots = Array.from({ length: size }, (_, i) => workload === 'ardougne' ? 5 + i % 4 : i % lineup.length);
const roles = slots.map(slot => lineup[slot]!);
const accounts = roles.map((role, i) => ({
    role,
    bot: 'af' + randomBytes(4).toString('hex') + i,
    password: randomBytes(10).toString('hex'),
    live: false,
    ready: false,
    tick: 0,
    start: 0,
    changes: 0,
    steps: 0,
    bank: false,
    earned: 0,
    completed: 0,
    last: undefined as Frame | undefined,
    calls: [] as { action: string; ok: boolean; ms: number }[],
}));
type Frame = { tick: number; items: string; x: number; z: number; bank: boolean; xp: number };
let measuring = false;
let startedAt = 0;
const monitor = createDashboardMonitor(() => pool.monitoredProcesses());
// Sample identical Linux counters on both revisions, without depending on the changed monitor's
// host-wide accounting or graph downsampling. Count each PID exactly once.
const clockTicks = Number(Bun.spawnSync(['getconf', 'CLK_TCK']).stdout.toString());
const pageBytes = Number(Bun.spawnSync(['getconf', 'PAGESIZE']).stdout.toString());
if (!(clockTicks > 0 && pageBytes > 0)) throw Error('Missing procfs units');
type Counters = { pid: number; birth: number; cpu: number; rssMiB: number };
type RawSample = { at: number; elapsedMs: number; rows: Record<string, { cpu: number; rssMiB: number }>; ticks: number[] };
const samples: RawSample[] = [];
let previous: { at: number; rows: Record<string, Counters> } | undefined;
let expectedSamples = 0;
function counters(pid: number): Counters {
    const line = readFileSync('/proc/' + pid + '/stat', 'utf8');
    const fields = line.slice(line.lastIndexOf(')') + 1).trim().split(/\s+/);
    if (fields[0] === 'Z' || fields[0] === 'X') throw Error('Exited benchmark PID ' + pid);
    return { pid, birth: Number(fields[19]), cpu: Number(fields[11]) + Number(fields[12]),
        rssMiB: Number(fields[21]) * pageBytes / 1048576 };
}
function takeSample() {
    const at = performance.now();
    const rows: Record<string, Counters> = {};
    for (const p of pool.monitoredProcesses()) {
        rows[p.kind === 'task' ? 'sdk' : 'adapter'] = counters(p.pid);
        if (p.nativeWorker) rows.rust = counters(p.nativeWorker.pid);
    }
    if (planner) rows.pathfinder = counters(planner.pid);
    const count = (shared ? 2 : 3) + Number(!!planner);
    if (!rows.adapter || !rows.rust || !!rows.sdk === shared ||
        Object.keys(rows).length !== count || new Set(Object.values(rows).map(r => r.pid)).size !== count)
        throw Error('Missing or duplicate fleet process');
    if (previous) {
        expectedSamples++;
        const elapsedMs = at - previous.at;
        const measured = Object.fromEntries(Object.entries(rows).map(([name, r]) => {
            const old = previous!.rows[name]!;
            if (r.pid !== old.pid || r.birth !== old.birth || r.cpu < old.cpu)
                throw Error('Benchmark process identity changed: ' + name);
            return [name, { cpu: (r.cpu - old.cpu) * 100000 / clockTicks / elapsedMs, rssMiB: r.rssMiB }];
        }));
        const sample = { at: Date.now(), elapsedMs, rows: measured, ticks: accounts.map(a => a.tick) };
        samples.push(sample);
        if (rawSamplesPath) appendFileSync(rawSamplesPath, JSON.stringify(sample) + '\n');
    }
    previous = { at, rows };
    return at;
}
async function drain(stream: ReadableStream<Uint8Array>) {
    const reader = stream.getReader();
    try { while (!(await reader.read()).done) {} } finally { reader.releaseLock(); }
}
async function until(check: () => boolean | Promise<boolean>, label: string, ms = 60000) {
    const end = performance.now() + ms;
    while (!(await check())) {
        if (hosts.some((s) => s.exitCode !== null) || members.some((s) => s.exitCode !== null))
            throw Error('Child exited during ' + label);
        if (performance.now() > end) throw Error('Timeout during ' + label);
        await Bun.sleep(50);
    }
}
async function start(file: string, cwd: string, env: Record<string, string>, url: string) {
    const child = Bun.spawn([process.execPath, '--no-env-file', file], {
        cwd,
        stdout: process.env.RS_BENCH_ENGINE_LOG === '1' ? 'inherit' : 'ignore',
        stderr: 'inherit',
        env: { ...process.env, ...env, LOGIN_SERVER: 'false', GATEWAY_PUBLIC_PORT: '0' },
    });
    hosts.push(child);
    await until(async () => {
        const r = await fetch(url, { signal: AbortSignal.timeout(1500) }).catch(() => null);
        await r?.body?.cancel();
        return child.exitCode === null && !!r?.ok;
    }, file);
}
function stats(values: number[]) {
    if (!values.length) throw Error('Missing resource or latency samples');
    values.sort((a, b) => a - b);
    const round = (x: number) => Math.round(x * 100) / 100;
    return {
        n: values.length,
        mean: round(values.reduce((a, b) => a + b, 0) / values.length),
        p95: round(values[Math.ceil(values.length * 0.95) - 1]!),
        max: round(values.at(-1)!),
    };
}
try {
    for (const port of [17780, 8888, 43594, ...(routeSocket ? [17781] : [])]) {
        const probe = Bun.listen({ hostname: '127.0.0.1', port, socket: { data() {} } });
        probe.stop(true);
    }
    mkdirSync(join(root, 'server/engine/data/players'), { recursive: true });
    mkdirSync(saves);
    for (const [i, a] of accounts.entries()) {
        const [x, z] = positions[slots[i]!]!;
        const id = a.role === 'cook' ? 383 : a.role === 'fish' ? 311 : 385;
        writeFileSync(
            join(saves, a.bot + '.sav'),
            createSaveData({
                position: { x: x!, z: z! },
                skills: { Attack: 99, Strength: 99, Defence: 99, Fishing: 99, Cooking: 99, Thieving: 99, Hitpoints: 99 },
                inventory: Array.from({ length: a.role === 'cook' || (durationSeconds && a.role === 'hero') ? 26 : 1 }, () => ({ id, count: 1 })),
                ...(durationSeconds && a.role === 'cook' && { bank: [{ id: 383, count: 10000 }] }),
                ...(durationSeconds && a.role === 'hero' && { bank: [{ id: 385, count: 10000 }] }),
            }),
            { flag: 'wx' },
        );
    }
    await start(
        'src/app.ts',
        join(root, 'server/engine'),
        {
            NODE_PROFILE: profile,
            NODE_TICKRATE: String(tickrate),
            NODE_PORT: '43594',
            WEB_PORT: '8888',
            NODE_MEMBERS: 'true',
            NODE_RATELIMIT_DEVICE_LOGIN: '200',
            NODE_RATELIMIT_ADDRESS_LOGIN: '200',
            GE_DATABASE: join(tmp, 'market.sqlite'),
            WEB_TRANSPORT_WORKER: 'false',
            BUILD_VERIFY: 'false',
            BUILD_LIVE_RELOAD: 'false',
        },
        'http://127.0.0.1:8888/api/version',
    );
    if (!embedded) await start(
        'server/gateway/gateway.ts',
        root,
        { AGENT_PORT: '17780', GATEWAY_HOSTNAME: '127.0.0.1' },
        'http://127.0.0.1:17780',
    );
    if (routeSocket) {
        planner = Bun.spawn([process.execPath, '--no-env-file', 'control/bench/route-server.ts'], {
            cwd: root, stdout: 'ignore', stderr: 'inherit', env: { ...process.env, RS_BENCH_ROUTE_TOKEN: routeSocket },
        });
        hosts.push(planner);
        await until(async () => {
            const resp = await fetch('http://127.0.0.1:17781/health', { headers: { authorization: routeSocket } }).catch(() => null);
            await resp?.body?.cancel();
            return !!resp?.ok;
        }, 'pathfinder');
    }
    for (const a of accounts) {
        const envFile = join(tmp, a.bot + '.env');
        const env = {
            BOT_USERNAME: a.bot,
            PASSWORD: a.password,
            SERVER: '127.0.0.1:8888',
            GATEWAY_URL: gatewayUrl,
            GATEWAY_DIRECT: 'false',
            SHOW_CHAT: 'false',
            RS_BENCH_ROLE: a.role,
            ...(routeSocket && { RS_PATHFINDING_SOCKET: routeSocket, RS_TOOLKIT_PLANNER_SOCKET: routeSocket }),
            RS_BENCH_DURATION: String(durationSeconds),
            RS_ACTIVITY_AUDIT: '1',
        };
        writeFileSync(
            envFile,
            Object.entries(env)
                .map(([k, v]) => k + '=' + v)
                .join('\n') + '\n',
            { mode: 0o600 },
        );
        members.push(
            pool.startLite(group, {
                bot: a.bot,
                envFile,
                gatewayDir: embedded ? tmp : undefined,
                cacheDir,
                receive(msg) {
                    const v = msg as { type: string; state?: { inGame: boolean } };
                    if (v.type === 'fleet-state' && v.state?.inGame) a.live = true;
                },
            }),
        );
        await until(() => a.live, 'Lite ' + a.role);
        if (embedded) {
            const local = readFleetGateway(tmp, a.bot, a.password);
            if (!local) throw Error('Missing private gateway');
            env.GATEWAY_URL = local.gatewayUrl;
            env.PASSWORD = local.password;
        }
        const task = pool.startSdk(group, {
            bot: a.bot,
            script: join(import.meta.dir, 'active-fleet-worker.ts'),
            cwd: root,
            env,
            receive(msg) {
                const v = msg as Frame & { ready?: boolean; action: string; ok: boolean; ms: number; startedAt: number };
                if (v.ready) a.ready = true;
                if (v.action && measuring && v.startedAt >= startedAt) {
                    a.calls.push(v);
                    if (v.ok) a.completed++;
                }
                if (!v.tick) return;
                if (measuring && a.last) {
                    a.changes += Number(a.last.items !== v.items);
                    a.steps += Number(a.last.x !== v.x || a.last.z !== v.z);
                    a.earned += v.xp - a.last.xp;
                    a.bank ||= v.bank;
                }
                a.last = v;
                a.tick = v.tick;
            },
        });
        members.push(task);
        tasks.push(task);
        void drain(task.stdout);
        void new Response(task.stderr).text().then((t) => {
            if (task.exitCode && task.exitCode !== 137) console.error(t.replaceAll(a.password, '***').slice(-700));
        });
    }
    await until(() => accounts.every((a) => a.ready && a.tick > 0), 'SDK readiness');
    monitor.start();
    await until(() => monitor.read(2).history.length >= 2, 'monitor baseline');
    for (const task of tasks) task.send('begin');
    if (warmupSeconds) {
        const warm = performance.now();
        console.error('Warming up active fleet for ' + warmupSeconds + ' seconds');
        await until(() => performance.now() - warm >= warmupSeconds * 1000, 'active fleet warmup', warmupSeconds * 1000 + 20000);
    }
    for (const a of accounts) a.start = a.tick;
    const began = takeSample();
    startedAt = Date.now();
    measuring = true;
    console.error('Measuring active fleet for ' + (durationSeconds || ticks) + (durationSeconds ? ' seconds' : ' ticks'));
    let lastSample = began, lastReport = began;
    await until(() => {
        const at = performance.now();
        if (at - lastSample >= 1000 && (!durationSeconds || at - began < durationSeconds * 1000 - 500)) { takeSample(); lastSample = at; }
        if (at - lastReport >= 60000) {
            console.error(JSON.stringify({ stage: 'measuring', seconds: Math.round((at - began) / 1000),
                ticks: accounts.map(a => a.tick - a.start), attempts: accounts.map(a => a.calls.length),
                success: accounts.map(a => a.completed), xp: accounts.map(a => a.earned), samples: samples.length }));
            lastReport = at;
        }
        return durationSeconds ? at - began >= durationSeconds * 1000
            : accounts.every((a) => a.tick - a.start >= ticks);
    }, 'active game measurement', durationSeconds ? durationSeconds * 1000 + 20000 : ticks * (tickrate + 100) + 20000);
    takeSample();
    const durationMs = samples.reduce((n, sample) => n + sample.elapsedMs, 0);
    measuring = false;
    const snapshot = monitor.read(3600);
    const streams = snapshot.processes.flatMap((p) =>
        (p.workers ?? []).map((w) => ({
            role: accounts.find((a) => a.bot === w.bot)?.role,
            kind: (w as { kind?: 'client' | 'task' }).kind ?? p.kind,
            mode: w.delivery,
            localFrames: (w as { localFrames?: number }).localFrames,
            patches: w.patches, resyncs: w.resyncs,
            heapMiB: w.heapBytes == null ? undefined : Math.round((w.heapBytes / 1048576) * 100) / 100,
        })),
    );
    if (
        process.env.RS_BENCH_REQUIRE_PATCH === '1' &&
        (streams.length !== 2 * accounts.length ||
            streams.some((s) => s.mode !== 'patch' || (embedded && (!s.patches || s.resyncs !== 0)) || (s.kind === 'task' && (shared ? !s.localFrames : !s.heapMiB))))
    ) {
        throw Error('Missing stream or heap telemetry ' + JSON.stringify(streams));
    }
    if (!samples.length || samples.length !== expectedSamples || samples.some(s => s.elapsedMs > 5000)) throw Error('Incomplete or delayed counter samples');
    const buckets: Record<string, unknown> = {};
    for (const name of [...Object.keys(samples[0]!.rows), 'total']) {
        const sets = samples.map(s => name === 'total' ? Object.values(s.rows) : [s.rows[name]!]);
        const cpu = sets.map(ps => ps.reduce((sum, p) => sum + p.cpu, 0));
        const rss = sets.map(ps => ps.reduce((sum, p) => sum + p.rssMiB, 0));
        const duration = samples.reduce((n, s) => n + s.elapsedMs, 0);
        buckets[name] = {
            cpu: { ...stats([...cpu]), timeWeightedMean: Math.round(cpu.reduce((n,v,i) => n + v * samples[i]!.elapsedMs, 0) / duration * 100) / 100 },
            rssMiB: stats(rss),
        };
    }
    const results = accounts.map((a) => ({
        role: a.role,
        ticks: a.tick - a.start,
        attempts: a.calls.length,
        actions: Object.fromEntries([...new Set(a.calls.map(c => c.action))].map(name => {
            const calls = a.calls.filter(c => c.action === name);
            return [name, { count: calls.length, success: calls.filter(c => c.ok).length }];
        })),
        success: a.calls.filter((c) => c.ok).length,
        steps: a.steps,
        inventoryChanges: a.changes,
        xp: a.earned,
        bank: a.bank,
    }));
    console.log(
        JSON.stringify({
            startedAt, durationMs: Math.round(durationMs), size, workload, shared, sharedPathfinder: !!planner,
            sampleCount: samples.length,
            maxSampleGapMs: Math.round(Math.max(...samples.map(s => s.elapsedMs))),
            warmupSeconds,
            tickrate,
            requestedSeconds: durationSeconds,
            resources: buckets,
            streams,
            actionsMs: stats(accounts.flatMap((a) => a.calls.map((c) => c.ms))),
            results,
        }),
    );
    if (
        (durationSeconds >= 1800 && results.some(r => !r.success ||
            (['hero', 'fish', 'cook'].includes(r.role) && r.xp <= 0))) ||
        results.some((r) => !r.attempts || (durationSeconds && r.ticks < durationSeconds * 1000 / tickrate * 0.85)) ||
        results.some(r => (r.role === 'walk' && !r.steps) || (r.role === 'bank' && (!r.bank || !r.inventoryChanges)) ||
            (r.role === 'cook' && !r.inventoryChanges)) ||
        ['hero', 'fish'].some(role => roles.includes(role) && !results.some(r => r.role === role && r.success && r.xp > 0))
    )
        throw Error('Incomplete active workload');
} finally {
    monitor.stop();
    for (const m of members) m.kill('SIGKILL');
    await Promise.race([Promise.all(members.map((m) => m.exited)), Bun.sleep(3000)]);
    // The pool keeps hosts idle for 30 seconds after the last member exits.
    for (const host of pool.monitoredProcesses()) {
        try {
            process.kill(host.pid, 'SIGTERM');
        } catch {}
    }
    for (const h of hosts) h.kill();
    await Promise.all(hosts.map((h) => h.exited));
    if (existsSync(saves)) rmSync(saves, { recursive: true, force: true });
    rmSync(tmp, { recursive: true, force: true });
}
