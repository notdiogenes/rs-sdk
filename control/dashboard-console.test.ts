import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dashboardSessions } from './dashboard-session';
import { consoleAccess } from './dashboard-console';

const origin = 'https://127-0-0-1.sslip.io';
const password = 'test-only-credential';
const json = { Origin: origin, 'Content-Type': 'application/json' };

async function scenario(run: (f: Awaited<ReturnType<typeof fixture>>) => Promise<void>) {
    const dir = mkdtempSync(join(tmpdir(), 'fleet-console-'));
    try { await run(await fixture(dir)); }
    finally { rmSync(dir, { recursive: true, force: true }); }
}
async function fixture(dir: string) {
    const hash = await Bun.password.hash(password, { algorithm: 'argon2id', memoryCost: 8192, timeCost: 1 });
    await Bun.write(join(dir,'password.json'), JSON.stringify({origin,hash}));
    const sessions = dashboardSessions(dir, async () => origin, 'unused');
    const session = (action: string, cookie = '') => sessions.handle(new Request(origin + '/bots/activity', {
        method: 'POST', headers: { ...json, Cookie: cookie }, body: JSON.stringify({password}),
    }), action);
    const cookie = (await session('login')).headers.get('set-cookie')!.split(';')[0]!;
    const events: unknown[][] = [];
    let account: string | undefined = 'operator';
    let clock = Date.now();
    const gate = consoleAccess(dir,sessions.authenticate, {
        now: () => clock, admin: async () => account, audit: (...args) => events.push(args),
    });
    const call = (payload: object, headers = {} as Record<string,string>) => gate(new Request(origin+'/bots/activity?view=terminal',{
        method:'POST', headers:{...json,Cookie:cookie,...headers},body:JSON.stringify(payload),
    }),false);
    const open = async () => {
        const r = await call({action:'open',password});
        expect(r.status).toBe(200);
        const proof = r.headers.getSetCookie().find(s => s.startsWith('__Secure-fleet-console='))!;
        expect(proof).toContain('Path=/bots/console/; Secure; HttpOnly; SameSite=Strict');
        const data = await r.json();
        expect(data).not.toHaveProperty('proof');
        return { id:data.id, both:cookie+'; '+proof.split(';')[0], idleMs:data.idleMs };
    };
    const access = (cookies:string, headers = {} as Record<string,string>) =>
        gate(new Request(origin+'/internal/console-auth',{headers:{Cookie:cookies,...headers}}),true);
    return { call, open, access, session, cookie, events, dir,
        advance(ms:number) { clock += ms; }, admin(value?:string) { account = value; } };
}

test('requires a dashboard session, matching origin, configured administrator and a fresh password', () =>
    scenario(async f => {
        const payload = {action:'open',password};
        expect((await f.call(payload,{Cookie:''})).status).toBe(401);
        expect((await f.call(payload,{Origin:'https://unrelated.example'})).status).toBe(401);
        expect((await f.call(payload,{'Content-Type':'text/plain'})).status).toBe(415);
        f.admin();
        expect((await f.call(payload)).status).toBe(403);
        f.admin('operator');
        expect((await f.access(f.cookie)).status).toBe(403);
        expect((await f.call({action:'open',password:'wrong'})).status).toBe(403);
        expect((await f.call(payload)).status).toBe(429);
        f.advance(5001);
        const {both,id}=await f.open();
        expect((await f.access(f.cookie)).status).toBe(403);
        expect((await f.access(both)).status).toBe(204);
        const ws={'X-Console-Upgrade':'websocket'};
        expect((await f.access(both,ws)).status).toBe(403);
        expect((await f.access(both,{...ws,Origin:origin})).status).toBe(204);
        expect((await f.call({action:'close',id})).status).toBe(200);
        expect((await f.access(both)).status).toBe(403);
        expect(f.events.map(x=>x[0])).toEqual(['denied','approved','upgrade-approved','closed']);
        const log=JSON.stringify(f.events);
        for (const text of [password,'wrong',f.cookie,both.split('; ')[1]!]) expect(log).not.toContain(text);
    }));

test('polling never extends idle time, activity extends once and hard limit remains in force', () =>
    scenario(async f => {
        const {both,id,idleMs} = await f.open();
        f.advance(idleMs-500);
        expect((await f.access(both)).status).toBe(204);
        expect((await (await f.call({action:'check',id})).json()).remainingMs).toBe(500);
        f.advance(501);
        expect((await f.access(both)).status).toBe(403);
        const next=await f.open();
        for(let i=0;i<11;i++) {
            f.advance(300000);
            expect((await f.call({action:'touch',id:next.id})).status).toBe(200);
        }
        f.advance(300000);
        expect((await f.access(next.both)).status).toBe(403);
        expect(f.events.map(e=>e[0])).toEqual(['approved','idle','approved','expired']);
    }));

test('replacement, removal of administrator privileges and dashboard logout invalidate approval', () =>
    scenario(async f => {
        const first=await f.open();
        f.advance(5001);
        const next=await f.open();
        expect((await f.access(first.both)).status).toBe(403);
        expect((await f.call({action:'close',id:first.id})).status).toBe(403);
        expect((await f.access(next.both)).status).toBe(204);
        f.admin('another');
        expect((await f.access(next.both)).status).toBe(403);
        f.admin('operator');
        expect((await f.access(next.both)).status).toBe(403);
        f.advance(5001);
        const latest=await f.open();
        await f.session('logout',f.cookie);
        expect((await f.access(latest.both)).status).toBe(401);
    }));
