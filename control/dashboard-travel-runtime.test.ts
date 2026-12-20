import { expect, spyOn, test } from 'bun:test';
import { gunzipSync } from 'node:zlib';
import { initPathfinding } from '../sdk/pathfinding';
import { handlePathfindingRequest } from '../sdk/pathfinding-server';
import { warmToolkitPlanner } from '../sdk/navgrid/planner-engine';
import { handleToolkitPlannerRequest } from '../sdk/navgrid/planner-service';
import { dashboardWebHandler } from './dashboard-web';
import { handleWorkerRequest, type DashboardWorkerApiRuntime } from './dashboard-worker-api';
import { readMapSquare } from './dashboard-travel-map';
import { outstanding, routeReadiness } from './dashboard-travel-route';

const tile = (x: number, z: number, level = 0) => ({ x, z, level });

function fixture() {
    const state = {
        availability: 'live', player: { x: 3166, z: 3222, plane: 0 },
        carried: [] as number[], worn: [] as number[], complete: false,
    };
    const gear = (ids: number[]) => ({ availability: 'live', items: ids.map(id => ({ id, count: 1, name: 'Dramen staff' })) });
    const runtime = {
        botProfile: async (name: string) => name === 'A Scout' ? { name } : null,
        botDiagnostics: async () => ({ reading: { game: state } }),
        inventory: async () => gear(state.carried),
        equipment: async () => gear(state.worn),
        recordStats: () => ({ skills: { levels: { Magic: 1 } }, journal: { progress: { 7352: state.complete ? 'complete' : 'not-started' } } }),
    } as unknown as DashboardWorkerApiRuntime;
    const unexpected = (): never => { throw Error('Unexpected dashboard operation'); };
    const web = dashboardWebHandler(req => handleWorkerRequest(req, runtime), unexpected, unexpected, [],
        async req => req.headers.has('Cookie') ? 'fixture=1' : undefined, undefined, undefined, '/fleet');
    const call = (query: string, method = 'GET', signedIn = true) => web(new Request('https://fleet.test/bots/activity?view=' + query,
        { method, headers: signedIn ? { Cookie: 'fixture=1' } : {} }));
    const preview = async (x: number, z: number, level = 0) => {
        const reply = await call('travel-route&bot=A%20Scout&x=' + x + '&z=' + z + '&level=' + level);
        expect(reply.status).toBe(200);
        return reply.json();
    };
    return { state, call, preview };
}

test('travel map and route are authenticated, read-only and validate the bot and entire tile', async () => {
    const { call } = fixture();
    for (const view of ['travel-map', 'travel-route']) {
        expect((await call(view, 'GET', false)).status).toBe(401);
        expect((await call(view, 'POST')).status).toBe(405);
    }
    expect((await call('travel-route&bot=Unknown')).status).toBe(404);
    for (const suffix of ['x=1', 'x=3100&z=3200&level=4', 'x=3100&z=3218.1&level=0', 'x=&z=3000&level=0']) {
        expect((await call('travel-route&bot=A%20Scout&' + suffix)).status).toBe(400);
    }
    expect(await (await call('travel-route&bot=A%20Scout')).json()).toEqual({ from: tile(3166, 3222) });
});

test('RS World sheets cover surface, underground and upper floors with a matching overview', async () => {
    const { call } = fixture();
    const index = await call('travel-map');
    const { sheets } = JSON.parse(gunzipSync(await index.arrayBuffer()).toString()) as {
        sheets: { level: number; x: number; z: number; size: number; id: string }[];
    };
    for (const position of [tile(3011, 3355), tile(3152, 9578), tile(3222, 3218, 2)]) {
        for (const size of [256, 1024]) {
            const matches = sheets.filter(sheet => sheet.size === size && sheet.level === position.level &&
                sheet.x === Math.floor(position.x / size) * size && sheet.z === Math.floor(position.z / size) * size);
            expect(matches).toHaveLength(1);
            const path = 'travel-map&sheet=' + matches[0]!.id;
            expect((await call(path, 'GET', false)).status).toBe(401);
            const image = await call(path);
            expect(image.headers.get('Content-Type')).toBe('image/webp');
            expect(image.headers.get('Cache-Control')).toContain('private');
            const data = Buffer.from(await image.arrayBuffer());
            expect(data.toString('ascii', 8, 16)).toBe('WEBPVP8L');
            expect(data.readUInt32LE(4) + 8).toBe(data.length);
            // VP8L encodes width and height minus one in two 14-bit fields.
            const dimensions = data.readUInt32LE(21);
            expect([dimensions & 16383, (dimensions >>> 14) & 16383]).toEqual([1023, 1023]);
        }
    }
    expect((await call('travel-map&sheet=../dashboard-web.ts')).status).toBe(404);
});

