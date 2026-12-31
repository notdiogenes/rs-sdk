import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { publicPvpHandler } from './dashboard-public-pvp';
import { pvpHandler } from './dashboard-pvp';

const base = 'https://example.test/pvp';
const action = { Origin: 'https://example.test', 'X-Fleet-Action': 'pvp' };
const request = (op?: string, method = 'GET', token = '', headers = {}) =>
    new Request(base + (op ? '?op=' + op : ''), { method, headers: { ...headers, ...(token ? {Cookie: token} : {}) } });
const post = (op: string, token = '', headers: Record<string, string> = action) => request(op, 'POST', token, headers);
const cookie = (response: Response) => {
    const value = response.headers.get('Set-Cookie')?.split(';')[0];
    if (!value) throw Error('Expected a PvP guest cookie');
    return value;
};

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
        const third = cookie(await handle(post('start')));
        expect((await handle(post('start', a))).status).toBe(200);
        expect(launches).toHaveLength(3);
        expect(await (await handle(request('online'))).json()).toEqual({online:3});
        expect((await handle(post('leave',third))).ok).toBe(true);
        expect(await (await handle(request('online'))).json()).toEqual({online:2});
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
        expect(matches[0].ip).toBeUndefined(); // Old recordings have no address metadata.
        expect((await (await admin(new Request(history+'history'))).text()).includes('· Guest')).toBe(true);
        expect((await (await admin(new Request(history+'export&id='+newest))).json()).summary.id).toBe(newest);
    } finally { rmSync(folder, {recursive:true, force:true}); }
});

test('guest fight history retains the observed start-time IP privately and removes it with the last fight', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'guest-history-ip-'));
    let time = 1760000000000;
    const worlds: {dir: string; active: boolean}[] = [];
    const handle = publicPvpHandler(folder, {now: () => time, createArena(dir, end) {
        const world = {dir, active: false}; worlds.push(world);
        return Object.assign(async () => {world.active = true; return Response.json({state:'Running'});},
            {active: () => world.active, stop() {world.active = false; end();}});
    }});
    const history = 'https://example.test/bots/activity?view=pvp&op=';
    const admin = pvpHandler(async () => 'authorized', folder);
    const unauthenticated = pvpHandler(async () => undefined, folder);
    const fighter = {damage:30,dps:3,hp:69,prayer:44,styles:{}};
    function fight(dir: string, start: number, end = time) {
        const id = String(end) + '-' + crypto.randomUUID();
        const summary = {id, start, human:fighter, bot:fighter, opponent:'break-contact', mode:'deathmatch',
            level:30, ticks:25, outcome:'Double KO', safety:50, valid:true};
        writeFileSync(join(dir, id+'.json'), '{"summary":'+JSON.stringify(summary)+',\n"frames":[],"rolls":[]}\n');
        return id;
    }
    const trusted = (ip: string) => ({...action, 'X-RS-PvP-Client-IP': ip});
    let a = '', b = '', c = '';
    try {
        a = cookie(await handle(post('start', '', trusted('192.0.2.10'))));
        b = cookie(await handle(post('start', '', {...action,'X-Forwarded-For':'203.0.113.5'})));
        c = cookie(await handle(post('start', '', trusted('192.0.2.20'))));
        const firstStart = time;
        time += 1000;
        const beforeIp = fight(worlds[1]!.dir, firstStart);
        expect((await handle(request('state','GET',a,trusted('2001:db8::4')))).ok).toBe(true);
        expect((await handle(request('state','GET',b,trusted('203.0.113.10')))).ok).toBe(true);
        time += 1000;
        const first = fight(worlds[0]!.dir, firstStart);
        const second = fight(worlds[0]!.dir, time);
        const late = fight(worlds[1]!.dir, time);
        expect((await handle(request('state','GET',a,trusted('not-an-address')))).ok).toBe(true);
        expect(statSync(join(worlds[0]!.dir,'guest-ips.json')).mode & 0o777).toBe(0o600);
        const active = (await (await admin(new Request(history+'matches'))).json()).matches;
        expect(active.find((m: {id:string}) => m.id === first).ip).toBe('192.0.2.10');
        expect(active.find((m: {id:string}) => m.id === second).ip).toBe('2001:db8::4');
        expect(active.find((m: {id:string}) => m.id === beforeIp).ip).toBeUndefined();
        expect(active.find((m: {id:string}) => m.id === late).ip).toBe('203.0.113.10');
        expect(await (await handle(request('online'))).json()).toEqual({online:3});
        expect((await (await handle(request('state','GET',a))).text())).not.toContain('192.0.2.10');
        expect((await handle(request('matches','GET',a))).status).toBe(404);
        expect((await unauthenticated(new Request(history+'matches',{headers:{Cookie:a}}))).status).toBe(401);
        expect((await unauthenticated(new Request(history+'history',{headers:{Cookie:a}}))).status).toBe(401);
        for (const token of [a,b,c]) await handle(post('leave',token));
        expect(existsSync(worlds[2]!.dir)).toBe(false); // No completed fight => no retained IP.
        publicPvpHandler(folder); // Recover the archive across a fresh handler.
        const html = await (await admin(new Request(history+'history'))).text();
        expect(html).toContain('Guest IP: 192.0.2.10');
        expect(html).toContain('Guest IP: 2001:db8::4');
        expect(html).toContain('Guest IP: 203.0.113.10');
        expect(html).not.toContain('203.0.113.5');
        const exported = await (await admin(new Request(history+'export&id='+first))).text();
        expect(exported).not.toContain('192.0.2.10');
        expect(JSON.parse(exported).summary.id).toBe(first);
        rmSync(join(worlds[0]!.dir, first+'.json'));
        rmSync(join(worlds[0]!.dir, second+'.json'));
        publicPvpHandler(folder);
        expect(existsSync(worlds[0]!.dir)).toBe(false);
        expect(existsSync(join(worlds[1]!.dir,'guest-ips.json'))).toBe(true);
    } finally {
        for (const token of [a,b,c]) if (token) await handle(post('leave',token));
        rmSync(folder,{recursive:true,force:true});
    }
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
        for (const op of ['online','status','play','asset','client','worker','bridge','midi'])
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

