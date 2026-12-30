import { expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { publicPvpHandler } from './dashboard-public-pvp';
import { pvpHandler } from './dashboard-pvp';

const base = 'https://example.test/pvp';
const action = { Origin: 'https://example.test', 'X-Fleet-Action': 'pvp' };
const request = (op?: string, method = 'GET', token = '', headers = {}) =>
    new Request(base + (op ? '?op=' + op : ''), { method, headers: { ...headers, ...(token ? {Cookie: token} : {}) } });
const post = (op: string, token = '', headers = action) => request(op, 'POST', token, headers);
const cookie = (response: Response) => response.headers.get('Set-Cookie')!.split(';')[0];

test('guest sessions isolate world operations, protect archives, and expire independently', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'guest-pvp-'));
    let time = 1000;
    const launches: { dir: string; calls: string[]; active: boolean; end: () => void }[] = [];
    const handle = publicPvpHandler(folder, { now: () => time, createArena(dir, end) {
        const world = { dir, calls: [] as string[], active: false, end };
        launches.push(world);
        const arena = async (req: Request) => {
            const op = new URL(req.url).searchParams.get('op')!;
            world.calls.push(op);
            if (op === 'start') world.active = true;
            return Response.json({ state: 'Running', world: launches.indexOf(world) });
        };
        return Object.assign(arena, { stop() { world.active = false; end(); }, active: () => world.active });
    } });
    try {
        expect(await (await handle(request())).text()).toContain('No account required');
        expect((await handle(request('status'))).status).toBe(200);
        expect((await handle(request('start'))).status).toBe(405);
        expect((await handle(post('start', '', { ...action, Origin: 'https://wrong.test' }))).status).toBe(403);
        expect((await handle(post('start', '', { Origin: action.Origin } as typeof action))).status).toBe(403);
        expect(launches).toHaveLength(0);
        const first = await handle(post('start'));
        const second = await handle(post('start'));
        const a = cookie(first), b = cookie(second);
        expect(a).not.toBe(b);
        expect(first.headers.get('Set-Cookie')).toContain('Path=/pvp; HttpOnly; Secure; SameSite=Strict');
        expect((await handle(post('start'))).status).toBe(429);
        expect((await handle(post('start', a))).status).toBe(200);
        expect(launches).toHaveLength(2);
        expect(launches[0]!.dir).not.toBe(launches[1]!.dir);
        expect((await (await handle(request('state', 'GET', a))).json()).world).toBe(0);
        expect((await (await handle(request('state', 'GET', b))).json()).world).toBe(1);
        expect((await handle(post('restart', a))).ok).toBe(true);
        expect(launches[1]!.calls).not.toContain('restart');
        expect((await handle(post('restart', a))).status).toBe(429);
        expect((await handle(post('send'))).status).toBe(410);
        expect((await handle(request('play', 'GET'))).headers.get('Location')).toBe('/pvp');
        for (const op of ['history', 'matches', 'export', 'stop', 'audit', 'terminal']) {
            expect((await handle(request(op, 'GET', a))).status).toBe(404);
            expect((await handle(post(op, a))).status).toBe(404);
        }
        expect((await handle(new Request('https://example.test/bots/activity?view=pvp', { headers: {Cookie:a} }))).status).toBe(404);
        expect((await handle(post('leave', a))).ok).toBe(true);
        expect(launches[0]!.active).toBe(false);
        expect(launches[1]!.active).toBe(true);
        expect((await handle(request('state', 'GET', a))).status).toBe(410);
        const c = cookie(await handle(post('start')));
        time += 85_000;
        expect((await handle(request('state', 'GET', c))).ok).toBe(true);
        time += 6000;
        expect((await handle(request('state', 'GET', b))).status).toBe(410);
        expect((await handle(request('state', 'GET', c))).ok).toBe(true);
        // Continued use cannot bypass the 30-minute lifetime.
        for (let i = 0; i < 21; i++) {
            time += 80_000;
            await handle(request('status', 'GET', c));
        }
        time += 30_000;
        expect((await handle(request('state', 'GET', c))).status).toBe(410);
        expect(launches.every(l => !l.active)).toBe(true);
    } finally {
        for (const world of launches) if (world.active) world.end();
        rmSync(folder, {recursive: true, force: true});
    }
});

