import { BotSDK } from '../../sdk/index';
import { StateReceiver } from '../../sdk/state-stream';
import { expect, test } from 'bun:test';
import { StatePublisher, applyPatch } from './state-patches';
import { repeatsLastFanout } from './state-fanout';
import type { BotWorldState } from './types';

test('native patch preserves old subscriber snapshots, same-tick changes and removed fields', () => {
    const publisher = new StatePublisher();
    const current = { tick: 1, revision: 1, skills: [{ level: 5 }], ack: 3 as number | undefined };
    const send = () => JSON.parse(JSON.stringify(publisher.next(current)));
    const first = send();
    expect(first.sequence).toBe(1);
    const duplicate = applyPatch(first.state, 1, send()) as BotWorldState;
    expect(repeatsLastFanout(first.state, duplicate)).toBeTrue();
    current.ack = undefined;
    current.revision++;
    const diff = send();
    expect(diff).toEqual({ type: 'state_patch', base: 2, changes: { revision: 2 }, removed: ['ack'] });
    const next = applyPatch(duplicate, 2, diff);
    expect(next).toEqual(JSON.parse(JSON.stringify(current)));
    expect(first.state.ack).toBe(3);
    expect(repeatsLastFanout(duplicate, next!)).toBeFalse();
    current.tick++;
    current.skills = [{ level: 6 }];
    expect(applyPatch(next, 3, send())).toEqual(JSON.parse(JSON.stringify(current)));
});

test('missing or stale base needs a new full snapshot', () => {
    const patch = { base: 2, changes: { tick: 3 }, removed: [] };
    for (const seq of [1, 3, undefined]) expect(applyPatch({ tick: 1 }, seq, patch)).toBeNull();
    expect(applyPatch(null, 2, patch)).toBeNull();
    expect(applyPatch({}, 2, { base: 2, removed: [] })).toBeNull();
    expect(new StatePublisher().next({ tick: 4 })).toEqual({ type: 'state', state: { tick: 4 }, sequence: 1 });
});

test('an SDK requests one snapshot per gap and resumes only from a fresh baseline', () => {
    const receiver = new StateReceiver<{ tick: number }>();
    const first = { tick: 1 };
    const patch = { base: 1, changes: { tick: 2 }, removed: [] };
    let requests = 0;
    const resync = () => requests++;
    receiver.snapshot(1);
    expect(receiver.patch(first, { ...patch, base: 9 }, resync)).toBeNull();
    expect(receiver.patch(first, patch, resync)).toBeNull();
    expect(requests).toBe(1);
    receiver.snapshot(1);
    expect(receiver.patch(first, patch, resync)).toEqual({ tick: 2 });
    receiver.reset();
    expect(receiver.patch(first, patch, resync)).toBeNull();
    expect(requests).toBe(2);
    receiver.snapshot();
    expect(receiver.patch(first, patch, resync)).toBeNull();
    expect(requests).toBe(3);
});

test('SDK snapshots preserve aliases, skill lookup and untouched fields across incremental updates', () => {
    const sdk = new BotSDK({ botUsername: 'offline', password: 'test', showChat: false });
    const receive = (data: unknown) => (sdk as unknown as { handleMessage(data: string): void }).handleMessage(JSON.stringify(data));
    const state = { tick: 3, skills: [{ name: 'Fishing', level: 4 }], nearbyPlayers: [{ x: 11, z: 12 }],
        gameMessages: [{ type: 2, text: 'hidden' }], trade: { myOffer: [{ count: 8 }] } };
    receive({ type: 'sdk_state', state });
    expect(sdk.getStateDeliveryMode()).toBe('full');
    receive({ type: 'sdk_state', state, sequence: 1 });
    expect(sdk.getStateDeliveryMode()).toBe('patch');
    const first = sdk.getState()!;
    receive({ type: 'sdk_state_patch', base: 1, changes: { tick: 4, nearbyPlayers: [{ x: 7, z: 8 }] }, removed: ['trade'] });
    const second = sdk.getState()!;
    expect(second.tick).toBe(4);
    expect(second.nearbyPlayers[0]).toMatchObject({ worldX: 7, worldZ: 8 });
    expect(second.gameMessages).toEqual([]);
    expect(second.trade).toBeUndefined();
    expect(first.trade?.myOffer[0]).toMatchObject({ amount: 8 });
    expect(first.nearbyPlayers[0]?.worldX).toBe(11);
    expect(second.skills).toBe(first.skills);
    expect(Reflect.get(second.skills, 'Fishing').level).toBe(4);
    receive({ type: 'sdk_state_patch', base: 2, changes: { skills: [{ name: 'Fishing', level: 5 }] }, removed: [] });
    expect(Reflect.get(sdk.getState()!.skills, 'Fishing').level).toBe(5);
    expect(Reflect.get(first.skills, 'Fishing').level).toBe(4);
});