test('online count is public, but IPs and sampled fight details are administrator only; no fixed guest cap', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'guest-online-'));
    let time = 1000;
    const worlds: {calls: string[]; active: boolean; end: () => void}[] = [];
    const handle = publicPvpHandler(folder, {now: () => time, createArena(_dir, end) {
        const world = {calls: [] as string[], active: false, end};
        worlds.push(world);
        return Object.assign(async (req: Request) => {
            const op = new URL(req.url).searchParams.get('op')!;
            world.calls.push(op);
            if (op === 'start') world.active = true;
            if (op === 'state') return Response.json({
                phase:'fighting', group:'break-contact', opponent:'Bot', deathmatch:false, deep:true, mid:true,
                ladder:{names:{'break-contact':'Tribrid v14 · Break Contact'}}, safety:50, ticks:35,
                score:{wins:1,losses:0,escapes:2,draws:0}, recording:'recording', private:'not forwarded'
            });
            return Response.json({state:'Running'});
        }, {active:() => world.active, stop() {world.active=false; end();}});
    }});
    const status = (auth = true) => handle.control(new Request('https://example.test/bots/activity?view=pvp&op=public-status',
        {headers:auth?{Cookie:'admin=yes'}:{Cookie:'guest'}}), async req => req.headers.get('Cookie')==='admin=yes'?'local':undefined);
    const count = async () => (await (await handle(request('online'))).json()).online;
    try {
        expect(await count()).toBe(0);
        expect(await (await handle(request())).text()).toContain('There are currently 0 people playing!');
        const a = cookie(await handle(post('start', '', {...action,'X-RS-PvP-Client-IP':'192.0.2.1','X-Forwarded-For':'203.0.113.9'})));
        expect(await count()).toBe(1);
        expect((await (await handle(request())).text())).toContain('There is currently 1 person playing!');
        const b = cookie(await handle(post('start', '', {...action,'X-RS-PvP-Client-IP':'2001:db8::4'})));
        const c = cookie(await handle(post('start', '', {...action,'X-RS-PvP-Client-IP':'invalid','X-Forwarded-For':'198.51.100.2'})));
        const d = cookie(await handle(post('start')));
        const e = cookie(await handle(post('start')));
        expect([a,b,c,d,e].every(Boolean)).toBe(true);
        expect(await count()).toBe(5);
        expect(await (await handle(request('online', 'GET', a))).json()).toEqual({online:5});
        const rendered = await (await handle(request())).text();
        expect(rendered).toContain('There are currently 5 people playing!');
        expect(rendered).not.toContain('192.0.2.1');
        expect(await (await handle(request('state','GET',a))).json()).toHaveProperty('private','not forwarded');
        const samples = worlds[0]!.calls.length;
        const admin = await (await status()).json();
        expect(admin.online).toBe(5);
        expect(admin.guests.map((g:{ip:string}) => g.ip)).toEqual(['192.0.2.1','2001:db8::4',null,null,null]);
        expect(admin.guests[0].fight).toMatchObject({phase:'fighting',model:'Tribrid v14 · Break Contact',level:22,
            mode:'Escape',safety:50,ticks:35,score:{wins:1,losses:0,escapes:2,draws:0},recording:'recording'});
        expect(admin.guests[0].fight).not.toHaveProperty('private');
        expect(admin.guests[0].fight).not.toHaveProperty('ladder');
        expect(JSON.stringify(admin)).not.toContain(a);
        expect(worlds[0]!.calls).toHaveLength(samples);
        expect((await status(false)).status).toBe(401);
        expect((await handle(request('public-status'))).status).toBe(404);
        expect((await handle(post('online',a))).status).toBe(405);
        expect((await handle(post('start',a))).ok).toBe(true);
        expect(await count()).toBe(5);
        time += 1000;
        await handle(request('state','GET',a,{'X-RS-PvP-Client-IP':'192.0.2.11'}));
        expect((await (await status()).json()).guests[0].ip).toBe('192.0.2.11');
        await handle(post('leave',c));
        expect(await count()).toBe(4);
        time += 89_000;
        expect(await count()).toBe(1);
        time += 1000;
        expect(await count()).toBe(0);
        expect(worlds.every(w => !w.active)).toBe(true);
    } finally {
        for (const w of worlds) if (w.active) w.end();
        rmSync(folder,{recursive:true,force:true});
    }
});
