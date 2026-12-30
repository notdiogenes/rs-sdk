import { expect, test } from 'bun:test';
import { pvpHandler, requireArenaMemory } from './dashboard-pvp';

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

test('arena admission rechecks available memory and fails closed', () => {
    expect(() => requireArenaMemory(() => 240)).not.toThrow();
    expect(() => requireArenaMemory(() => 239.9)).toThrow('Arena needs 240 MiB available');
    expect(() => requireArenaMemory(() => Number.NaN)).toThrow();
    const readings = [220, 244];
    expect(() => requireArenaMemory(() => readings.shift()!)).not.toThrow();
    expect(readings).toHaveLength(0);
});

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('archive survives stopped games, with dashboard access and generated fight IDs only', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'test-fights-'));
    try {
        const guest = pvpHandler(async () => undefined, folder);
        const user = pvpHandler(async () => 'session', folder);
        for (const op of ['history', 'matches', 'export']) {
            expect((await guest(new Request(endpoint + op))).status).toBe(401);
            expect((await user(new Request(endpoint + op, {method:'POST', headers}))).status).toBe(405);
        }
        const get = (op: string) => user(new Request(endpoint + op));
        expect((await get('export')).status).toBe(404);
        expect(await (await get('matches')).json()).toEqual({matches:[]});
        const first = '1760000000000-' + crypto.randomUUID();
        const last = '1760000001000-' + crypto.randomUUID();
        for (const id of [first, last]) {
            const fighter = { damage: 30, dps: 3, hp: 69, prayer: 44, styles: {} };
            const summary = {id, start: 1760000000000, human: fighter, bot: fighter, opponent: id === last ? 'break-contact' : 'blue',
                mode: id === last ? 'escape' : 'deathmatch', level:22, ticks:25,
                outcome: id === last ? 'Bot escaped' : 'Double KO', safety:50, valid:true,
                escapeScore: id === last ? {human:0.5,bot:1} : undefined};
            writeFileSync(join(folder, id+'.json'), '{"summary":'+JSON.stringify(summary)+',\n"frames":[],"rolls":[]}\n');
        }
        writeFileSync(join(folder, 'unrelated.json'), 'ignored');
        const response = await get('export');
        expect(response.headers.get('Cache-Control')).toContain('no-store');
        expect((await response.text()).trim().split('\n').map(l=>JSON.parse(l).summary.id)).toEqual([last,first]);
        expect((await get('export&id=../unrelated')).status).toBe(404);
        expect((await get('export&id='+first)).status).toBe(200);
        const history = await (await get('history')).text();
        expect(history).toContain('Double KO');
        expect(history).toContain('Tribrid v14 · Break Contact · Frontier');
        expect(history).toContain('Tribrid v13 · Ice Pursuit');
        expect(history).toContain('Escape score · You 0.50 · Bot 1.00');
        expect(history.match(/Frontier/g)).toHaveLength(1);
        expect((await (await get('export&id='+last)).json()).summary.opponent).toBe('break-contact');
    } finally {
        rmSync(folder, {force:true, recursive:true});
    }
});
