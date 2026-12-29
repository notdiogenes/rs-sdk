import { expect, spyOn, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Database } from 'bun:sqlite';
import { dashboardControlModes, type ControlMode } from './dashboard-control-mode';
import { createDashboardActivity, type ControllerStatus } from './dashboard-activity';
import { dashboardDemo } from './dashboard-demo';
import { fleetPage } from './dashboard-fleet-page';
import type { Bot } from './dashboard-runtime';
import { dashboardRuntimeGroups } from './dashboard-runtime-groups';
import { dashboardSessions } from './dashboard-session';
import { handleWorkerRequest, type DashboardWorkerApiRuntime } from './dashboard-worker-api';
import { createPlanManager, PlanEditConflict } from './dashboard-plan-runner';
import type { BotWorldState } from '../sdk/types';

test('the bot card titles a running plan with its saved routine name', () => {
    const checkedAt = '2026-12-07T03:10:00.000Z';
    const bot: Bot = {
        name: 'Scout', status: 'Online', activity: 'Pickpocketing Heroes',
        control: { bot: 'Scout', running: true },
        lastActivity: { at: checkedAt, reason: 'Waiting for the stun to wear off' },
    };
    const plan = { status: 'running', index: 1, length: 2, routineName: 'Sharks & Heroes' } as const;
    const page = (state: Bot) => fleetPage({
        nonce: 'fixture', questCatalog: [], fleetStyle: '', controls: '', refreshSeconds: 15, displayTimeZone: 'America/New_York',
        data: { checkedAt, bots: [state] },
    });
    const linked = page({ ...bot, plan });
    expect(linked).toContain('data-activity>Sharks &amp; Heroes</p>');
    expect(linked).toContain('<strong>Waiting for the stun to wear off</strong>');
    expect(page(bot)).toContain('data-activity>Pickpocketing Heroes</p>');
    expect(page({ ...bot, plan: { ...plan, status: 'paused' } })).toContain('data-activity>Pickpocketing Heroes</p>');
});

test('Manual and Agent control exclude the bot from fleet recovery and block ordinary plan starts', async () => {
    let currentMode: ControlMode = 'managed';
    const runtime = {
        sessions: { authenticate: async () => undefined },
        demo: { allowed: async (request: Request) => request.headers.get('Authorization') === 'Bearer fixture' },
        botProfile: async (bot: string) => bot.toLowerCase() === 'scout' ? { name: 'Scout' } : null,
        botRoster: {},
        plans: { get: () => null },
        isPlanEditConflict: (error: unknown) => error instanceof PlanEditConflict,
        controlMode: {
            current: () => currentMode,
            async set(_profile: unknown, mode: ControlMode, expected: ControlMode) {
                if (currentMode !== expected) throw new PlanEditConflict('The control mode changed.');
                currentMode = mode;
            },
            async activity(request: Request) {
                if (currentMode !== 'agent') return Response.json({}, { status: 409 });
                return Response.json(await request.json(), { status: 202 });
            },
        },
    } as unknown as DashboardWorkerApiRuntime;
    const call = (view: string, bot: string, body?: object, signedIn = true) => handleWorkerRequest(
        new Request(`https://fleet.test/bots/activity?view=${view}&bot=${bot}`, {
            method: body ? 'POST' : 'GET',
            headers: { 'Content-Type': 'application/json', ...(signedIn && { Authorization: 'Bearer fixture' }) },
            body: body && JSON.stringify(body),
        }), runtime);
    const page = (mode: ControlMode, running = false) => fleetPage({
        nonce: 'fixture', questCatalog: [], fleetStyle: '', controls: '', refreshSeconds: 15, displayTimeZone: 'America/New_York',
        data: { checkedAt: new Date().toISOString(), supportsManualControl: true, supportsAgentControl: true, supportsTemporaryCommands: true, bots: [{
            name: 'Scout', status: running ? 'Online' : 'Unknown', activity: running ? 'Train melee on cows' : 'Plan blocked', lastActivity: null,
            controlMode: mode, manualControl: mode !== 'managed' ? true : undefined,
            control: { bot: 'Scout', running, failed: !running },
        }] },
    });
    expect((await call('manual-control', 'Scout', { enabled: true }, false)).status).toBe(401);
    expect((await call('manual-control', 'Missing', { enabled: true })).status).toBe(404);
    expect((await call('manual-control', 'Scout', { enabled: 'true' })).status).toBe(400);
    expect(await (await call('manual-control', 'scout', { enabled: true })).json()).toEqual({ bot: 'Scout', manualControl: true });
    expect(await (await call('manual-control', 'Scout')).json()).toMatchObject({ manualControl: true });
    expect(await (await call('plan', 'Scout')).json()).toMatchObject({ manualControl: true, plan: null });
    expect((await call('plan', 'Scout', { action: 'resume' })).status).toBe(409);
    expect((await call('plan', 'Scout', { action: 'start' })).status).toBe(409);
    const offline = page(currentMode);
    expect(offline).toContain('data-name="Scout" data-status="offline"');
    expect(offline).toContain('data-manual-bot="Scout" aria-pressed="true"');
    expect(offline).not.toContain('data-group="attention"');
    const start = { bot: 'Scout', action: 'start', task: 'train-cows' };
    expect((await call('agent-activity', 'Scout', start)).status).toBe(409);
    expect((await call('control-mode', 'Scout', { mode: 'agent', expectedMode: 'managed' })).status).toBe(409);
    expect((await call('control-mode', 'Scout', { mode: 'agent', expectedMode: 'manual' }, false)).status).toBe(401);
    expect(await (await call('control-mode', 'Scout', { mode: 'agent', expectedMode: 'manual' })).json()).toMatchObject({
        manualControl: true, controlMode: 'agent',
    });
    expect(await (await call('plan', 'Scout')).json()).toMatchObject({ manualControl: true, controlMode: 'agent', plan: null });
    expect((await call('plan', 'Scout', { action: 'resume' })).status).toBe(409);
    expect((await call('manual-control', 'Scout', { enabled: false })).status).toBe(409);
    expect((await call('agent-activity', 'Scout', start, false)).status).toBe(401);
    expect((await call('agent-activity', 'Scout', start)).status).toBe(202);
    for (const running of [true, false]) {
        const agent = page(currentMode, running);
        expect(agent).toContain('data-name="Scout" data-status="offline" data-control-mode="agent"');
        expect(agent).toContain('data-agent-bot="Scout" aria-pressed="true"');
        expect(agent).toContain('data-agent-activity="Scout"');
        expect(agent).not.toContain('data-group="attention"');
        expect(agent).not.toContain('data-group="active"');
    }
    await call('control-mode', 'Scout', { mode: 'manual', expectedMode: 'agent' });
    expect(await (await call('manual-control', 'Scout', { enabled: false })).json()).toMatchObject({ manualControl: false });
    expect(page(currentMode)).toContain('data-name="Scout" data-status="attention"');
    expect(page(currentMode)).not.toContain('data-browser-bot');
    expect(page(currentMode)).toContain('data-command-bot="Scout"');
});

