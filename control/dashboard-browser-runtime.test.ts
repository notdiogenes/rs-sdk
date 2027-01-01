import { expect, spyOn, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { browserHandoffs } from './dashboard-browser-runtime';
import { versions } from './duel-capture';
import { handleBrowser } from './dashboard-browser-api';
import backbone from './bench/pvp/ice-pursuit-v13-model.json';
import checkpoint from './bench/pvp/stride-stable/model.json';
import { browserBundle } from './dashboard-browser-bundle';

type Dependencies = Parameters<typeof browserHandoffs>[0];
async function fixture(kind: 'task' | 'plan' | 'paused' | 'starting', run: (f: {
    manager: ReturnType<typeof browserHandoffs>;
    events: string[];
    set: (status: string, advance?: number) => void;
    restart: () => ReturnType<typeof browserHandoffs>;
    detached: () => void;
    managed: () => void;
    block: (value: boolean) => void;
    readings: (...values: string[]) => void;
    replaceExternal: boolean[];
}) => Promise<void>) {
    const directory = mkdtempSync(join(tmpdir(), 'fleet-window-'));
    writeFileSync(join(directory, 'bot.env'), 'BOT_USERNAME=Scout\nPASSWORD=fixture\nSERVER=rs-sdk.maxbittker.com\n');
    let now = Date.now(), client = 'vps', status = 'dead', active = kind === 'plan', task = kind === 'task';
    const clock = spyOn(Date, 'now').mockImplementation(() => now);
    const events: string[] = [];
    let blocked = false, starting = kind === 'starting';
    const readings: string[] = [];
    const replaceExternal: boolean[] = [];
    let manager: ReturnType<typeof browserHandoffs>;
    const worker = {
        standaloneActivity: () => task ? { step: { task: 'pickpocket-men' } } : undefined,
        dashboardActivity: () => ({ starting: starting ? 'pickpocket-men' : null }), status: () => ({ client }), isBrowser: () => client === 'browser',
        interruptedBrowserTask: () => undefined,
        takeOffline: async () => { events.push('detach'); client = ''; task = false; starting = false; },
        checkIdleCommand() {},
        attachBrowser: async () => { events.push('browser'); client = 'browser'; manager.attached('Scout'); },
        startVps: async (_bot: string, replace: boolean) => { replaceExternal.push(replace); events.push('vps'); client = 'vps'; },
    };
    const saved = { status: 'paused', revision: 'step-1' };
    const create = () => browserHandoffs({
        databasePath: join(directory, 'handoffs.sqlite'),
        profile: async () => ({ name: 'Scout', directory }), worker: () => worker,
        plans: { active: () => active, get: () => saved,
            pause: async () => { events.push('pause'); active = false; return saved; },
            resume: () => { events.push('resume'); active = true; },
        },
        sequence: (_: string, fn: () => Promise<unknown>) => fn(),
        primary: async () => {}, blocked: () => blocked, invalidate: () => {},
        launch: async (_: unknown, bot: string, id: string) => { task = true; events.push(bot + '/' + id); },
        retryDelay: async () => {},
        sample: async () => {
            const next = readings.shift() ?? status;
            if (next === 'error') throw new Error('gateway offline');
            return { botStatus: next, stateAge: next === 'stale' ? 11_000 : 10, state: { inGame: true, player: next === 'empty' ? null : {} } };
        },
    } as unknown as Dependencies);
    manager = create();
    try {
        await run({ manager, events, replaceExternal, set(value, advance = 0) { status = value; now += advance; },
            restart() { manager.dispose(); client = ''; return manager = create(); },
            detached() { client = ''; }, managed() { client = 'vps'; }, block(value) { blocked = value; },
            readings(...values) { readings.push(...values); },
        });
    } finally { manager.dispose(); clock.mockRestore(); rmSync(directory, { recursive: true }); }
}

for (const kind of ['task', 'plan', 'paused'] as const) {
    test('browser refresh and confirmed closure preserve ' + kind, () => fixture(kind, async ({ manager, events, set }) => {
        const send = (action: 'claim' | 'ticket' | 'pulse' | 'refresh', key?: string, session = 'owner') =>
            manager.request('Scout', session, { action, key, ready: true }) as Promise<{ key: string; close?: boolean }>;
        const ticket = await send('ticket');
        await expect(send('claim', ticket.key, 'other')).rejects.toThrow();
        expect(events).toEqual([]);
        const login = await send('claim', ticket.key);
        await expect(send('claim', ticket.key)).rejects.toThrow();
        set('active');
        await manager.check();
        expect(manager.location('Scout')).toBe('Opening');
        await send('pulse', login.key);
        await manager.check();
        expect(manager.location('Scout')).toBe('Browser');
        const next = await send('refresh', login.key);
        expect((await send('pulse', login.key)).close).toBe(true);
        set('dead');
        await manager.check();
        set('dead', 9000);
        await manager.check();
        expect(manager.location('Scout')).toBe('Browser');
        await send('pulse', next.key);
        for (const status of ['active', 'error', 'active', 'stale', 'active', 'dead']) {
            set(status, 10000);
            await manager.check();
        }
        set('dead', 7999);
        await manager.check();
        expect(manager.location('Scout')).toBe('Browser');
        set('dead', 1);
        await manager.check();
        await manager.check();
        expect(manager.location('Scout')).toBe('VPS');
        const steps = (client: string) => kind === 'plan' ? ['pause', 'detach', client, 'resume']
            : kind === 'task' ? ['detach', client, 'Scout/pickpocket-men'] : ['detach', client];
        expect(events).toEqual([...steps('browser'), ...steps('vps')]);
    }));
}

test('browser shell requires a session and serves the bundled game and worker', async () => {
    const request = new Request('https://fleet/bots/activity?view=browser&bot=Scout');
    const service = { request: async () => ({}), module: browserBundle() };
    expect((await handleBrowser(request, undefined, service)).status).toBe(401);
    const response = await handleBrowser(request, 'session', service);
    expect(response.headers.get('cache-control')).toContain('no-store');
    const shell = await response.text();
    expect(shell).toContain('Return to VPS');
    expect(shell).toContain('id="pvp-build"');
    expect(shell).toContain('<option value="full">Full Combat</option>');
    expect(shell).toContain('Wilderness needs Auto Retaliate');
    expect(shell).toContain('Wilderness Escape uses v15 · Deathmatch, Pursuit and Duel Arena use v16.5');
    expect(shell).toContain('id="pvp-pursuit" value="pursuit" disabled hidden');
    const selector = shell.split('<select id="pvp-model"')[1]!.split('</select>')[0]!;
    const labels = [...selector.matchAll(/<option value="([^"]+)"[^>]*>([^ ]+)/g)];
    expect(Object.fromEntries(labels.map(([, id, version]) => [id, version]))).toEqual(versions);
    expect(shell).toContain('<option value="v165" selected>v16.5 · Stride · Frontier</option>');
    expect(shell).toContain('<option value="v164">v16.4 · Stride · Historical</option>');
    expect(shell).toContain('<option value="stride">v15 · Stride · Historical</option>');
    expect(shell).toContain('<option value="guided">v15.1 · Stride · Candidate</option>');
    expect(shell).toContain('<option value="loadout">v15.2 · Stride · Candidate</option>');
    expect(shell).toContain('<option value="v161">v16.1 · Stride · Candidate</option>');
    expect(shell).toContain('<option value="v16">v16 · Stride · Candidate</option>');
    expect(shell).toContain('<option value="switches">v15.3 · Stride · Candidate</option>');
    expect(shell).toContain('<option value="break-contact">v14 · Break Contact</option>');
    expect(shell).toContain('id="pvp-save-trace"');
    expect(shell).toContain('id="pvp-safety"');
    expect(shell).toContain('value="50" selected');
    expect(shell).not.toContain('Duel Arena only');
    const game = await service.module('game');
    expect(game).toContain('rs-sdk.maxbittker.com');
    expect(game).toContain('file=worker');
    expect(game).toContain('pvp-build');
    expect(game).toContain('Full Combat · waiting for incoming hit');
    expect(game).toContain('browserRevision:"local"');
    expect(game).toContain('barrows:{layout:');
    expect(game).toContain('waiting for Wilderness or a duel');
    expect(game).toContain(backbone.schema);
    expect(game).toContain(checkpoint.schema);
    expect(game).toContain(checkpoint.baseSHA256);
    const weights = game.match(/stride-distilled-v1[^}]*?weights:\[([^\]]+)\]/);
    expect(weights?.[1]?.split(',').map(Number)).toEqual(checkpoint.weights);
    expect(game).toContain('v16.4-window-recovery');
    expect(game).toContain('Invalid v16.5 deathmatch checkpoint');
    expect(game).toContain('wideWest');
    expect(game).toContain('barrageGuard');
    expect((await service.module('worker')).length).toBeGreaterThan(1000);
});