test('bridge flags move the playable deck down one floor without creating floors from roof flags', () => {
    const layers = readMapSquare('==== MAP ====\n0 3 4: o6 f1 u48\n1 3 4: o35 f2\n2 3 4: f24\n==== LOC ====\n0 3 4: 11 10');
    expect(layers.map(layer => layer[4 * 64 + 3])).toEqual([35, 0, 0, 0]);
});

test('the game map distinguishes ocean, off-map space and a mapped bank', async () => {
    const { call, preview } = fixture();
    const response = await call('travel-map');
    const atlas = JSON.parse(gunzipSync(await response.arrayBuffer()).toString());
    expect(atlas.labels).toContainEqual(expect.objectContaining({ name: 'Lumbridge', x: 3239, z: 3233 }));
    expect(atlas.sheets).toContainEqual(expect.objectContaining({ level: 0, x: 3072, z: 9472, size: 256 }));
    expect(await preview(2700, 3000)).toMatchObject({ status: 'invalid', message: 'Water or lava blocks this tile.' });
    expect(await preview(3222, 8100)).toMatchObject({ status: 'invalid' });
    expect(await preview(3222, 3218, 3)).toMatchObject({ status: 'invalid' });
}, 20_000);

test('all named travel destinations and banks have valid arrival tiles independent of map lettering', async () => {
    initPathfinding();
    const { call } = fixture();
    const index = await call('travel-map');
    const { labels, destinations, banks } = JSON.parse(gunzipSync(await index.arrayBuffer()).toString());
    expect(destinations).toHaveLength(labels.length);
    expect(destinations).toContainEqual(expect.objectContaining({ name: 'Varrock', group: 'Cities & towns', ...tile(3213, 3424) }));
    expect(destinations).toContainEqual(expect.objectContaining({ name: 'Fishing Guild', group: 'Guilds' }));
    expect(destinations).toContainEqual(expect.objectContaining({ name: 'Karamja', group: 'Regions' }));
    expect(destinations).toContainEqual(expect.objectContaining({ name: 'Coal Trucks', group: 'Landmarks' }));
    const intercept = async (...[url, init]: Parameters<typeof globalThis.fetch>) => handlePathfindingRequest(new Request(url, init));
    const transport = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(intercept, { preconnect: globalThis.fetch.preconnect }));
    try {
        const mapOnly = [];
        for (const { name, x, z, level = 0, mapOnly: unavailable } of [...destinations, ...banks]) {
            if (unavailable) { mapOnly.push(name); continue; }
            const response = await call('travel-tile&x=' + x + '&z=' + z + '&level=' + level);
            expect(await response.json(), name).toEqual({ status: 'valid' });
        }
        expect(mapOnly).toEqual(["Fenkenstrain's Castle"]);
    } finally { transport.mockRestore(); }
}, 30_000);