test('control modes migrate and persist existing Manual control accounts', async () => {
    const directory = await mkdtemp(join(process.cwd(), '.control-mode-test-'));
    const path = join(directory, 'manual-control.sqlite');
    const legacy = new Database(path);
    legacy.exec("CREATE TABLE manual_control (bot TEXT PRIMARY KEY COLLATE NOCASE); INSERT INTO manual_control VALUES ('Scout')");
    legacy.close();
    try {
        const modes = dashboardControlModes(path);
        expect(modes.current('scout')).toBe('manual');
        expect(modes.current('Other')).toBe('managed');
        modes.set('scout', 'agent');
        modes.close();
        const reopened = dashboardControlModes(path);
        try { expect(reopened.current('Scout')).toBe('agent'); }
        finally { reopened.close(); }
    } finally { await rm(directory, { recursive: true, force: true }); }
});

test('the agent activity controller carries launch authority to the worker and stops an adopted activity', async () => {
    const state: ControllerStatus = { bot: 'Scout', tasks: ['train-cows'], client: null, task: null };
    const starts: Array<[string, boolean | undefined]> = [];
    let tick = 0;
    const controller = createDashboardActivity(async (path, _token, _payload, _signal, agentRun) => {
        if (path === '/v1/status') return Response.json(state);
        if (path === '/v1/state') return Response.json({ availability: 'live', tick: ++tick });
        if (path === '/v1/client/start') state.client = { startedAt: '', stopping: false };
        if (path === '/v1/task/start') state.task = { name: 'train-cows', startedAt: '', stopping: false, agentRun };
        if (path === '/v1/task/stop') state.task = null;
        if (path.endsWith('/start')) starts.push([path, agentRun]);
        return Response.json({});
    });
    const command = (action: string, blocked: boolean, agent: boolean) => controller.handleActivity(
        new Request('https://fleet.test/bots/activity', { method: 'POST', body: JSON.stringify({ bot: 'Scout', action, task: 'train-cows' }) }),
        'fixture', 'session', 'Scout', () => blocked, agent);
    expect((await command('start', true, false)).status).toBe(409);
    expect((await command('start', true, true)).status).toBe(409);
    expect((await command('start', false, true)).status).toBe(202);
    for (let attempt = 0; !state.task && attempt < 30; attempt++) await Bun.sleep(100);
    expect(starts).toEqual([['/v1/client/start', true], ['/v1/task/start', true]]);
    expect((await command('stop', false, true)).status).toBe(200);
    state.task = { name: 'train-cows', startedAt: '', stopping: false };
    expect((await command('stop', false, true)).status).toBe(409);
    state.task.agentRun = true;
    expect((await command('stop', false, true)).status).toBe(200);
});

