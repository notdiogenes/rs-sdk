// Exercise real Fleet Desk pool processes against a running loopback RS289 engine.
// bun server/lite-rust/integration/pool-canary.ts bun|rust 1|8 [--task] [--template] [--recovery] [--rollback]
import { mkdtemp, writeFile, rm, readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes, createHash } from 'node:crypto';
import { BotSDK } from '../../../sdk/index';
import { createDashboardRuntimePools, type RuntimeProcess } from '../../../control/dashboard-runtime-pools';
import type { BotWorldState } from '../../../sdk/types';

const backend = process.argv[2];
const count = Number(process.argv[3]);
if ((backend !== 'rust' && backend !== 'bun') || ![1, 8, 9].includes(count)) throw Error('Use bun|rust and 1|8|9');
const root = resolve(import.meta.dir, '../../..');
const tmp = await mkdtemp(join(tmpdir(), 'lite-canary-'));
const gatewayPort = 17780;
const gatewayUrl = 'ws://127.0.0.1:' + gatewayPort;
const origin = 'http://127.0.0.1:' + gatewayPort;
const game = '127.0.0.1:8888';
const cacheDir = process.env.RS_LITE_CACHE_DIR || join(tmp, 'cache');
const pool = createDashboardRuntimePools({ nativeCacheDir: cacheDir });
const sessions: RuntimeProcess[] = [];
const accounts = Array.from({ length: count }, (_, i) => ({
    name: 'lc' + randomBytes(4).toString('hex') + i,
    password: randomBytes(10).toString('hex'),
}));
const report: Record<string, unknown> = { backend, count, game, completed: false };
const owned = new Set<number>();
const frames = new Map<string, number>();
let gateway: Bun.Subprocess | undefined;

async function until<T>(label: string, test: () => Promise<T | undefined>, ms = 30000): Promise<T> {
    const end = Date.now() + ms;
    while (Date.now() < end) {
        if (sessions.some(s => s.exitCode !== null)) throw Error('Pool exited while waiting for ' + label);
        const result = await test();
        if (result !== undefined) return result;
        await Bun.sleep(70);
    }
    throw Error('Timed out waiting for ' + label);
}
async function startGateway() {
    gateway = Bun.spawn([process.execPath, 'server/gateway/gateway.ts'], { cwd: root, stdout: 'ignore', stderr: 'inherit',
        env: { ...process.env, AGENT_PORT: String(gatewayPort), GATEWAY_HOSTNAME: '127.0.0.1', LOGIN_SERVER: 'false' } });
    await until('local gateway', async () => {
        if (gateway?.exitCode != null) throw Error('Gateway startup failed');
        return (await fetch(origin).catch(() => null))?.ok || undefined;
    });
}
async function fetchState(index: number): Promise<BotWorldState | undefined> {
    const a = accounts[index]!;
    const response = await fetch(origin + '/state/' + a.name + '?password=' + a.password).catch(() => null);
    if (!response?.ok) return;
    const { state, stateAge } = await response.json() as { state?: BotWorldState; stateAge: number };
    if (state?.inGame && state.player && stateAge < 2500) return state;
}
async function sample(poolPid: number) {
    // PPid in /proc/PID/stat includes processes created by the adapter's helper threads.
    const stats = new Map<number, { ppid: number; cpuTicks: number; comm: string }>();
    for (const entry of await readdir('/proc')) {
        if (!/^\d+$/.test(entry)) continue;
        const line = await readFile('/proc/' + entry + '/stat', 'utf8').catch(() => '');
        if (!line) continue;
        const end = line.lastIndexOf(') ');
        const fields = line.slice(end + 2).split(' ');
        stats.set(+entry, { ppid: Number(fields[1]), cpuTicks: Number(fields[11]) + Number(fields[12]),
            comm: line.slice(line.indexOf('(') + 1, end) });
    }
    if (!stats.has(poolPid)) throw Error('Missing client process');
    const tree = [poolPid];
    for (const parent of tree) for (const [pid, s] of stats) if (s.ppid === parent) tree.push(pid);
    const rows = await Promise.all(tree.map(async pid => {
        const { comm, cpuTicks } = stats.get(pid)!;
        const status = await readFile('/proc/' + pid + '/status', 'utf8');
        return { pid, comm, rssKiB: Number(/^VmRSS:\s+(\d+)/m.exec(status)![1]), cpuTicks };
    }));
    if (backend === 'rust' && !rows.some(row => row.comm.startsWith('lite-client-rus'))) {
        throw Error('Rust worker missing from client process tree');
    }
    return rows;
}
function launch(index: number, selected: 'bun' | 'rust') {
    const account = accounts[index]!;
    const group = { id: 'canary', name: 'Compatibility', mode: 'client' as const, backend: selected };
    const session = pool.startLite(group, { bot: account.name, envFile: join(tmp, account.name + '.env'), cacheDir,
        receive(message) {
            const frame = message as { type?: string; state?: { tick: number; inGame: boolean } };
            if (frame.type === 'fleet-state' && frame.state?.inGame) frames.set(account.name, frame.state.tick);
        } });
    owned.add(session.pid);
    return session;
}
async function runStock(script: string, args: string[], timeout: number) {
    const a = accounts[0]!;
    const child = Bun.spawn([process.execPath, script, ...args], { cwd: root, stdout: 'pipe', stderr: 'pipe',
        env: { ...process.env, BOT_USERNAME: a.name, PASSWORD: a.password, SERVER: game, GATEWAY_URL: gatewayUrl, GATEWAY_DIRECT: 'false', SHOW_CHAT: 'false' } });
    const timer = setTimeout(() => child.kill('SIGKILL'), timeout);
    try {
        const [code, out, err] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()]);
        if (code !== 0) throw Error(script + ' exited ' + code + ': ' + (out + err).replaceAll(a.password, '[redacted]').slice(-1800));
        return out;
    } finally { clearTimeout(timer); }
}