test('a real gateway keeps legacy and incremental observers independent across resync', async () => {
    const host = '127.0.0.1';
    const probe = Bun.listen({ hostname: host, port: 0, socket: { data() {} } });
    const address = host + ':' + probe.port;
    probe.stop(true);
    const gateway = Bun.spawn([process.execPath, '--no-env-file', import.meta.dir + '/gateway.ts'], {
        env: { ...process.env, AGENT_PORT: String(probe.port), GATEWAY_HOSTNAME: host, GATEWAY_PUBLIC_PORT: '0', LOGIN_SERVER: 'false' },
        stdout: 'ignore', stderr: 'ignore',
    });
    const sockets: WebSocket[] = [];
    async function connect(initial: object) {
        const socket = new WebSocket('ws://' + address);
        sockets.push(socket);
        const received: Record<string, unknown>[] = [];
        const send = (data: object) => socket.send(JSON.stringify(data));
        socket.onopen = () => send(initial);
        socket.onmessage = e => received.push(JSON.parse(String(e.data)));
        async function read() {
            const deadline = Date.now() + 2000;
            while (!received.length) {
                if (Date.now() > deadline || socket.readyState === WebSocket.CLOSED) throw Error('Missing gateway frame');
                await Bun.sleep(5);
            }
            return received.shift()!;
        }
        expect((await read()).type).toBe('mode' in initial ? 'sdk_connected' : 'status');
        return { read, send };
    }
    try {
        const deadline = Date.now() + 4000;
        while (!(await fetch('http://' + address).then(r => r.body?.cancel().then(() => true)).catch(() => false))) {
            if (Date.now() > deadline || gateway.exitCode != null) throw Error('Local gateway did not start');
            await Bun.sleep(25);
        }
        const username = 'local-fixture';
        const bot = await connect({ type: 'connected', username });
        const observer = { type: 'sdk_connect', username, mode: 'observe' };
        const legacy = await connect(observer);
        const a = await connect({ ...observer, statePatches: true });
        const b = await connect({ ...observer, statePatches: true });
        const state = { tick: 11, skills: [{ name: 'Cooking', level: 5 }] };
        bot.send({ type: 'state', sequence: 1, state });
        expect(await legacy.read()).not.toHaveProperty('sequence');
        for (const peer of [a, b]) expect(await peer.read()).toMatchObject({ type: 'sdk_state', sequence: 1, state });
        bot.send({ type: 'state_patch', base: 1, changes: { tick: 12 }, removed: [] });
        expect(await legacy.read()).toMatchObject({ type: 'sdk_state', state: { ...state, tick: 12 } });
        for (const peer of [a, b]) {
            const frame = await peer.read();
            expect(frame).toMatchObject({ type: 'sdk_state_patch', base: 1 });
            expect(frame.changes).toEqual({ tick: 12 });
        }
        a.send({ type: 'sdk_state_resync' });
        expect(await a.read()).toMatchObject({ type: 'sdk_state', sequence: 1, state: { ...state, tick: 12 } });
        bot.send({ type: 'state_patch', base: 2, changes: { tick: 13 }, removed: [] });
        expect((await a.read()).base).toBe(1);
        expect((await b.read()).base).toBe(2);
        expect(await legacy.read()).toMatchObject({ type: 'sdk_state', state: { ...state, tick: 13 } });
    } finally {
        for (const socket of sockets) socket.close();
        gateway.kill();
        await gateway.exited;
    }
}, 12000);