test('an agent handoff pauses a saved plan without stopping or advancing the running activity', async () => {
    const directory = await mkdtemp(join(process.cwd(), '.control-handoff-test-'));
    let tick = 0;
    let stops = 0;
    let started = false;
    const state: ControllerStatus = { bot: 'Scout', tasks: ['train-cows'], client: { startedAt: '', stopping: false }, task: null };
    const manager = createPlanManager(directory, async () => ({
        status: () => state,
        prepare: async () => {},
        observe: async () => ({ tick: ++tick, player: { worldX: 3222, worldZ: 3222, level: 0 },
            skills: [{ name: 'Hitpoints', baseLevel: 40 }] }) as unknown as BotWorldState,
        async start() {
            state.task = { name: 'train-cows', startedAt: '', stopping: false };
            started = true;
        },
        async stop() { stops++; },
    }));
    try {
        manager.start('Scout', [{ task: 'train-cows', finish: { type: 'forever' }, requirements: [] }]);
        for (let attempt = 0; !started && attempt < 40; attempt++) await Bun.sleep(100);
        expect(started).toBe(true);
        await manager.handoffToAgent('Scout');
        expect(stops).toBe(0);
        expect(state.task?.name).toBe('train-cows');
        expect(manager.get('Scout')).toMatchObject({ status: 'paused', index: 0 });
        expect(manager.active('Scout')).toBe(false);
    } finally {
        await manager.pause('Scout');
        manager.close();
        await rm(directory, { recursive: true, force: true });
    }
}, 8_000);

test('runtime group commands authenticate and affect only the selected account', async () => {
    const directory = await mkdtemp(join(process.cwd(), '.runtime-api-test-'));
    const origin = 'https://127-0-0-1.sslip.io';
    const sessions = dashboardSessions(directory, async () => origin, join(directory, 'enrollment.json'));
    const store = dashboardRuntimeGroups(directory);
    const online = new Set(['First', 'Second']);
    const profiles = ['First', 'Second'].map(name => ({ name, directory: join(directory, name) }));
    const token = '1'.repeat(64);
    const runtime = {
        sessions, demo: dashboardDemo(directory, directory, directory, token, () => {}),
        botProfile: async (name: string) => profiles.find(profile => profile.name === name) ?? null,
        invalidateSnapshot() {},
        runtimeGroups: {
            store,
            state: async ({ name }: { name: string }) => ({ online: online.has(name), activeGroupId: null }),
            offline: async ({ name }: { name: string }) => { online.delete(name); },
        },
    } as unknown as DashboardWorkerApiRuntime;

    function call(bot: string, headers: Record<string, string>, command?: object) {
        return handleWorkerRequest(new Request(origin + '/bots/activity?view=runtime-groups&bot=' + bot, {
            method: command ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...headers },
            body: command ? JSON.stringify(command) : undefined,
        }), runtime);
    }
    try {
        const password = 'runtime-fixture-password';
        await Bun.write(join(directory, 'password.json'), JSON.stringify({ origin, hash: await Bun.password.hash(password) }));
        const login = await sessions.handle(new Request(origin, {
            method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ password }),
        }), 'login');
        expect(login.status).toBe(200);
        const signedIn = { Cookie: login.headers.get('Set-Cookie')!.split(';')[0]!, Origin: origin };
        const bearer = { Authorization: 'Bearer ' + token };
        const create = { action: 'create', name: 'Thieving', mode: 'client-and-task' };

        expect((await call('First', {})).status).toBe(401);
        expect((await call('First', { ...signedIn, Origin: 'https://other.example' }, create)).status).toBe(401);
        expect((await call('Missing', bearer, create)).status).toBe(404);
        expect(await (await call('First', signedIn)).json()).toMatchObject({
            groups: [], groupId: null, pending: false, canApplyAssignment: false,
        });
        const created = await call('First', signedIn, create);
        expect(created.status).toBe(201);
        const { created: group } = await created.json();
        expect(group).toMatchObject({ name: 'Thieving', mode: 'client-and-task' });
        expect((await call('First', bearer, { ...create, name: 'thieving' })).status).toBe(400);
        expect((await call('First', bearer, { action: 'assign', groupId: 'unknown' })).status).toBe(400);
        expect((await call('First', signedIn, { action: 'assign', groupId: group.id, relaunch: 'safe' })).status).toBe(503);
        expect(store.assignment('First')).toBeNull();

        const assigned = await call('First', bearer, { action: 'assign', groupId: group.id });
        expect(await assigned.json()).toMatchObject({ groupId: group.id, activeGroupId: null, online: true, pending: true });
        expect(await (await call('Second', bearer)).json()).toMatchObject({ groupId: null, online: true, pending: false });
        expect(await (await call('First', signedIn, { action: 'offline' })).json()).toMatchObject({
            groupId: group.id, online: false, pending: false,
        });
        expect(online.has('Second')).toBe(true);
        expect(await (await call('First', bearer, { action: 'assign', groupId: null })).json()).toMatchObject({ groupId: null });

        delete runtime.runtimeGroups;
        expect((await call('First', signedIn)).status).toBe(503);
        expect((await call('First', {})).status).toBe(401);
    } finally {
        store.close();
        await rm(directory, { recursive: true, force: true });
    }
});