try {
    await startGateway();
    for (const [i, a] of accounts.entries()) {
        const file = join(tmp, a.name + '.env');
        await writeFile(file, `BOT_USERNAME=${a.name}\nPASSWORD=${a.password}\nSERVER=${game}\nGATEWAY_URL=${gatewayUrl}\n`, { mode: 0o600 });
        sessions.push(launch(i, backend));
        await until('first state for account ' + i, () => fetchState(i), 65000);
    }
    const pid = sessions[0]!.pid;
    const cli = JSON.parse(await runStock('sdk/cli.ts', [accounts[0]!.name, 'state', '--json'], 15000));
    if (!cli.player || !cli.skills?.length || !cli.nearbyLocs?.length) throw Error('Missing playable SDK state');
    report.cli = { keys: Object.keys(cli).sort(), skills: cli.skills.length, nearbyLocs: cli.nearbyLocs.length };
    const initial = await Promise.all(accounts.map((_, i) => until('initial frame', () => fetchState(i))));
    const before = await sample(pid);
    const executable = before.find(p => p.comm.startsWith('lite-client-rus'));
    if (executable) report.binarySHA256 = createHash('sha256').update(await readFile('/proc/' + executable.pid + '/exe')).digest('hex');
    const begin = performance.now();
    const ends = await Promise.all(accounts.map((_, i) => until('40 authoritative ticks', async () => {
        const s = await fetchState(i);
        return s && s.tick >= initial[i]!.tick + 40 ? s : undefined;
    })));
    const elapsedSeconds = (performance.now() - begin) / 1000;
    const after = await sample(pid);
    if (before.map(p => p.pid).sort().join() !== after.map(p => p.pid).sort().join()) throw Error('Client process tree changed during sample');
    const cpuHz = Number(Bun.spawnSync(['getconf', 'CLK_TCK']).stdout.toString().trim());
    const ticks = (a: typeof before) => a.reduce((sum, p) => sum + p.cpuTicks, 0);
    report.usage = { before, after, elapsedSeconds, rssMiB: after.reduce((n, p) => n + p.rssKiB / 1024, 0),
        corePercent: 100 * (ticks(after) - ticks(before)) / (cpuHz * elapsedSeconds),
        gatewayTicks: ends.map((s, i) => s.tick - initial[i]!.tick) };
    const sdk = new BotSDK({ botUsername: accounts[0]!.name, password: accounts[0]!.password,
        gatewayUrl, connectionMode: 'control', autoReconnect: false, autoLaunchBrowser: false });
    await sdk.connect();
    try {
        const live = await sdk.waitForReady();
        const { worldX: x, worldZ: z } = live.player!;
        const result = await sdk.sendWalk(x + 1, z, false);
        if (!result.success) throw Error('SDK walk rejected: ' + result.message);
        await sdk.waitForCondition(s => s.player?.worldX === x + 1 && s.player.worldZ === z, 7000);
        report.walk = [x, z, x + 1, z];
    } finally { await sdk.disconnect(); }
    if (process.argv.includes('--recovery')) {
        gateway.kill(); await gateway.exited;
        await startGateway();
        await Promise.all(accounts.map((_, i) => until('registration after gateway restart', async () => {
            const s = await fetchState(i);
            return s && s.tick > ends[i]!.tick ? s : undefined;
        })));
        report.recoveredAccounts = count;
    }
    if (process.argv.includes('--task') || process.argv.includes('--template')) {
        await runStock('control/tasks/skip-tutorial.ts', [], 105000);
        const state = await fetchState(0);
        report.unchangedTask = { script: 'control/tasks/skip-tutorial.ts', final: [state?.player?.worldX, state?.player?.worldZ] };
    }
    if (process.argv.includes('--template')) {
        const woodcutting = (s: BotWorldState) => ({
            tick: s.tick,
            xp: s.skills.find(skill => skill.name === 'Woodcutting')?.experience ?? 0,
            logs: s.inventory.filter(item => /^logs$/i.test(item.name)).reduce((n, item) => n + item.count, 0),
            axes: [...s.inventory, ...s.equipment].filter(item => /axe/i.test(item.name)).map(item => item.name),
            trees: s.nearbyLocs.filter(loc => /^tree$/i.test(loc.name)).length,
            position: [s.player?.worldX, s.player?.worldZ]
        });
        const initial = woodcutting(await until('pre-template state', () => fetchState(0)));
        const script = 'bots/_template/script.ts';
        const output = await runStock(script, [], 70000);
        const after = woodcutting(await until('post-template state', async () => {
            const s = await fetchState(0);
            return s && s.tick > initial.tick ? s : undefined;
        }));
        report.unchangedTemplate = { script, before: initial, after, output: output.replaceAll(accounts[0]!.password, '[redacted]').slice(-1000) };
        if (after.xp <= initial.xp && after.logs <= initial.logs) throw Error('The unchanged template yielded no Woodcutting XP or logs');
    }
    if (process.argv.includes('--rollback')) {
        const name = accounts[0]!.name;
        const old = sessions[0]!;
        const otherTicks = accounts.slice(1).map(a => frames.get(a.name) ?? 0);
        old.kill('SIGTERM');
        await old.exited;
        frames.delete(name);
        const other = backend === 'rust' ? 'bun' : 'rust';
        sessions[0] = launch(0, other);
        await until('backend handoff', async () => {
            if ((frames.get(name) ?? 0) < 2) return;
            return await fetchState(0);
        }, 45000);
        await Promise.all(accounts.slice(1).map((a, i) => until('peer continuity', async () =>
            (frames.get(a.name) ?? 0) > otherTicks[i]! || undefined)));
        report.handoff = { from: backend, to: other, differentPid: old.pid !== sessions[0]!.pid, peers: otherTicks.length };
    }
    report.completed = true;
} catch (error) {
    report.error = String(error);
    process.exitCode = 1;
} finally {
    for (const session of sessions) session.kill('SIGTERM');
    await Promise.race([Promise.all(sessions.map(s => s.exited)), Bun.sleep(5000)]);
    for (const pid of owned) { try { process.kill(pid, 'SIGTERM'); } catch {} }
    if (gateway) { gateway.kill(); await gateway.exited; }
    await rm(tmp, { recursive: true, force: true });
    console.log(JSON.stringify(report));
}