test('fresh SDK state recovers an interrupted opening without a popup pulse', () =>
    fixture('plan', async ({ manager, restart, events, set }) => {
        const ticket = await manager.request('Scout', 'owner', { action: 'ticket' }) as { key: string };
        const login = await manager.request('Scout', 'owner', { action: 'claim', key: ticket.key }) as { key: string };
        manager = restart();
        set('active', 5000);
        await manager.check();
        expect(manager.location('Scout')).toBe('Browser');
        expect(events).toEqual(['pause', 'detach', 'browser', 'resume']);
        const pulse = { action: 'pulse', key: login.key } as const;
        expect(await manager.request('Scout', 'other', pulse)).toEqual({ close: true });
        expect(await manager.request('Scout', 'owner', pulse)).toEqual({ close: false, pending: false });
        manager = restart();
        await manager.check();
        expect(manager.location('Scout')).toBe('Browser');
        expect(events.filter(e => e === 'resume')).toHaveLength(1);
    }));

test('a live external SDK is adopted once and never while blocked or on a VPS', () =>
    fixture('paused', async ({ manager, events, detached, block, set, replaceExternal }) => {
        set('active');
        await manager.discover('Scout');
        detached();
        block(true);
        await manager.discover('Scout');
        block(false);
        set('stale');
        await manager.discover('Scout');
        expect(events).toEqual([]);
        set('active');
        await manager.discover('Scout');
        await manager.discover('Scout');
        expect(manager.location('Scout')).toBe('Browser');
        expect(events).toEqual(['browser']);
        await manager.request('Scout', 'owner', { action: 'return' });
        await manager.check();
        expect(events).toEqual(['browser', 'detach', 'vps']);
        expect(replaceExternal).toEqual([true]);
        expect(manager.location('Scout')).toBe('VPS');
    }));