async function groupApi() {
    const directory = await mkdtemp(join(process.cwd(), '.pool-edit-test-'));
    const store = dashboardRuntimeGroups(directory);
    const profiles = ['First', 'Second', 'Third'].map(name => ({ name, directory: join(directory, name) }));
    const calls: { bot: string; mode: string; groupId: string | null }[] = [];
    const token = '2'.repeat(64);
    const runtime = {
        sessions: { authenticate: async () => undefined },
        demo: dashboardDemo(directory, directory, directory, token, () => {}),
        botProfile: async (name: string) => profiles.find(profile => profile.name.toLowerCase() === name.toLowerCase()) ?? null,
        invalidateSnapshot() {},
        runtimeGroups: {
            store,
            members: async () => profiles,
            state: async () => ({ online: false, activeGroupId: null }),
            offline: async () => {},
            relaunch: async ({ name }: { name: string }, group: { id: string } | null, mode: string) => {
                calls.push({ bot: name, mode, groupId: group?.id ?? null });
                return { bot: name, status: name === 'First' ? 'queued' : 'assigned' };
            },
        },
    } as unknown as DashboardWorkerApiRuntime;
    function request(command?: object) {
        return handleWorkerRequest(new Request('https://fleet.example/bots/activity?view=runtime-groups&bot=First', {
            method: command ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
            body: command ? JSON.stringify(command) : undefined,
        }), runtime);
    }
    return { store, calls, runtime, request, close: async () => {
        store.close();
        await rm(directory, { recursive: true, force: true });
    } };
}

test('card assignment defaults to safe, retries a pending handoff and can move the run back to Dedicated', async () => {
    const fixture = await groupApi();
    const { store, runtime, calls, request } = fixture;
    try {
        const group = store.create('Questing', 'client');
        const worker = runtime.runtimeGroups!;
        let activeGroupId: string | null = null;
        worker.state = async () => ({ online: true, activeGroupId });
        const assign = (overrides: object = {}) => request({ action: 'assign', groupId: group.id, ...overrides });
        expect(await (await request()).json()).toMatchObject({ canApplyAssignment: true, pending: false });
        for (const overrides of [
            { relaunch: 'invalid' }, { relaunch: null }, { groupId: 'missing' }, { groupId: 42 }, { groupId: undefined },
        ]) {
            expect((await assign(overrides)).status).toBe(400);
        }
        expect(store.assignment('First')).toBeNull();
        expect(calls).toEqual([]);

        const first = await assign();
        expect(first.status).toBe(200);
        expect(await first.json()).toMatchObject({
            groupId: group.id, activeGroupId: null, pending: true, relaunches: [{ bot: 'First', status: 'queued' }],
        });
        // Retrying a pending assignment can change the operator's preferred timing.
        expect((await assign({ relaunch: 'immediate' })).status).toBe(200);
        expect(store.assignment('First')).toEqual(group);
        activeGroupId = group.id;
        expect((await assign({ groupId: null, relaunch: 'safe' })).status).toBe(200);
        expect(calls).toEqual([
            { bot: 'First', groupId: group.id, mode: 'safe' },
            { bot: 'First', groupId: group.id, mode: 'immediate' },
            { bot: 'First', groupId: null, mode: 'safe' },
        ]);
        expect(store.assignment('First')).toBeNull();
        expect(store.assignment('Second')).toBeNull();

        activeGroupId = null;
        worker.relaunch = async () => { throw new Error('The run changed before the handoff.'); };
        const failed = await assign({ relaunch: 'immediate' });
        expect(failed.status).toBe(200);
        expect(await failed.json()).toMatchObject({
            groupId: group.id, relaunches: [{ bot: 'First', status: 'failed', message: 'The run changed before the handoff.' }],
        });
        expect(store.assignment('First')).toEqual(group);
    } finally { await fixture.close(); }
});

