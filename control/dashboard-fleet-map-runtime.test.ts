import { expect, test } from 'bun:test';
import { fleetPositions } from './dashboard-fleet-positions';
import { handleWorkerRequest, type DashboardWorkerApiRuntime } from './dashboard-worker-api';
import type { Bot } from './dashboard-runtime';
import type { WorldPlayerLocation } from '../sdk/player-locations';

function fixture(hosted = true) {
    const bots: Bot[] = ['Scout', 'Ranger', 'Miner', 'Guide'].map(name => ({
        name, status: 'Online', activity: 'Moving', lastActivity: null,
        worldPresence: hosted ? 'Online' : undefined, location: 'X 1, Z 2 · Plane 0',
    }));
    bots[3]!.controlMode = 'agent';
    const diagnostics: string[] = [];
    const runtime = {
        snapshot: async () => ({ bots }),
        commands: { supportsTravel: true },
        botDiagnostics: async (name: string) => {
            diagnostics.push(name);
            if (name === 'Ranger') throw Error('Client unavailable');
            return { reading: { game: { availability: name === 'Miner' ? 'offline' : 'live',
                player: { x: 3100, z: 3300, plane: 1, hp: 90 } } } };
        },
        sessions: { authenticate: async (req: Request) => req.headers.get('Cookie') },
    } as unknown as DashboardWorkerApiRuntime;
    return { runtime, diagnostics };
}

test('fleet positions use one world reading, retain overlapping bots, and never disclose other players', async () => {
    const { runtime, diagnostics } = fixture();
    const players = new Map<string, WorldPlayerLocation>();
    for (const name of ['Scout', 'Ranger', 'Guide', 'Stranger']) {
        players.set(name.toLowerCase(), { name, x: 3000, z: 9400, level: name === 'Guide' ? 2 : 0 });
    }
    let calls = 0;
    const readWorld = async () => ({ players, sampledAt: ++calls });
    const first = await fleetPositions(runtime, readWorld);
    expect(calls).toBe(1);
    expect(first.bots).toEqual([
        { name: 'Scout', mode: 'managed', status: 'online', position: { x: 3000, z: 9400, level: 0 } },
        { name: 'Ranger', mode: 'managed', status: 'online', position: { x: 3000, z: 9400, level: 0 } },
        { name: 'Miner', mode: 'managed', status: 'offline' },
        { name: 'Guide', mode: 'agent', status: 'online', position: { x: 3000, z: 9400, level: 2 } },
    ]);
    players.delete('scout');
    players.get('ranger')!.x++;
    const next = await fleetPositions(runtime, readWorld);
    expect(next.bots[0]).not.toHaveProperty('position');
    expect(next.bots[1]).toHaveProperty('position.x', 3001);
    expect(next.sampledAt).toBe(2);
    expect(diagnostics).toEqual([]);
});

test('local fleets and feed outages use fresh client readings only and isolate individual failures', async () => {
    for (const hosted of [true, false]) {
        const { runtime, diagnostics } = fixture(hosted);
        const result = await fleetPositions(runtime, async () => { expect(hosted).toBe(true); return null; });
        expect(result.source).toBe('client');
        expect(result.bots[0]).toEqual({ name: 'Scout', mode: 'managed', status: 'online', position: { x: 3100, z: 3300, level: 1 } });
        expect(result.bots.map(row => row.status)).toEqual(['online', 'unknown', 'offline', 'unknown']);
        expect(diagnostics).toEqual(['Scout', 'Ranger', 'Miner']);
    }
});

test('fleet map reads are session-only, non-cacheable, and cannot submit commands or select other players', async () => {
    const { runtime, diagnostics } = fixture(false);
    const read = (method: string, signedIn = true) => handleWorkerRequest(new Request(
        'https://fleet.test/bots/activity?view=fleet-positions&bot=Stranger',
        { method, headers: signedIn ? { Cookie: 'test=1' } : {} }), runtime);
    expect((await read('GET', false)).status).toBe(401);
    expect((await read('POST')).status).toBe(405);
    expect(diagnostics).toHaveLength(0);
    const reply = await read('GET');
    expect(reply.headers.get('Cache-Control')).toBe('no-store');
    expect(reply.status).toBe(200);
    const data = await reply.json();
    expect(data.canTravel).toBe(true);
    expect(data.bots).toHaveLength(4);
    expect(JSON.stringify(data)).not.toMatch(/Stranger|hp|activity|X 1,/);
});
