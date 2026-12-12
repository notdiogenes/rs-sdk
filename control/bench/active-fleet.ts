// Run from the repository root on Linux after building local game content.
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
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
const roles = ['walk', 'bank', 'cook', 'fish', 'fish', 'hero', 'hero', 'hero', 'hero'];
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
    last: undefined as Frame | undefined,
    calls: [] as { action: string; ok: boolean; ms: number }[],
}));
type Frame = { tick: number; items: string; x: number; z: number; bank: boolean; xp: number };
let measuring = false;
const monitor = createDashboardMonitor(() => pool.monitoredProcesses());
async function until(check: () => boolean | Promise<boolean>, label: string, ms = 60000) {
    const end = Date.now() + ms;
    while (!(await check())) {
        if (hosts.some((s) => s.exitCode !== null) || members.some((s) => s.exitCode !== null))
            throw Error('Child exited during ' + label);
        if (Date.now() > end) throw Error('Timeout during ' + label);
        await Bun.sleep(50);
    }
}
async function start(file: string, cwd: string, env: Record<string, string>, url: string) {
    const child = Bun.spawn([process.execPath, '--no-env-file', file], {
        cwd,
        stdout: 'ignore',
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
    for (const port of [17780, 8888, 43594]) {
        const probe = Bun.listen({ hostname: '127.0.0.1', port, socket: { data() {} } });
        probe.stop(true);
    }
    mkdirSync(join(root, 'server/engine/data/players'), { recursive: true });
    mkdirSync(saves);
    for (const [i, a] of accounts.entries()) {
        const [x, z] = positions[i]!;
        const id = a.role === 'cook' ? 383 : a.role === 'fish' ? 311 : 385;
        writeFileSync(
            join(saves, a.bot + '.sav'),
            createSaveData({
                position: { x: x!, z: z! },
                skills: { Fishing: 99, Cooking: 99, Thieving: 99, Hitpoints: 99 },
                inventory: Array.from({ length: a.role === 'cook' ? 26 : 1 }, () => ({ id, count: 1 })),
            }),
            { flag: 'wx' },
        );
    }
    await start(
        'src/app.ts',
        join(root, 'server/engine'),
        {
            NODE_PROFILE: profile,
            NODE_TICKRATE: '120',
            NODE_PORT: '43594',
            WEB_PORT: '8888',
            NODE_MEMBERS: 'true',
            NODE_RATELIMIT_DEVICE_LOGIN: '20',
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
                const v = msg as Frame & { ready?: boolean; action: string; ok: boolean; ms: number };
                if (v.ready) a.ready = true;
                if (v.action && measuring) a.calls.push(v);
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
        void new Response(task.stdout).arrayBuffer();
        void new Response(task.stderr).text().then((t) => {
            if (task.exitCode && task.exitCode !== 137) console.error(t.replaceAll(a.password, '***').slice(-700));
        });
    }
    await until(() => accounts.every((a) => a.ready && a.tick > 0), 'SDK readiness');
    monitor.start();
    await until(() => monitor.read(2).history.length >= 2, 'monitor baseline');
    for (const a of accounts) a.start = a.tick;
    measuring = true;
    const begin = Date.now();
    for (const task of tasks) task.send('begin');
    await until(() => accounts.every((a) => a.tick - a.start >= ticks), 'active game ticks', ticks * 500 + 20000);
    measuring = false;
    const snapshot = monitor.read(3600);
    if (snapshot.downsampled) throw Error('Use fewer ticks to keep all samples');
    const streams = snapshot.processes.flatMap((p) =>
        (p.workers ?? []).map((w) => ({
            role: accounts.find((a) => a.bot === w.bot)?.role,
            kind: p.kind,
            mode: w.delivery,
            patches: w.patches, resyncs: w.resyncs,
            heapMiB: w.heapBytes == null ? undefined : Math.round((w.heapBytes / 1048576) * 100) / 100,
        })),
    );
    if (
        process.env.RS_BENCH_REQUIRE_PATCH === '1' &&
        (streams.length !== 2 * accounts.length ||
            streams.some((s) => s.mode !== 'patch' || (embedded && (!s.patches || s.resyncs !== 0)) || (s.kind === 'task' && !s.heapMiB)))
    ) {
        throw Error('Missing stream or heap telemetry ' + JSON.stringify(streams));
    }
    const history = snapshot.history.filter((s) => s.at >= begin);
    const buckets: Record<string, unknown> = {};
    for (const name of ['adapter', 'rust', 'sdk', 'total']) {
        const sets = history.map((s) =>
            s.processes.filter(
                (p) =>
                    name === 'total' ||
                    (p.kind === 'task' ? 'sdk' : p.implementation === 'native' ? 'rust' : 'adapter') === name,
            ),
        );
        if (
            sets.some(
                (ps) =>
                    ps.length !== (name === 'total' ? 3 : 1) ||
                    ps.some((p) => p.cpuPercent == null || p.rssBytes == null),
            )
        )
            throw Error('Incomplete process sample: ' + name);
        buckets[name] = {
            cpu: stats(sets.map((ps) => ps.reduce((sum, p) => sum + p.cpuPercent!, 0))),
            rssMiB: stats(sets.map((ps) => ps.reduce((sum, p) => sum + p.rssBytes! / 1048576, 0))),
        };
    }
    const results = accounts.map((a) => ({
        role: a.role,
        ticks: a.tick - a.start,
        attempts: a.calls.length,
        success: a.calls.filter((c) => c.ok).length,
        steps: a.steps,
        inventoryChanges: a.changes,
        xp: a.earned,
        bank: a.bank,
    }));
    console.log(
        JSON.stringify({
            durationMs: Date.now() - begin,
            resources: buckets,
            streams,
            actionsMs: stats(accounts.flatMap((a) => a.calls.map((c) => c.ms))),
            results,
        }),
    );
    if (
        results.some((r) => !r.attempts) ||
        !accounts[0]!.steps ||
        !accounts[1]!.bank ||
        !accounts[1]!.changes ||
        !accounts[2]!.changes ||
        !results.some((r) => r.role === 'hero' && r.success && r.xp > 0) ||
        !results.some((r) => r.role === 'fish' && r.success && r.xp > 0)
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
