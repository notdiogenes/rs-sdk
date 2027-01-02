import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BotSDK } from '../sdk/index';
import { observeBrowserBank } from './dashboard-browser-bank';
import { dashboardFleetStats } from './dashboard-fleet-stats';

async function until(check: () => boolean | Promise<boolean>, description: string) {
    const deadline = Date.now() + 5000;
    while (!await check()) {
        if (Date.now() > deadline) throw new Error('Timed out: ' + description);
        await Bun.sleep(15);
    }
}

test('hosted bank observers save fast deposits, withdrawals and empty banks without preempting controllers', async () => {
    const probe = Bun.listen({ hostname: '127.0.0.1', port: 0, socket: { data() {} } });
    const port = probe.port;
    probe.stop(true);
    const gatewayUrl = 'ws://127.0.0.1:' + port;
    const httpUrl = 'http://127.0.0.1:' + port;
    const directory = mkdtempSync(join(tmpdir(), 'browser-bank-'));
    const stats = dashboardFleetStats(directory);
    const sockets: WebSocket[] = [];
    const controllers: BotSDK[] = [];
    const observers: ReturnType<typeof observeBrowserBank>[] = [];
    const snapshots: Record<string, number[][]> = {};
    const startGateway = () => Bun.spawn([process.execPath, '--no-env-file', import.meta.dir + '/../server/gateway/gateway.ts'], {
        env: { ...process.env, AGENT_PORT: String(port), GATEWAY_HOSTNAME: '127.0.0.1', GATEWAY_PUBLIC_PORT: '0', LOGIN_SERVER: 'false' },
        stdout: 'ignore', stderr: 'ignore',
    });
    let gateway = startGateway();

    async function connectBrowser(username: string) {
        const socket = new WebSocket(gatewayUrl);
        sockets.push(socket);
        let ready = false;
        socket.onopen = () => socket.send(JSON.stringify({ type: 'connected', username }));
        socket.onmessage = event => { if (JSON.parse(String(event.data)).type === 'status') ready = true; };
        await until(() => ready, 'browser registered');
        let tick = 0;
        return (counts?: number[]) => {
            socket.send(JSON.stringify({ type: 'state', state: {
                tick: ++tick, inGame: true, player: { name: username }, skills: [],
                bank: { isOpen: counts !== undefined, items: (counts ?? []).map((count, slot) =>
                    ({ slot, id: 556 + slot, name: slot ? 'Essence' : 'Air rune', count })) },
            } }));
        };
    }

    async function status(username: string) {
        return await fetch(httpUrl + '/status/' + username).then(r => r.json()) as { observers: string[]; controllers: string[] };
    }
    const ready = () => until(() => fetch(httpUrl).then(async r => { await r.body?.cancel(); return true; }).catch(() => false), 'gateway ready');
    try {
        await ready();
        for (const username of ['Scout', 'Wizard']) {
            const browser = await connectBrowser(username);
            const controller = new BotSDK({ botUsername: username, password: 'test', gatewayUrl,
                connectionMode: 'control', autoLaunchBrowser: false, autoReconnect: false, readyTimeout: 0, showChat: false });
            controllers.push(controller);
            await controller.connect();
            snapshots[username] = [];
            let reads = 0;
            observers.push(observeBrowserBank(async () => {
                // Credential lookup/connection failure must not permanently lose telemetry.
                if (reads++ === 0) throw new Error('temporary credential read failure');
                return { username, password: 'test', gatewayUrl };
            }, (items, at) => {
                snapshots[username]!.push(items.map(item => item.count));
                stats.recordBank(username, items, at);
            }, 25));
            await until(async () => (await status(username)).observers.length === 1, 'observer connected');
            browser([139, 152]);
            browser([274, 152]);
            browser([274, 125]);
            browser();
            await until(() => snapshots[username]!.length === 3, 'all bank changes saved');
            expect(snapshots[username]).toEqual([[139, 152], [274, 152], [274, 125]]);
            expect(stats(username).bank?.items?.map(item => item.count)).toEqual([274, 125]);
            expect(controller.isConnected()).toBeTrue();
            expect((await status(username)).controllers.length).toBe(1);
            browser([]);
            browser();
            await until(() => stats(username).bank?.stacks === 0, 'genuinely empty bank saved');
            expect(stats(username).bank?.items).toEqual([]);
        }

        // A gateway outage must not require a new browser attachment.
        gateway.kill();
        await gateway.exited;
        gateway = startGateway();
        await ready();
        const browser = await connectBrowser('Wizard');
        await until(async () => (await status('Wizard')).observers.length === 1, 'observer reconnected');
        browser([500]);
        browser();
        await until(() => stats('Wizard').bank?.items?.[0]?.count === 500, 'bank after reconnect');
        expect(stats('Scout').bank?.items).toEqual([]);

        observers[1]!.stop();
        await until(async () => (await status('Wizard')).observers.length === 0, 'observer detached');
        browser([999]);
        browser();
        await Bun.sleep(100);
        expect(stats('Wizard').bank?.items?.[0]?.count).toBe(500);
    } finally {
        for (const observer of observers) observer.stop();
        await Promise.all(controllers.map(controller => controller.disconnect().catch(() => {})));
        for (const socket of sockets) socket.close();
        gateway.kill();
        await gateway.exited;
        rmSync(directory, { recursive: true, force: true });
    }
}, 30_000);