test('completed guest recordings survive handler restart and only authenticated history reads them', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'guest-archive-'));
    try {
        const dir = join(folder, 'guests', 'session-' + crypto.randomUUID());
        mkdirSync(dir, {recursive:true});
        const fighter = {damage:30,dps:3,hp:69,prayer:44,styles:{}};
        let newest = '';
        for (let i = 0; i < 66; i++) {
            newest = String(1760000000000 + i) + '-' + crypto.randomUUID();
            const summary = {id:newest, start:1760000000000, human:fighter, bot:fighter, opponent:'break-contact',
                mode:'deathmatch', level:30, ticks:25, outcome:'Double KO', safety:50, valid:true};
            writeFileSync(join(dir,newest+'.json'), '{"summary":'+JSON.stringify(summary)+',\n"frames":[],"rolls":[]}\n');
        }
        writeFileSync(join(dir, newest + '.json.tmp'), 'unfinished');
        const guest = publicPvpHandler(folder);
        const privateGuest = pvpHandler(async () => undefined, folder);
        const admin = pvpHandler(async () => 'authorized', folder);
        const history = 'https://example.test/bots/activity?view=pvp&op=';
        expect(readdirSync(dir)).toHaveLength(64);
        expect((await guest(request('export&id=' + newest))).status).toBe(404);
        expect((await privateGuest(new Request(history+'history'))).status).toBe(401);
        expect((await privateGuest(new Request(history+'export&id='+newest))).status).toBe(401);
        const matches = (await (await admin(new Request(history+'matches'))).json()).matches;
        expect(matches).toHaveLength(64);
        expect(matches[0].id).toBe(newest);
        expect(matches[0].guest).toBe(true);
        expect((await (await admin(new Request(history+'history'))).text()).includes('· Guest')).toBe(true);
        expect((await (await admin(new Request(history+'export&id='+newest))).json()).summary.id).toBe(newest);
    } finally { rmSync(folder, {recursive:true, force:true}); }
});

import { dashboardWebHandler } from './dashboard-web';

test('the production dashboard router exposes the direct guest game screen to a signed-out visitor', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'guest-router-'));
    const unexpected = () => { throw Error('Unauthenticated routes must not read Fleet state'); };
    const handle = dashboardWebHandler(unexpected, unexpected, unexpected, [], async () => undefined,
        undefined, undefined, undefined, undefined, folder);
    try {
        const page = await (await handle(new Request(base))).text();
        expect(page).toContain('<canvas');
        expect(page).toContain("start('start', true)");
        expect(page).not.toContain('id="private-history"');
        expect(page).not.toContain('id="play"');
        const guestCookie = {Cookie: '__Secure-rs-sdk-pvp=' + 'a'.repeat(64)};
        expect(await (await handle(new Request('https://example.test/bots', {headers:guestCookie}))).text()).toContain('Sign in');
        for (const op of ['history','matches','export','play','status','start','stop','public-status','public-enable','public-disable']) {
            const method = ['start','stop','public-enable','public-disable'].includes(op) ? 'POST' : 'GET';
            expect((await handle(new Request('https://example.test/bots/activity?view=pvp&op='+op,
                {method, headers:{...action,...guestCookie}}))).status).toBe(401);
        }
        expect((await handle(request('history'))).status).toBe(404);
        expect((await handle(new Request('https://example.test/pvp/other'))).status).toBe(404);
        expect((await handle(request('start','GET'))).status).toBe(405);
    } finally { rmSync(folder, {recursive:true,force:true}); }
});