test('route preview checks live gear, a quest gate and the exact endpoint without issuing a command', async () => {
    initPathfinding();
    warmToolkitPlanner();
    const { preview, state } = fixture();
    let stopShort = false;
    const intercept = async (...[url, init]: Parameters<typeof globalThis.fetch>) => {
        const request = new Request(url, init);
        if (request.url.endsWith('/query')) {
            expect(init && 'unix' in init && init.unix).toBe('/fleet/pathfinding.sock');
            if (stopShort && JSON.parse(String(init?.body)).type === 'route') return Response.json({ waypoints: [] });
            return handlePathfindingRequest(request);
        }
        expect(init && 'unix' in init && init.unix).toBe('/fleet/toolkit.sock');
        return handleToolkitPlannerRequest(request);
    };
    const transport = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(intercept, { preconnect: globalThis.fetch.preconnect }));
    try {
        state.availability = 'stale';
        expect(await preview(3152, 9578)).toMatchObject({ from: null, status: 'unknown' });
        state.availability = 'live';
        state.carried = [772];
        const gated = await preview(3152, 9578);
        expect(gated).toMatchObject({ status: 'requirements', needs: ['Equip Dramen staff.'] });
        expect(gated.legs[0].start).toEqual(tile(3166, 3222));
        expect(gated.legs[0].landing).toEqual(tile(3220, 9592));
        expect(gated.legs[1].points.at(-1)).toEqual([3152, 9578]);
        expect(gated.pack).toBeUndefined();
        state.carried = [];
        state.worn = [772];
        expect(await preview(3152, 9578)).toMatchObject({ status: 'ready', needs: [] });
        state.player = { x: 3047, z: 3235, plane: 0 };
        expect((await preview(2834, 3335)).needs).toEqual(['Bank Dramen staff before boarding for Entrana.']);
        state.worn = [];
        state.player = { x: 2559, z: 3299, plane: 0 };
        expect((await preview(2556, 3299)).needs).toEqual(['Complete Biohazard.']);
        state.complete = true;
        expect(await preview(2556, 3299)).toMatchObject({ status: 'ready', needs: [] });
        state.player = { x: 3222, z: 3218, plane: 0 };
        expect((await preview(3185, 3436)).legs[0].points.at(-1)).toEqual([3185, 3436]);
        expect((await preview(3223, 3218)).legs[0].points.at(-1)).toEqual([3223, 3218]);
        state.carried = [1712, 2552, 3853];
        const edgeville = await preview(3087, 3496);
        expect(edgeville.status).toBe('ready');
        expect(edgeville.legs.map((leg: { via?: string }) => leg.via).filter(Boolean)).toEqual([]);
        stopShort = true;
        expect((await preview(3223, 3218)).status).toBe('unrouted');
    } finally {
        transport.mockRestore();
    }
}, 30_000);

test('the checklist totals fares, keeps the highest skill and omits satisfied requirements', () => {
    const p = { ...tile(1, 2), dest: tile(3, 4) };
    expect(outstanding([{ waypoints: [], portal: { ...p, req: { quests: ['dragon'] } } }], {},
        { from: null, journal: { 7350: 'complete' } })).toEqual(['Verify Dragon Slayer completion (journal unreported).']);
    const { needs, checklist } = routeReadiness([
        { waypoints: [], portal: { ...p, req: { coins: 30, items: [1590], stats: { woodcutting: 10 }, questsStarted: ['troll'] } } },
        { waypoints: [], portal: { ...p, req: { coins: 875, stats: { woodcutting: 34 }, questsStarted: ['waterfall'] } } },
    ], { coins: 50, items: [1590], stats: { woodcutting: 8 }, questsStarted: ['troll'] }, { from: null, journal: { 7350: 'not-started' } });
    expect(checklist).toEqual({
        baseFare: 905, fare: 905, coins: 50, skills: [{ name: 'woodcutting', required: 34, current: 8 }],
    });
    expect(needs).toEqual(['Bring 855 more gp (905 gp total).', 'Start Waterfall Quest.', 'Woodcutting 34 (currently 8).']);
});

test('route preview separates the fare from conditional admission and reports unknown skills', () => {
    const p = { ...tile(1, 2), dest: tile(3, 4) };
    const result = routeReadiness([
        { waypoints: [], portal: { ...p, req: { coins: 30 } } },
        { waypoints: [], portal: { ...p, req: { coins: 875, stats: { agility: 12 } },
            action: { kind: 'npc', npc: 1, npcOp: 1, then: 'land', probeAdmission: true } } },
    ], { coins: 30 }, { from: null });
    expect(result.checklist).toEqual({
        baseFare: 30, fare: 905, coins: 30, skills: [{ name: 'agility', required: 12, current: null }],
    });
    expect(result.needs).toEqual(['Bring 875 more gp (905 gp total) if admission is unpaid.', 'Agility 12 (level unknown).']);
});
