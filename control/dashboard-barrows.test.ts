import { expect, test } from 'bun:test';
import type { BotWorldState } from '../sdk/types';
import { barrowsDiagnostic } from './dashboard-barrows';
import { handleWorkerRequest, type DashboardWorkerApiRuntime } from './dashboard-worker-api';

const profile = { name: 'Scout', directory: 'fixture' };
function frame(values: object, age = 10) {
    return { stateAge: age, state: {
        tick: 29, inGame: true, player: { hp: 99, lifeId: 1 }, ...values,
    } as BotWorldState };
}

test('a live player can lack Barrows progress, and zero is valid only if both fields are present', async () => {
    const read = async (values: object, age?: number) =>
        barrowsDiagnostic(undefined, async () => frame(values, age))(profile);
    expect(await read({})).toMatchObject({ availability: 'live', ready: false, layout: false, kills: false, browserRevision: null });
    expect(await read({ barrows: { layout: 0, kills: '0' }, browserRevision: 'invalid!' }))
        .toMatchObject({ ready: false, layout: true, kills: false, browserRevision: null });
    const observed = { combatTargetTelemetryVersion: 2, prayers: {
        prayerPoints: 28, prayerLevel: 43, activePrayers: Array(15).fill(false),
    } };
    expect(await read(observed)).toMatchObject({ ready: true, source: 'observed', layout: false, kills: false, journalPresent: false });
    expect(await read({ ...observed, barrows: { layout: 0 } })).toMatchObject({ ready: false, source: null });
    expect(await read({ ...observed, prayers: null })).toMatchObject({ ready: false });
    const full = { browserRevision: 'abcd0123', barrows: { layout: 0, kills: 0 }, questJournal: { 8115: 'complete' } };
    expect(await read(full)).toMatchObject({ ready: true, source: 'native', browserRevision: 'abcd0123', priestEntryPresent: true });
    expect(await read(full, 10001)).toEqual({ availability: 'stale', ready: false });
    expect(await barrowsDiagnostic(undefined, async () => null)(profile)).toEqual({ availability: 'offline', ready: false });
    expect(await barrowsDiagnostic(undefined, async () => { throw Error('gateway offline'); })(profile))
        .toEqual({ availability: 'unavailable', ready: false });
});

test('only the requested, authorized account gets a fresh check without starting work', async () => {
    let reads = 0;
    const runtime = {
        sessions: { authenticate: async (req: Request) => req.headers.get('X-Fixture') },
        demo: { allowed: async () => false },
        botProfile: async (bot: string) => bot === profile.name ? profile : null,
        botDiagnostics: async () => ({ ordinary: true }),
        barrowsDiagnostic: barrowsDiagnostic('runtime', async (...args) => {
            reads++;
            expect(args).toEqual(['Scout', 'fixture', false, 'runtime']);
            return frame({ barrows: { layout: 123, kills: 63 }, inventory: ['private'] });
        }),
    } as unknown as DashboardWorkerApiRuntime;
    const request = (suffix: string, auth = true, method = 'GET') => handleWorkerRequest(
        new Request('https://fleet/bots/activity?view=diagnostics&bot=' + suffix,
            { method, headers: auth ? { 'X-Fixture': 'owner' } : {} }), runtime);
    const query = 'Scout&check=barrows';
    expect((await request(query, false)).status).toBe(401);
    expect((await request(query, true, 'POST')).status).toBe(405);
    expect((await request('Unknown&check=barrows')).status).toBe(404);
    expect(await (await request('Scout')).json()).toEqual({ ordinary: true });
    expect(reads).toBe(0);
    const response = await request(query);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const result = await response.json();
    expect(result).toMatchObject({ bot: 'Scout', barrows: { ready: true, layout: true, kills: true } });
    expect(JSON.stringify(result)).not.toContain('private');
    expect(reads).toBe(1);
});
