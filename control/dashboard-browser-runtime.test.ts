import { expect, spyOn, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { browserHandoffs } from './dashboard-browser-runtime';
import { handleBrowser } from './dashboard-browser-api';
import { browserBundle } from './dashboard-browser-bundle';

type Dependencies = Parameters<typeof browserHandoffs>[0];
async function fixture(kind: 'task' | 'plan' | 'paused', run: (f: {
    manager: ReturnType<typeof browserHandoffs>;
    events: string[];
    set: (status: string, advance?: number) => void;
}) => Promise<void>) {
    const directory = mkdtempSync(join(tmpdir(), 'fleet-window-'));
    writeFileSync(join(directory, 'bot.env'), 'BOT_USERNAME=Scout\nPASSWORD=fixture\nSERVER=rs-sdk.maxbittker.com\n');
    let now = Date.now(), client = 'vps', status = 'dead', active = kind === 'plan', task = kind === 'task';
    const clock = spyOn(Date, 'now').mockImplementation(() => now);
    const events: string[] = [];
    const worker = {
        standaloneActivity: () => task ? { step: { task: 'pickpocket-men' } } : undefined,
        dashboardActivity: () => ({}), status: () => ({ client }), isBrowser: () => client === 'browser',
        interruptedBrowserTask: () => undefined,
        takeOffline: async () => { events.push('detach'); client = ''; task = false; },
        attachBrowser: async () => { events.push('browser'); client = 'browser'; },
        startVps: async () => { events.push('vps'); client = 'vps'; },
    };
    const saved = { status: 'paused', revision: 'step-1' };
    const manager = browserHandoffs({
        profile: async () => ({ name: 'Scout', directory }), worker: () => worker,
        plans: { active: () => active, get: () => saved,
            pause: async () => { events.push('pause'); active = false; return saved; },
            resume: () => { events.push('resume'); active = true; },
        },
        sequence: (_: string, fn: () => Promise<unknown>) => fn(),
        primary: async () => {}, blocked: () => false, invalidate: () => {},
        launch: async (_: unknown, bot: string, id: string) => { task = true; events.push(bot + '/' + id); },
        sample: async () => {
            if (status === 'error') throw new Error('gateway offline');
            return { botStatus: status, stateAge: 10, state: { inGame: true, player: {} } };
        },
    } as unknown as Dependencies);
    manager.dispose();
    try {
        await run({ manager, events, set(value, advance = 0) { status = value; now += advance; } });
    } finally { clock.mockRestore(); rmSync(directory, { recursive: true }); }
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
        for (const status of ['active', 'error', 'stale', 'dead']) {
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
    expect(await response.text()).toContain('Return to VPS');
    const game = await service.module('game');
    expect(game).toContain('rs-sdk.maxbittker.com');
    expect(game).toContain('file=worker');
    expect((await service.module('worker')).length).toBeGreaterThan(1000);
});