test('pool creation validates the whole selection before assigning and relaunching accounts', async () => {
    const fixture = await groupApi();
    const { calls, request, runtime, store } = fixture;
    const create = (extra: object) => request({ action: 'create', name: 'Questing', mode: 'client', ...extra });
    try {
        const { members, canConfigureGroups } = await (await request()).json();
        expect(canConfigureGroups).toBe(true);
        expect(members).toEqual([{ name: 'First' }, { name: 'Second' }, { name: 'Third' }]);
        for (const input of [
            { bots: null }, { bots: 'First' }, { bots: ['First', 42] }, { bots: ['First', 'Missing'] },
            { bots: ['First', 'FIRST'] }, { bots: ['First'], relaunch: 'invalid' },
        ]) {
            expect((await create(input)).ok).toBe(false);
            expect(store.list()).toEqual([]);
            expect(store.assignment('First')).toBeNull();
            expect(calls).toHaveLength(0);
        }
        const result = await create({ bots: ['FIRST', 'second'] });
        expect(result.status).toBe(201);
        const { created, relaunches } = await result.json();
        expect(store.assignment('First')?.id).toBe(created.id);
        expect(store.assignment('Second')?.id).toBe(created.id);
        expect(store.assignment('Third')).toBeNull();
        expect(relaunches).toEqual([{ bot: 'First', status: 'queued' }, { bot: 'Second', status: 'assigned' }]);
        expect(calls.map(call => call.mode)).toEqual(['safe', 'safe']);
        expect((await create({ bots: ['Third'], relaunch: 'immediate' })).ok).toBe(false);
        expect(store.assignment('Third')).toBeNull();
        expect(calls).toHaveLength(2);
        const empty = await create({ name: 'Reserve', bots: [] });
        expect(empty.status).toBe(201);
        expect(await empty.json()).toMatchObject({ created: { name: 'Reserve' }, relaunches: [] });
        expect(calls).toHaveLength(2);

        const legacy = runtime.runtimeGroups!;
        runtime.runtimeGroups = { store, state: legacy.state, offline: legacy.offline };
        expect((await (await request()).json()).canConfigureGroups).toBe(false);
        expect((await create({ name: 'Legacy', bots: ['Third'] })).status).toBe(503);
        expect((await request({ action: 'edit', groupId: created.id, bots: [] })).status).toBe(503);
        expect(store.list()).toHaveLength(2);
        expect((await create({ name: 'Legacy' })).status).toBe(201);
    } finally { await fixture.close(); }
});

test('a failed handoff reports that bot while its peers keep their assignment and relaunch request', async () => {
    const fixture = await groupApi();
    const { runtime, store, request } = fixture;
    try {
        const handler = runtime.runtimeGroups!;
        const relaunch = handler.relaunch!;
        handler.relaunch = async (profile, group, mode) => {
            if (profile.name === 'First') throw new Error('The run is busy.');
            return relaunch(profile, group, mode);
        };
        const result = await request({
            action: 'create', name: 'Thieving', mode: 'client-and-task', bots: ['First', 'Second'], relaunch: 'immediate',
        });
        expect(result.status).toBe(201);
        const { created, relaunches } = await result.json();
        expect(relaunches).toEqual([
            { bot: 'First', status: 'failed', message: 'The run is busy.' }, { bot: 'Second', status: 'assigned' },
        ]);
        expect(store.assignment('First')?.id).toBe(created.id);
        expect(store.assignment('Second')?.id).toBe(created.id);
    } finally { await fixture.close(); }
});

