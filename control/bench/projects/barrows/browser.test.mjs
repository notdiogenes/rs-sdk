import { expect, test } from 'bun:test';
import { BotSDK } from '../../../../sdk/index.ts';
import { progress, supportsObservation } from '../../../tasks/barrows/context.ts';
import '../../../../server/webclient/src/lite/dom-shim.ts';

const { BotStateCollector } = await import('../../../../server/webclient/src/bot/StateCollector.ts');
const { BotOverlay } = await import('../../../../server/webclient/src/bot/BotOverlay.ts');
const { GatewayConnection } = await import('../../../../server/webclient/src/bot/GatewayConnection.ts');

// A browser game frame, without a UI, remote login or live task. Use the real overlay,
// WebSocket serializer, local gateway, SDK observer and controller decoder.
test('the browser publishes Barrows progress, changes and reset through a local gateway', async () => {
    const host = '127.0.0.1';
    const probe = Bun.listen({ hostname: host, port: 0, socket: { data() {} } });
    const address = host + ':' + probe.port;
    probe.stop(true);
    const server = Bun.spawn([process.execPath, '--no-env-file', import.meta.dir + '/../../../../server/gateway/gateway.ts'], {
        env: { ...process.env, AGENT_PORT: String(probe.port), GATEWAY_HOSTNAME: host, GATEWAY_PUBLIC_PORT: '0', LOGIN_SERVER: 'false' },
        stdout: 'ignore', stderr: 'ignore',
    });
    const botUsername = 'barrows-frame';
    const gatewayUrl = 'ws://' + address;
    const sdk = new BotSDK({ botUsername, gatewayUrl, connectionMode: 'observe', autoLaunchBrowser: false,
        readyTimeout: 0, connectTimeout: 3000, autoReconnect: false, showChat: false });
    let ws;
    try {
        const deadline = Date.now() + 4000;
        while (!await fetch('http://' + address).then(r => r.body?.cancel().then(() => true)).catch(() => false)) {
            if (Date.now() > deadline || server.exitCode != null) throw Error('Local gateway did not start');
            await Bun.sleep(25);
        }
        ws = new WebSocket(gatewayUrl);
        await new Promise((resolve, reject) => {
            ws.onopen = () => ws.send(JSON.stringify({ type: 'connected', username: botUsername }));
            ws.onmessage = e => JSON.parse(String(e.data)).type === 'status' && resolve();
            ws.onerror = () => reject(Error('Local browser connection failed'));
        });
        await sdk.connect();
        const skills = new Array(21).fill(99);
        const client = {
            var: new Int32Array(1000), ingame: true, chatModalId: -1,
            getClientCycle: () => 100,
            localPlayer: { name: 'Tester', x: 128, z: 128, faceEntity: -1, primaryAnim: -1,
                spotanimId: -1, damageCycles: new Int32Array(4), damageValues: new Int32Array(4) },
            statEffectiveLevel: skills, statBaseLevel: skills, mapBuildBaseX: 3552, mapBuildBaseZ: 9690,
            minusedlevel: 0, runenergy: 100, runweight: 0, npcCount: 0, playerCount: 0,
            isViewportInterfaceOpen: () => false, getViewportInterface: () => -1,
            isModalOpen: () => false, getModalInterface: () => -1, isDialogOpen: () => false, isWaitingForDialog: () => false,
        };
        const collector = new BotStateCollector(client);
        collector.setReachabilityEnabled(false);
        const gateway = Object.assign(Object.create(GatewayConnection.prototype), { ws, connected: true });
        const overlay = Object.assign(Object.create(BotOverlay.prototype), { client, collector, gateway, serverTick: 0 });
        // Reproduce the standalone collector before it began sending 452/453.
        // Include a real initial snapshot and patch through the same browser path.
        const collect = collector.collectState.bind(collector);
        collector.collectState = (...args) => {
            const { barrows, questJournal, questPoints, ...older } = collect(...args);
            return older;
        };
        for (let i = 0; i < 2; i++) {
            overlay.serverTick++;
            overlay.sendState();
            await sdk.waitForCondition(s => s.tick === overlay.serverTick, 2000);
            expect(sdk.getState().barrows).toBeUndefined();
            expect(sdk.getState().questJournal).toBeUndefined();
            expect(supportsObservation(sdk.getState())).toBe(true);
        }
        collector.collectState = collect;
        const emit = async (layout, kills) => {
            client.var[452] = layout;
            client.var[453] = kills;
            overlay.serverTick++;
            overlay.sendState();
            await sdk.waitForCondition(s => s.tick === overlay.serverTick, 2000);
            expect(sdk.getState().barrows).toEqual({ layout, kills });
            return progress({ sdk });
        };
        const layout = 4 | (1 << 7) | (1008 << 10);
        expect(await emit(layout, 59 | (541 << 6))).toMatchObject({ brothers: 5, potential: 551, tunnel: 2 });
        expect(await emit(layout | (3 << 29), 63 | (1000 << 6))).toMatchObject({
            brothers: 6, potential: 1012, puzzleSolved: true, looted: false,
        });
        expect(await emit(layout | (1 << 26), 63)).toMatchObject({ brothers: 6, looted: true });
        expect(await emit(0, 0)).toMatchObject({ brothers: 0, potential: 0, looted: false, tunnel: -1 });
        expect(sdk.getStateDeliveryMode()).toBe('patch');
    } finally {
        await sdk.disconnect();
        ws?.close();
        server.kill();
        await server.exited;
    }
}, 12000);
