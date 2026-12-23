import { expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { dashboardSessions } from '../control/dashboard-session';
import { dashboardWebHandler } from '../control/dashboard-web';
import { castleHandler } from './management';

test('only signed-in Fleet Desk sessions can reach the fixed Castle Wars actions', async () => {
    const directory = await mkdtemp(join(process.cwd(), '.castle-auth-'));
    const origin = 'https://127-0-0-1.sslip.io';
    const endpoint = origin + '/bots/activity?view=castle-wars';
    const sessions = dashboardSessions(directory, async () => origin, join(directory, 'enrollment.json'));
    const sent: string[] = [];
    let release!: () => void;
    const api = castleHandler(sessions.authenticate, async cmd => {
        sent.push(cmd);
        if (cmd === 'stop') await new Promise<void>(resolve => { release = resolve; });
        return { state: 'inactive', pid: 0, memory: 0 };
    });
    const unused = () => { throw Error('Unexpected fallback to fleet worker'); };
    const route = dashboardWebHandler(unused, unused, unused, [], sessions.authenticate);
    try {
        const password = 'local-test-only';
        const hash = await Bun.password.hash(password, { algorithm: 'argon2id' });
        await Bun.write(join(directory, 'password.json'), JSON.stringify({ hash, origin }));
        const headers = { 'Content-Type': 'application/json', Origin: origin, 'X-Fleet-Action': 'castle-wars' };
        const login = await sessions.handle(new Request(origin, { method: 'POST', headers, body: JSON.stringify({ password }) }), 'login');
        const cookie = login.headers.get('Set-Cookie')!.split(';')[0]!;
        const signed = { ...headers, Cookie: cookie };
        const post = (body: object, h: Record<string, string> = signed) =>
            api(new Request(endpoint, { method: 'POST', headers: h, body: JSON.stringify(body) }));
        const action = { action: 'start' };
        expect((await route(new Request(endpoint))).status).toBe(401);
        expect((await route(new Request(endpoint, {method: 'POST', headers, body: JSON.stringify(action)}))).status).toBe(401);
        expect((await post(action, { ...headers, Authorization: 'Bearer worker' })).status).toBe(401);
        expect((await post(action, { ...signed, Origin: 'https://other.example' })).status).toBe(401);
        expect((await post(action, { ...signed, Origin: '' })).status).toBe(401);
        expect((await post(action, { ...signed, 'X-Fleet-Action': '' })).status).toBe(403);
        expect((await post(action, { ...signed, 'Content-Type': 'text/plain' })).status).toBe(415);
        expect((await api(new Request(endpoint + '&demo=1', {headers: signed}))).status).toBe(400);
        expect((await api(new Request(endpoint, {method:'DELETE', headers: signed}))).status).toBe(405);
        for (const body of [{}, { action:'status' }, { action:'start\nstop' }, { ...action, unit: 'other' }, { action:'update', url:'other' }]) {
            expect((await post(body)).status).toBe(400);
        }
        expect(sent).toEqual([]);
        expect((await api(new Request(endpoint, {headers: signed}))).status).toBe(200);
        for (const action of ['update', 'start', 'restart']) expect((await post({action})).status).toBe(200);
        const stop = post({action:'stop'});
        for (let i = 0; i < 100 && !release; i++) await Bun.sleep(2);
        expect((await post(action)).status).toBe(409);
        release();
        expect((await stop).status).toBe(200);
        expect(sent).toEqual(['status','update','start','restart','stop']);
        await sessions.handle(new Request(origin, {method:'POST',headers:signed,body:'{}'}), 'logout');
        expect((await post(action)).status).toBe(401);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});