test('pool edits preserve group identity, reject stale revisions and only relaunch affected members', async () => {
    const fixture = await groupApi();
    const { calls, request, store } = fixture;
    try {
        const { created } = await (await request({ action: 'create', name: 'Questing', mode: 'client', bots: ['First', 'Second'] })).json();
        const readGroup = async () => (await (await request()).json()).groups.find((group: { id: string }) => group.id === created.id);
        let group = await readGroup();
        const edit = (extra: object) => request({ action: 'edit', groupId: created.id, expectedRevision: group.revision,
            name: group.name, mode: group.mode, bots: group.members, relaunch: 'immediate', ...extra });
        expect(group.members).toEqual(['First', 'Second']);
        calls.length = 0;
        const rename = await edit({ name: 'Adventures' });
        expect(rename.status).toBe(200);
        expect(await rename.json()).toMatchObject({ edited: { id: created.id, name: 'Adventures' }, relaunches: [] });
        expect(calls).toEqual([]);
        expect((await edit({ bots: ['Third'] })).status).toBe(409);
        group = await readGroup();
        expect(group.members).toEqual(['First', 'Second']);
        expect((await edit({ bots: ['Third', 'Missing'] })).ok).toBe(false);
        expect(await readGroup()).toEqual(group);
        expect(calls).toEqual([]);

        const change = await edit({ mode: 'client-and-task', bots: ['Second', 'Third'] });
        expect(change.status).toBe(200);
        expect(calls.slice().sort((a, b) => a.bot.localeCompare(b.bot))).toEqual([
            { bot: 'First', mode: 'immediate', groupId: null },
            { bot: 'Second', mode: 'immediate', groupId: group.id },
            { bot: 'Third', mode: 'immediate', groupId: group.id },
        ]);
        expect(store.assignment('First')).toBeNull();
        expect(store.assignment('Second')?.mode).toBe('client-and-task');
        group = await readGroup();
        expect(group.members).toEqual(['Second', 'Third']);
        expect((await edit({ bots: [] })).ok).toBe(true);
        expect((await readGroup()).members).toEqual([]);
        expect(store.assignment('Third')).toBeNull();
    } finally { await fixture.close(); }
});

test('runtime API negotiates Rust support with the running store before changing a group', async () => {
    const fixture = await groupApi();
    const { runtime, store, request, calls } = fixture;
    try {
        expect((await (await request()).json()).canSelectRustLite).toBe(true);
        const { supportsRustLite: _capability, ...legacy } = store;
        runtime.runtimeGroups!.store = legacy;
        expect((await (await request()).json()).canSelectRustLite).toBe(false);

        const create = { action:'create', name:'Legacy', mode:'client' };
        expect((await request({ ...create, backend:'rust' })).status).toBe(503);
        expect((await request({ ...create, bots:['First'], backend:'rust' })).status).toBe(503);
        expect((await request({ ...create, backend:'typo' })).status).toBe(400);
        expect(store.list()).toEqual([]);
        const created = await request({ ...create, bots:['First'], backend:'bun' });
        expect(created.status).toBe(201);
        const group = (await (await request()).json()).groups[0];
        const edit = { action:'edit', groupId:group.id, expectedRevision:group.revision, name:'Renamed', mode:'client', bots:['First'] };
        calls.length = 0;
        expect((await request({ ...edit, backend:'rust' })).status).toBe(503);
        expect(store.assignment('First')?.name).toBe('Legacy');
        expect(calls).toEqual([]);
        expect((await request(edit)).status).toBe(200);
        expect(store.assignment('First')?.name).toBe('Renamed');

        runtime.runtimeGroups!.store = store;
        const rust = await request({ ...create, name:'Native', backend:'rust' });
        expect(rust.status).toBe(201);
        expect((await rust.json()).created.backend).toBe('rust');
    } finally { await fixture.close(); }
});