test('a hung window permits explicit return after grace, never an automatic duplicate login', () =>
    fixture('paused', async ({ manager, events, set }) => {
        const ticket = await manager.request('Scout', 'owner', { action: 'ticket' }) as { key: string };
        await manager.request('Scout', 'owner', { action: 'claim', key: ticket.key });
        set('stale', 80000);
        await manager.check();
        expect(manager.problem('Scout')).toBe('Stale game state');
        set('error', 80000);
        await manager.check();
        expect(manager.problem('Scout')).toBe('Handoff failed');
        expect(events).toEqual(['detach']);
        await manager.request('Scout', 'owner', { action: 'return' });
        set('active', 7999);
        await manager.check();
        expect(events).toEqual(['detach']);
        set('error', 1);
        await manager.check();
        expect(events).toEqual(['detach', 'vps']);
        expect(manager.location('Scout')).toBe('VPS');
    }));

for (const kind of ['plan', 'task'] as const) {
    for (const status of ['stale', 'error', 'empty']) {
        test(`${kind} automatically continues on VPS after persistent ${status} browser state`, () =>
            fixture(kind, async ({ manager, set, events }) => {
                const ticket = await manager.request('Scout', 'owner', { action: 'ticket' }) as { key: string };
                await manager.request('Scout', 'owner', { action: 'claim', key: ticket.key });
                set('active', 5000);
                await manager.check();
                events.length = 0;
                set(status);
                await manager.check();
                set(status, 7999);
                await manager.check();
                expect(events).toEqual([]);
                set(status, 1);
                await manager.check();
                await manager.check();
                expect(events).toEqual(kind === 'plan' ? ['pause', 'detach', 'vps', 'resume']
                    : ['detach', 'vps', 'Scout/pickpocket-men']);
                expect(manager.location('Scout')).toBe('VPS');
            }));
    }
}

test('requested work clears a stalled opening, respects control locks and keeps a live SDK', () =>
    fixture('paused', async ({ manager, set, events, block }) => {
        const ticket = await manager.request('Scout', 'owner', { action: 'ticket' }) as { key: string };
        await manager.request('Scout', 'owner', { action: 'claim', key: ticket.key });
        set('stale');
        block(true);
        await manager.prepareForWork('Scout');
        expect(manager.switching('Scout')).toBe(true);
        block(false);
        await manager.prepareForWork('Scout');
        expect(manager.switching('Scout')).toBe(false);
        expect(manager.location('Scout')).toBe('VPS');
        set('active');
        await manager.discover('Scout');
        await manager.prepareForWork('Scout');
        expect(manager.location('Scout')).toBe('Browser');
        set('dead');
        await manager.prepareForWork('Scout');
        expect(manager.location('Scout')).toBe('VPS');
        expect(events).toEqual(['detach', 'browser', 'detach']);
    }));

