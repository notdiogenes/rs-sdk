import { expect, spyOn, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { mapBookmarks } from './dashboard-map-bookmarks';
import { dashboardWebHandler } from './dashboard-web';

const tile = { x: 3210, z: 3218, level: 2 };
const add = { action: 'add', name: '  Castle bank  ', ...tile };

function client(path = ':memory:') {
    const unexpected = (): never => { throw Error('Unexpected bot access'); };
    const web = dashboardWebHandler(unexpected, unexpected, unexpected, [],
        async req => req.headers.get('Cookie') === 'signed=1' ? 'signed=1' : undefined,
        undefined, undefined, '/fleet', mapBookmarks(path));
    return (body?: object, signed = true, view = 'map-bookmarks', method = body ? 'POST' : 'GET') =>
        web(new Request('https://fleet.test/bots/activity?view=' + view, {
            method, headers: { 'Content-Type': 'application/json', Cookie: signed ? 'signed=1' : '' },
            body: body && JSON.stringify(body),
        }));
}

test('bookmarks and standalone tile checks require sign-in and reject malformed coordinates', async () => {
    const call = client();
    expect((await call(undefined, false)).status).toBe(401);
    expect((await call(add, false)).status).toBe(401);
    expect((await call(undefined, false, 'travel-tile')).status).toBe(401);
    expect((await call(undefined, true, 'travel-tile')).status).toBe(400);
    expect((await call(undefined, true, 'map-bookmarks', 'DELETE')).status).toBe(405);
    for (const edit of [{ name: '   ' }, { name: 'a'.repeat(65) }, { x: 1 }, { z: 3000.2 },
        { level: 4 }, { level: null }, { level: '2' }, { action: 'clear' }]) {
        expect((await call({ ...add, ...edit })).status).toBe(400);
    }
    const response = await call();
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ bookmarks: [] });
});

test('bookmarks survive reopening, keep floors, reject blocked tiles and protect newer edits', async () => {
    const dir = mkdtempSync(join(process.cwd(), '.bookmark-test-'));
    const path = join(dir, 'bookmarks.sqlite');
    const call = client(path);
    const query = async (_: unknown, init?: RequestInit) => {
        const payload = JSON.parse(String(init?.body));
        expect(payload.type).toBe('tile');
        return Response.json({ walkable: payload.x === tile.x });
    };
    const mock = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(query, { preconnect: globalThis.fetch.preconnect }));
    try {
        const check = (x: number) => call(undefined, true, 'travel-tile&x=' + x + '&z=3218&level=0');
        expect(await (await check(tile.x)).json()).toEqual({ status: 'valid' });
        expect(await (await check(3223)).json()).toMatchObject({ status: 'invalid' });
        expect((await call({ ...add, x: 3223, level: 0 })).status).toBe(400);
        expect((await call({ ...add, x: 2700, z: 3000, level: 0 })).status).toBe(400);
        const added = await call(add);
        expect(added.status).toBe(200);
        const saved = { id: 1, name: 'Castle bank', ...tile };
        expect(await (await client(path)()).json()).toEqual({ bookmarks: [saved] });
        expect((await call({ ...add, name: 'Other' })).status).toBe(409);
        expect((await call({ ...add, name: 'castle BANK', level: 0 })).status).toBe(409);
        expect((await call({ ...add, name: 'Courtyard', level: 0 })).status).toBe(200);
        const edit = { id: saved.id, previous: saved.name };
        expect((await call({ ...edit, action: 'rename', name: 'Upstairs' })).status).toBe(200);
        expect((await call({ ...edit, action: 'remove' })).status).toBe(409);
        const removed = await call({ ...edit, previous: 'Upstairs', action: 'remove' });
        expect(await removed.json()).toEqual({ bookmarks: [expect.objectContaining({ level: 0, name: 'Courtyard' })] });
    } finally {
        mock.mockRestore();
        rmSync(dir, { recursive: true, force: true });
    }
}, 20_000);