test('a connected external client handles idle commands without a mode switch or owned process', async () => {
    const directory = await mkdtemp(join(process.cwd(), '.external-session-'));
    const bot = 'A Pirate';
    const worker = dashboardDemo(directory, directory, directory, 'a'.repeat(64), () => {}, { name: bot, directory });
    let age = 20;
    const query = async (url: Parameters<typeof fetch>[0]) => {
        expect(String(url)).toContain('/state/A%20Pirate');
        return Response.json({ state: { inGame: true, player: {} }, botStatus: 'active', stateAge: age });
    };
    const mock = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(query, { preconnect: globalThis.fetch.preconnect }));
    try {
        await Bun.write(join(directory, 'bot.env'), 'BOT_USERNAME=A Pirate\nPASSWORD=fixture\nSERVER=rs-sdk.maxbittker.com\n');
        const command = async (external: boolean) => {
            expect(external).toBe(true);
            expect(worker.status(bot).client).toBeNull();
            expect(() => worker.checkIdleCommand(bot)).toThrow('in progress');
        };
        const signal = new AbortController().signal;
        await worker.runIdleCommand(bot, signal, command, false);
        await expect(worker.runIdleCommand(bot, signal, async external => {
            await command(external);
            throw new Error('Stopped by request.');
        }, false)).rejects.toThrow('Stopped by request.');
        await worker.runIdleCommand(bot, signal, command, false);
        expect(mock).toHaveBeenCalledTimes(3);

        const events: string[] = [];
        const runtime = {
            assignment: () => ({ id: 'fixture' }),
            browserAttached: () => events.push('attached'),
            browserDetached: () => events.push('detached'),
            pools: {
                startLite(_: unknown, { receive }: { receive: (frame: unknown) => void }) {
                    events.push('vps');
                    const frame = (tick: number) => receive({ type: 'fleet-state', at: Date.now(),
                        state: { inGame: true, player: {}, tick } });
                    frame(1);
                    setTimeout(() => frame(2), 20);
                    let stop!: (code: number) => void;
                    const exited = new Promise<number>(resolve => { stop = resolve; });
                    return { pid: 42, exitCode: null, exited, kill() { events.push('stop'); stop(0); } };
                },
            },
        } as unknown as Parameters<typeof dashboardDemo>[10];
        const managed = dashboardDemo(directory, directory, directory, 'a'.repeat(64), () => {}, { name: bot, directory },
            undefined, undefined, undefined, undefined, runtime);
        await managed.runIdleCommand(bot, signal, async external => { expect(external).toBe(true); }, false);
        age = 20_000;
        const local = async (external: boolean) => {
            expect(external).toBe(false);
            expect(managed.isBrowser()).toBe(false);
            events.push('command');
        };
        await managed.runIdleCommand(bot, signal, local, false);
        expect(managed.status(bot).client).toBeNull();
        await managed.runIdleCommand(bot, signal, local, false);
        expect(events).toEqual(['attached', 'detached', 'vps', 'command', 'stop', 'vps', 'command', 'stop']);
    } finally {
        mock.mockRestore();
        await rm(directory, { recursive: true, force: true });
    }
});

test('retired Browser control accounts return to managed without disturbing other modes', async () => {
    const directory = await mkdtemp(join(process.cwd(), '.browser-mode-test-'));
    const path = join(directory, 'manual-control.sqlite');
    try {
        const db = new Database(path);
        db.exec(`CREATE TABLE manual_control (bot TEXT PRIMARY KEY COLLATE NOCASE, mode TEXT NOT NULL
            DEFAULT 'manual' CHECK (mode IN ('manual','agent','browser')));
            INSERT INTO manual_control VALUES ('Scout','manual'),('Ranger','agent'),('Miner','browser')`);
        db.close();
        const saved = dashboardControlModes(path);
        try {
            expect(['scout', 'ranger', 'miner'].map(saved.current)).toEqual(['manual', 'agent', 'managed']);
        } finally { saved.close(); }
    } finally { await rm(directory, { recursive: true, force: true }); }
});