test('an activity waiting for browser login restarts on the VPS', () =>
    fixture('starting', async ({ manager, set, events, detached }) => {
        detached();
        set('active');
        await manager.discover('Scout');
        set('empty');
        await manager.check();
        set('empty', 8000);
        await manager.check();
        expect(events).toEqual(['browser', 'detach', 'vps', 'Scout/pickpocket-men']);
    }));

for (const rejected of [false, true]) {
    test('interrupted plan returns once after a ' + (rejected ? 'rejected' : 'completed') + ' command', () =>
        fixture('plan', async ({ manager, set, events, block }) => {
            const ticket = await manager.request('Scout', 'owner', { action: 'ticket' }) as { key: string };
            await manager.request('Scout', 'owner', { action: 'claim', key: ticket.key });
            set('stale');
            const command = manager.withCommand(['Scout'], reservation => {
                expect(manager.switching('Scout', reservation)).toBe(false);
                expect(manager.switching('Scout')).toBe(true);
                if (rejected) throw new Error('Rejected');
                block(true);
                events.push('command');
            });
            if (rejected) await expect(command).rejects.toThrow('Rejected');
            else {
                await command;
                await manager.check();
                expect(events).toEqual(['pause', 'detach', 'command']);
                block(false);
            }
            await manager.check();
            await manager.check();
            expect(events.slice(-2)).toEqual(['vps', 'resume']);
            expect(events.filter(e => e === 'resume')).toHaveLength(1);
        }));
}

test('resuming work prefers a browser that becomes live after a transient gateway failure', () =>
    fixture('paused', async ({ manager, events, set, readings, detached }) => {
        detached();
        set('active');
        await manager.discover('Scout');
        readings('error', 'stale', 'active');
        await manager.prepareForWork('Scout');
        expect(manager.location('Scout')).toBe('Browser');
        expect(events).toEqual(['browser']);
    }));

test('a recovered browser wins the final automatic fallback decision', () =>
    fixture('plan', async ({ manager, events, set, readings, replaceExternal }) => {
        const ticket = await manager.request('Scout', 'owner', { action: 'ticket' }) as { key: string };
        await manager.request('Scout', 'owner', { action: 'claim', key: ticket.key });
        set('active', 5000);
        await manager.check();
        events.length = 0;
        set('stale');
        await manager.check();
        set('stale', 8000);
        readings('stale', 'active');
        await manager.check();
        expect(manager.location('Scout')).toBe('Browser');
        expect(events).toEqual([]);
        set('error');
        await manager.prepareForWork('Scout');
        expect(manager.location('Scout')).toBe('VPS');
        expect(events).toEqual(['pause', 'detach', 'vps', 'resume']);
        expect(replaceExternal).toEqual([false]);
    }));

test('work requested while a browser is opening waits for its SDK without returning to VPS', () =>
    fixture('paused', async ({ manager, events, set, readings, replaceExternal }) => {
        const ticket = await manager.request('Scout', 'owner', { action: 'ticket' }) as { key: string };
        const login = await manager.request('Scout', 'owner', { action: 'claim', key: ticket.key }) as { key: string };
        expect(manager.opening('Scout')).toBe(true);
        await manager.request('Scout', 'owner', { action: 'pulse', key: login.key, ready: true });
        set('active', 5000);
        readings('dead', 'stale', 'error', 'empty', 'stale', 'active');
        await manager.prepareForWork('Scout');
        expect(manager.opening('Scout')).toBe(false);
        expect(manager.location('Scout')).toBe('Browser');
        expect(events).toEqual(['detach', 'browser']);
        expect(replaceExternal).toEqual([]);
        expect(await manager.request('Scout', 'owner', { action: 'pulse', key: login.key })).toEqual({ close: false, pending: false });
    }));

test('a competing managed handle cannot invalidate an opening browser during its login grace', () =>
    fixture('paused', async ({ manager, events, set, managed, detached }) => {
        const ticket = await manager.request('Scout', 'owner', { action: 'ticket' }) as { key: string };
        const login = await manager.request('Scout', 'owner', { action: 'claim', key: ticket.key }) as { key: string };
        managed();
        set('dead', 5000);
        await manager.check();
        expect(manager.location('Scout')).toBe('Opening');
        expect(await manager.request('Scout', 'owner', { action: 'pulse', key: login.key })).toEqual({ close: false, pending: true });
        detached();
        set('active');
        await manager.check();
        expect(manager.location('Scout')).toBe('Browser');
        expect(events).toEqual(['detach', 'browser']);
    }));
