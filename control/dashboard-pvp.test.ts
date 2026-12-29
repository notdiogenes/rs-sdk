import { expect, test } from 'bun:test';
import { pvpHandler } from './dashboard-pvp';

const endpoint = 'https://example.test/bots/activity?view=pvp&op=';
const headers = { Origin: 'https://example.test', 'X-Fleet-Action': 'pvp' };

test('all arena controls, assets and frame transport require dashboard authentication', async () => {
    const handle = pvpHandler(async () => undefined);
    for (const op of ['start', 'stop', 'fight', 'reset', 'restart', 'open', 'read', 'send', 'assets', 'close', 'state', 'play', 'asset', 'client', 'status']) {
        const method = ['state','play','asset','client','status'].includes(op) ? 'GET' : 'POST';
        expect((await handle(new Request(endpoint + op, { method, headers }))).status).toBe(401);
    }
});

test('reads cannot start a match and write actions require the Fleet Desk header', async () => {
    const handle = pvpHandler(async () => 'session');
    for (const op of ['start', 'stop', 'fight', 'reset', 'restart', 'open', 'read', 'send', 'assets', 'close']) {
        expect((await handle(new Request(endpoint + op))).status).toBe(405);
        expect((await handle(new Request(endpoint + op, { method: 'POST' }))).status).toBe(403);
    }
    const state = await handle(new Request(endpoint + 'status'));
    expect(await state.json()).toEqual({state: 'Stopped', error: ''});
    const stopped = await handle(new Request(endpoint + 'state'));
    expect(stopped.status).toBe(410);
    expect(await stopped.json()).toEqual({ stopped: true, error: 'Arena stopped.' });
    expect((await handle(new Request(endpoint + 'play'))).status).toBe(503);
    expect((await handle(new Request(endpoint + 'stop', { method: 'POST', headers }))).ok).toBe(true);
});