test('stationary inventory progress clears Attention without masking real inactivity', async () => {
    const { activityObservation, dashboardLastActivity } = await import('./dashboard-last-activity');
    const directory = await mkdtemp(join(process.cwd(), '.last-activity-test-'));
    const t = Date.parse('2026-12-27T02:00:00Z');
    let now = t;
    const iso = (at: number) => new Date(at).toISOString();
    const observe = dashboardLastActivity(directory, () => iso(now));
    const item = (id: number, count: number, slot: number) => ({ id, count, slot, name: String(id), optionsWithIndex: [] });
    const state = {
        inGame: true, player: { worldX: 2615, worldZ: 9571, level: 0, combat: { inCombat: false } },
        skills: [{ name: 'Agility', experience: 13034431 }],
        inventory: [item(946, 1, 0)],
    } as unknown as BotWorldState;
    const sample = () => observe('Scout', activityObservation(state));
    const page = (lastActivity: Bot['lastActivity']) => fleetPage({
        nonce: 'fixture', questCatalog: [], fleetStyle: '', controls: '', refreshSeconds: 15,
        displayTimeZone: 'America/New_York', data: {
            checkedAt: iso(now), bots: [{ name: 'Scout', status: 'Online', activity: 'Collect lockpicks',
                control: { bot: 'Scout', running: true, startedAt: iso(t) }, lastActivity, inCombat: false }],
        },
    });
    try {
        const baseline = sample();
        expect(baseline.lastActivity).toBeNull();
        now += 6 * 60_000;
        expect(page(sample().lastActivity)).toContain('title="No game activity observed in 5 minutes"');
        state.inventory.push(item(1523, 1, 1));
        const picked = sample();
        expect(picked).toEqual({ lastActivity: { at: iso(now), reason: 'Inventory changed' },
            movedAt: null, gainedXpAt: null, inventoryChangedAt: iso(now) });
        expect(page(picked.lastActivity)).toContain('data-name="Scout" data-status="active"');
        expect(page(picked.lastActivity)).not.toContain('title="No game activity observed in 5 minutes"');

        // Stationary collection remains active while observed pickups continue.
        for (let i = 0; i < 12; i++) {
            now += 30_000;
            state.inventory.push(item(1523, 1, i + 2));
            expect(page(sample().lastActivity)).toContain('data-name="Scout" data-status="active"');
        }
        const lastPickup = iso(now);
        // Ordering/slot metadata and the representation of the same item totals are not progress.
        now += 60_000;
        state.inventory = [item(1523, 13, 8), item(946, 1, 12)];
        expect(sample().inventoryChangedAt).toBe(lastPickup);
        expect(sample().lastActivity?.at).toBe(lastPickup);
        now += 5 * 60_000;
        expect(page(sample().lastActivity)).toContain('title="No game activity observed in 5 minutes"');

        // A verified withdrawal/deposit/consumption or conversion also counts.
        state.inventory = [item(946, 1, 0)];
        expect(sample().lastActivity).toEqual({ at: iso(now), reason: 'Inventory changed' });
        expect(page(sample().lastActivity)).toContain('data-name="Scout" data-status="active"');
        now += 30_000;
        state.inventory = [item(946, 1, 0), item(995, 10, 1)];
        expect(sample().inventoryChangedAt).toBe(iso(now));
        now += 30_000;
        state.inventory[1]!.count = 9;
        expect(sample().inventoryChangedAt).toBe(iso(now));
        now += 30_000;
        state.inventory[1]!.id = 556;
        expect(sample().inventoryChangedAt).toBe(iso(now));
        const lastChange = iso(now);
        // No inventory telemetry is not the same as an empty backpack.
        now += 30_000;
        const unknown = { ...state, inventory: undefined } as unknown as BotWorldState;
        expect(observe('Scout', activityObservation(unknown)).inventoryChangedAt).toBe(lastChange);
        now += 30_000;
        state.inventory = [];
        expect(sample().inventoryChangedAt).toBe(lastChange);
        now += 30_000;
        state.inventory = [item(1523, 1, 0)];
        const emptyToItem = sample();
        expect(emptyToItem.inventoryChangedAt).toBe(iso(now));
        expect(dashboardLastActivity(directory)('Scout')).toEqual(emptyToItem);
        expect(observe('Another bot').inventoryChangedAt).toBeNull();
    } finally { await rm(directory, { recursive: true, force: true }); }
});

test('legacy activity observations gain an inventory baseline without manufacturing progress', async () => {
    const { activityObservation, dashboardLastActivity } = await import('./dashboard-last-activity');
    const directory = await mkdtemp(join(process.cwd(), '.last-activity-legacy-'));
    try {
        const path = join(directory, 'last-activity.sqlite');
        const db = new Database(path);
        db.exec('CREATE TABLE bot_activity (bot TEXT PRIMARY KEY, data TEXT NOT NULL)');
        const oldTime = '2026-12-27T02:00:00.000Z';
        db.query('INSERT INTO bot_activity VALUES (?, ?)').run('Scout', JSON.stringify({
            observation: { position: [2615, 9571, 0], xp: { Agility: 13034431 }, inCombat: false },
            lastActivity: { at: oldTime, reason: 'Moved' },
        }));
        db.close();
        const now = '2026-12-27T02:10:00.000Z';
        const observe = dashboardLastActivity(directory, () => now);
        const state = {
            inGame: true, player: { worldX: 2615, worldZ: 9571, level: 0, combat: { inCombat: false } },
            skills: [{ name: 'Agility', experience: 13034431 }],
            inventory: [{ id: 1523, count: 1, slot: 0 }],
        } as BotWorldState;
        expect(observe('Scout', activityObservation(state))).toEqual({
            lastActivity: { at: oldTime, reason: 'Moved' }, movedAt: oldTime, gainedXpAt: null, inventoryChangedAt: null,
        });
        state.inventory.push({ ...state.inventory[0]!, slot: 1 });
        state.player!.worldX++;
        state.skills[0]!.experience++;
        const changed = observe('Scout', activityObservation(state));
        expect(changed).toEqual({
            lastActivity: { at: now, reason: 'Moved · Gained XP · Inventory changed' },
            movedAt: now, gainedXpAt: now, inventoryChangedAt: now,
        });
    } finally { await rm(directory, { recursive: true, force: true }); }
});