test('authenticated public toggle persists, closes guests, blocks every public operation and preserves records', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'guest-toggle-'));
    const launches: {active:boolean; dir:string}[] = [];
    const options = {createArena(dir: string, end: () => void) {
        const world = {active: false, dir}; launches.push(world);
        return Object.assign(async () => { world.active = true; return Response.json({state:'Running'}); },
            {active: () => world.active, stop() { world.active = false; end(); }});
    }};
    const handle = publicPvpHandler(folder, options);
    const admin = async (request: Request) => request.headers.get('Cookie') === 'admin=yes' &&
        (request.method === 'GET' || request.headers.get('Origin') === action.Origin) ? 'authorized' : undefined;
    const control = (op: string, method = 'GET', authorized = true, extra = action) => handle.control(
        new Request('http://127.0.0.1:3721/bots/activity?view=pvp&op=public-' + op,
            {method, headers:{...extra, Cookie: authorized ? 'admin=yes' : ''}}), admin);
    try {
        expect((await (await control('status')).json()).enabled).toBe(true);
        const token = cookie(await handle(post('start')));
        const id = String(1760000000000) + '-' + crypto.randomUUID();
        const saved = join(launches[0]!.dir, id + '.json');
        writeFileSync(saved, 'saved fight');
        expect((await control('disable','POST',false)).status).toBe(401);
        expect((await control('disable','GET')).status).toBe(405);
        expect((await control('disable','POST',true,{...action,Origin:'https://wrong.test'})).status).toBe(401);
        expect((await control('disable','POST',true,{...action,'X-Fleet-Action':'wrong'})).status).toBe(403);
        expect(launches[0]!.active).toBe(true);
        expect((await (await control('disable','POST')).json()).enabled).toBe(false);
        expect(launches[0]!.active).toBe(false);
        expect(Bun.file(saved).size).toBeGreaterThan(0);
        expect((await handle(request())).status).toBe(503);
        expect((await handle(post('start'))).status).toBe(503);
        expect((await handle(request('state','GET',token))).status).toBe(410);
        for (const op of ['status','play','asset','client','worker','bridge','midi'])
            expect((await handle(request(op,'GET',token))).status).toBe(503);
        for (const op of ['fight','reset','restart','open','send','assets','read','close','leave'])
            expect((await handle(post(op,token))).status).toBe(503);
        expect((await handle(request('history','GET',token))).status).toBe(404);
        const restarted = publicPvpHandler(folder, options);
        expect((await restarted(request())).status).toBe(503);
        expect((await (await restarted.control(new Request('https://example.test/bots/activity?view=pvp&op=public-status',
            {headers:{Cookie:'admin=yes'}}), admin)).json()).enabled).toBe(false);
        expect((await (await control('enable','POST')).json()).enabled).toBe(true);
        expect((await handle(request())).status).toBe(200);
        expect((await handle(request('state','GET',token))).status).toBe(410);
        expect((await handle(post('start',token))).status).toBe(200);
        expect(launches).toHaveLength(2);
        expect(launches[0]!.dir).not.toBe(launches[1]!.dir);
        await control('disable','POST');
        expect(Bun.file(saved).size).toBeGreaterThan(0);
    } finally { rmSync(folder, {recursive:true,force:true}); }
});

test('real dashboard router controls public availability only after authentication', async () => {
    const folder = mkdtempSync(join(tmpdir(),'guest-router-toggle-'));
    const unexpected = () => { throw Error('Toggle must not touch the fleet worker'); };
    const handle = dashboardWebHandler(unexpected, unexpected, unexpected, [], async req =>
        req.headers.get('Cookie') === 'admin=yes' ? 'authorized' : undefined,
        undefined, undefined, undefined, undefined, folder);
    const call = (op:string, method='GET', auth=true) => handle(new Request(
        'https://example.test/bots/activity?view=pvp&op=public-'+op,
        {method,headers:{...action,...(auth?{Cookie:'admin=yes'}:{})}}));
    try {
        expect((await call('disable','POST',false)).status).toBe(401);
        expect((await call('disable','POST')).status).toBe(200);
        expect((await handle(request())).status).toBe(503);
        expect((await call('enable','POST')).status).toBe(200);
        expect((await handle(request())).status).toBe(200);
        expect((await handle(request('public-disable'))).status).toBe(404);
    } finally { rmSync(folder,{recursive:true,force:true}); }
});
