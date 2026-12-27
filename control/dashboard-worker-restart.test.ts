import { expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { dashboardSessions } from './dashboard-session';
import { dashboardWebHandler } from './dashboard-web';
import { dashboardRuntimeClient } from './dashboard-runtime-transport';
import { dashboardWorkerRestart, runtimeRestartTransport } from './dashboard-worker-restart';

test('the web restart route requires a same-origin dashboard session and reports the service result', async () => {
    const directory = await mkdtemp(join(process.cwd(), '.restart-test-'));
    const origin = 'https://127-0-0-1.sslip.io';
    const endpoint = `${origin}/bots/activity?view=worker-restart`;
    const password = 'local-restart-fixture';
    const sessions = dashboardSessions(directory, async () => origin, join(directory, 'enrollment.json'));
    let available = false;
    let starts = 0;
    let finish!: (value: boolean) => void;
    const restart = dashboardWorkerRestart(sessions.authenticate, {
        available: async () => available,
        restart: () => { starts++; return new Promise(resolve => { finish = resolve; }); },
    }, {});
    const notNeeded = () => { throw new Error('This route runs independently of the worker'); };
    const handle = dashboardWebHandler(notNeeded, notNeeded, notNeeded, [], sessions.authenticate, undefined, restart);
    try {
        const hash = await Bun.password.hash(password, { algorithm: 'argon2id' });
        await Bun.write(join(directory, 'password.json'), JSON.stringify({ hash, origin }));
        const login = await sessions.handle(new Request(origin, {
            method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify({ password }),
        }), 'login');
        expect(login.status).toBe(200);
        const cookie = login.headers.get('Set-Cookie')!.split(';')[0]!;
        const read = () => handle(new Request(endpoint, { headers: { Cookie: cookie } }));
        const post = (headers: Record<string, string>, body: object = { action: 'restart' }) => handle(new Request(endpoint, {
            method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
        }));
        const signedIn = { Cookie: cookie, Origin: origin };
        expect((await handle(new Request(endpoint))).status).toBe(401);
        expect((await post({ Authorization: 'Bearer delegated-token', Origin: origin })).status).toBe(401);
        expect((await post({ Cookie: cookie })).status).toBe(401);
        expect((await post({ Cookie: cookie, Origin: 'https://other.example' })).status).toBe(401);
        expect(await (await read()).json()).toEqual({ available: false, state: 'idle' });
        expect((await post(signedIn)).status).toBe(503);
        available = true;
        expect((await post(signedIn, { action: 'restart', unit: 'other.service' })).status).toBe(400);
        expect(await (await read()).json()).toEqual({ available: true, state: 'idle' });
        expect(starts).toBe(0);

        const responses = await Promise.all([post(signedIn), post(signedIn)]);
        expect(responses.map(response => response.status).sort()).toEqual([202, 409]);
        expect(await responses.find(response => response.status === 202)!.json()).toEqual({ available: true, state: 'restarting' });
        expect(await (await read()).json()).toEqual({ available: true, state: 'restarting' });
        finish(true);
        expect(await (await read()).json()).toEqual({ available: true, state: 'restarted' });
        expect((await post(signedIn)).status).toBe(409);
        expect(starts).toBe(1);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test('named restarts use only installed targets and share the restart lock', async () => {
    const starts: string[] = [];
    let finish!: (value: boolean) => void;
    let runtimeInstalled = false;
    const target = (name: string, available: () => boolean) => ({
        available: async () => available(),
        restart: () => {
            starts.push(name);
            return new Promise<boolean>(resolve => { finish = resolve; });
        },
    });
    const restart = dashboardWorkerRestart(async () => 'fixture-session', target('legacy', () => true), {
        supervisor: target('supervisor', () => true),
        runtime: target('runtime', () => runtimeInstalled),
    });
    const read = async () => (await restart(new Request('https://example.test/bots/activity'))).json();
    const post = (body: object) => restart(new Request('https://example.test/bots/activity', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }));
    expect(await read()).toEqual({ available: true, state: 'idle', targets: ['supervisor'] });
    expect((await post({ action: 'restart', target: 'runtime' })).status).toBe(503);
    expect((await post({ action: 'restart', target: 'nginx' })).status).toBe(400);
    expect((await post({ action: 'restart', target: 'runtime', unit: 'nginx.service' })).status).toBe(400);
    expect(starts).toEqual([]);

    runtimeInstalled = true;
    const accepted = await post({ action: 'restart', target: 'runtime' });
    expect(accepted.status).toBe(202);
    expect(await accepted.json()).toEqual({
        available: true, state: 'restarting', targets: ['supervisor', 'runtime'], target: 'runtime',
    });
    expect((await post({ action: 'restart', target: 'supervisor' })).status).toBe(409);
    expect((await post({ action: 'restart' })).status).toBe(409);
    finish(true);
    expect(await read()).toEqual({
        available: true, state: 'restarted', targets: ['supervisor', 'runtime'], target: 'runtime',
    });
    expect(starts).toEqual(['runtime']);
});

test('runtime restart stays pending after the helper times out until a new healthy PID answers', async () => {
    let starts = 0;
    const responses = [Response.json({ protocol: 1, pid: 101 }), new Response(null, { status: 503 }),
        Response.json({ protocol: 1, pid: 102 })];
    const runtime = dashboardRuntimeClient(async () => responses.shift()!);
    const transport = runtimeRestartTransport({
        available: async () => true,
        restart: async () => { starts++; return false; },
    }, runtime.health);
    const handle = dashboardWorkerRestart(async () => 'session', transport, { runtime: transport });
    const url = 'https://example.test/bots/activity?view=worker-restart';
    const post = () => handle(new Request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restart', target: 'runtime' }) }));
    const read = async () => (await handle(new Request(url))).json();
    expect((await post()).status).toBe(202);
    await Bun.sleep(10);
    expect((await read()).state).toBe('restarting');
    expect((await post()).status).toBe(409);
    await Bun.sleep(1100);
    expect(await read()).toMatchObject({ target: 'runtime', state: 'restarted' });
    expect(starts).toBe(1);
});

test('runtime confirmation rejects unchanged, incompatible or unreachable processes', async () => {
    for (const [before, after, acknowledged, expected] of [
        [101, 101, false, false], [101, 101, true, false], [101, 102, true, true],
        [101, 102, false, true], [101, 0, true, false], [101, -1, true, false],
        [0, 102, false, false], [0, 102, true, true],
    ] as const) {
        const pids = [before, after];
        const runtime = dashboardRuntimeClient(async () => {
            const pid = pids.shift();
            if (!pid) throw new Error('Unavailable');
            return Response.json({ protocol: pid < 0 ? 2 : 1, pid: Math.abs(pid) });
        });
        const transport = runtimeRestartTransport({
            available: async () => true, restart: async () => acknowledged,
        }, runtime.health, 0);
        expect(await transport.restart()).toBe(expected);
    }
});
