import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { registerFleetSession } from '../server/gateway/gateway';
import { openFleetGateway, readFleetGateway } from './fleet-gateway';
import { localGatewayActive } from './dashboard-live-state';
import { gatewayCredentials, hostedBotState } from './hosted-bot';

test('private sessions authenticate each account, reconstruct state, rotate on restart and leave hosted clients alone', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'test-fleet-gateway-'));
    const username = 'Scout';
    const password = 'game-only';
    writeFileSync(join(dir, 'bot.env'), 'BOT_USERNAME=Scout\nPASSWORD=game-only\nSERVER=rs-sdk.maxbittker.com\n');
    const hosted = await gatewayCredentials(username, dir, dir);
    expect(hosted.gatewayUrl).toBe('wss://rs-sdk.maxbittker.com/gateway');
    expect(await localGatewayActive(username, dir, dir)).toBeFalse();
    let a = openFleetGateway(dir, username, password, registerFleetSession);
    const b = openFleetGateway(dir, 'Atlas', password, registerFleetSession);
    const base = a.gatewayUrl.replace('ws:', 'http:');
    const url = new URL('/state/Scout', base);
    const read = (token: string) => fetch(url, { headers: { Authorization: 'Bearer ' + token } });
    let ws: WebSocket | undefined;
    try {
        expect(a.gatewayUrl).toBe(b.gatewayUrl);
        const local = await gatewayCredentials(username, dir, dir);
        expect(local.password).toBe(a.gatewayPassword);
        expect(local.password).not.toBe(password);
        expect((await read(b.gatewayPassword)).status).toBe(401);
        expect((await read(password)).status).toBe(401);
        const status = (token?: string, name = username) => fetch(new URL('/status/' + encodeURIComponent(name), base),
            { headers: token ? { Authorization: 'Bearer ' + token } : {} });
        expect((await fetch(new URL('/status', base))).status).toBe(403);
        expect((await status()).status).toBe(401);
        expect((await status(password)).status).toBe(401);
        expect((await status(b.gatewayPassword)).status).toBe(401);
        expect((await status(a.gatewayPassword, 'Atlas')).status).toBe(401);
        expect((await status(a.gatewayPassword)).status).toBe(200);
        expect(await (await status(a.gatewayPassword)).json()).toMatchObject({ status: 'dead', controllers: [] });
        expect((await fetch(url, { headers: { origin: 'https://example.org' } })).status).toBe(403);
        expect(await hostedBotState(username, dir, false, dir)).toBeNull();
        expect(await localGatewayActive(username, dir, dir)).toBeFalse();
        const ready = Promise.withResolvers<void>();
        ws = new WebSocket(a.gatewayUrl);
        ws.onopen = () => ws!.send(JSON.stringify({ type: 'connected', username, password: local.password }));
        ws.onmessage = e => {
            if (JSON.parse(String(e.data)).statePatches === true) ready.resolve();
        };
        await ready.promise;
        ws.send(JSON.stringify({ type: 'state', sequence: 1, state: { tick: 1, skills: [], target: 3 } }));
        ws.send(JSON.stringify({ type: 'state_patch', base: 1, changes: { tick: 2 }, removed: ['target'] }));
        let sample;
        for (let i = 0; i < 50; i++) {
            sample = await hostedBotState(username, dir, false, dir);
            if (sample?.state?.tick === 2) break;
            await Bun.sleep(10);
        }
        expect(sample?.state).toMatchObject({ tick: 2, skills: [] });
        expect(sample?.state).not.toHaveProperty('target');
        expect(await localGatewayActive(username, dir, dir)).toBeFalse();
        ws.send(JSON.stringify({ type: 'state_patch', base: 2, changes: {
            tick: 3, inGame: true, player: { name: username, worldX: 2660, worldZ: 3300 },
        }, removed: [] }));
        for (let n = 0; n < 50 && !await localGatewayActive(username, dir, dir); n++) await Bun.sleep(10);
        expect(await localGatewayActive(username, dir, dir)).toBeTrue();
        a.release();
        expect(await gatewayCredentials(username, dir, dir)).toEqual(hosted);
        a = openFleetGateway(dir, username, password, registerFleetSession);
        expect((await read(local.password)).status).toBe(401);
        expect((await status(local.password)).status).toBe(401);
        expect((await status(a.gatewayPassword)).status).toBe(200);
        expect((await read(a.gatewayPassword)).status).toBe(404);
        expect(readFleetGateway(dir, 'Atlas', password)?.password).toBe(b.gatewayPassword);
    } finally {
        ws?.close();
        a.release();
        b.release();
        rmSync(dir, { recursive: true, force: true });
    }
});
