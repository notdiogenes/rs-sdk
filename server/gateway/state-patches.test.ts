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
    receive({ type: 'sdk_state_patch', base: 3, changes: { tick: 5 }, removed: [],
        rows: { nearbyPlayers: [{ x: 1, z: 2 }, 0] } });
    expect(sdk.getState()!.nearbyPlayers[0]).toMatchObject({ x: 1, z: 2, worldX: 1, worldZ: 2 });
    expect(sdk.getState()!.nearbyPlayers[1]).toEqual(second.nearbyPlayers[0]!);
    expect(second.nearbyPlayers.length).toBe(1);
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
        const a = await connect({ ...observer, statePatches: true, rowPatches: true, partialRows: true });
        const b = await connect({ ...observer, statePatches: true });
        const state = { tick: 11, nearbyNpcs: [{ index: 9 }], skills: [{ name: 'Cooking', level: 5 }] };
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
        bot.send({ type: 'state_patch', base: 3, changes: { tick: 14 }, removed: [],
            rows: { nearbyNpcs: [{ index: 4, x: 20 }, 0] } });
        const expected = [{ index: 4, x: 20 }, { index: 9 }];
        expect(await a.read()).toMatchObject({ base: 2, changes: { tick: 14 }, rows: { nearbyNpcs: [{ index: 4, x: 20 }, 0] } });
        const normal = await b.read();
        expect(normal).not.toHaveProperty('rows');
        expect(normal.changes).toEqual({ tick: 14, nearbyNpcs: expected });
        expect(await legacy.read()).toMatchObject({ type: 'sdk_state', state: { ...state, tick: 14, nearbyNpcs: expected } });
        const rows = { nearbyNpcs: [[0, { x: 21 }], 1] };
        bot.send({ type: 'state_patch', base: 4, changes: { tick: 15 }, removed: [], rows });
        expect(await a.read()).toMatchObject({ base: 3, changes: { tick: 15 }, rows });
        const expanded = [{ index: 4, x: 21 }, { index: 9 }];
        expect((await b.read()).changes).toEqual({ tick: 15, nearbyNpcs: expanded });
        expect(await legacy.read()).toMatchObject({ type: 'sdk_state', state: { ...state, tick: 15, nearbyNpcs: expanded } });

        // A compact observer joins late. The old partialRows capability alone
        // must never enable player edits or chat tails on an older reader.
        const c = await connect({ ...observer, statePatches: true, rowPatches: true, partialRows: true, compactV1: true });
        expect((await c.read()).sequence).toBe(1);
        const player = { index: 1, x: 5, animId: 8 };
        const chat = { text: 'hello', tick: 15, type: 0, fromSelf: false, sender: '' };
        bot.send({ type: 'state_patch', base: 5, changes: { nearbyPlayers: [player], gameMessages: [chat] }, removed: [] });
        for (const peer of [a, b, c, legacy]) await peer.read();
        c.send({ type: 'sdk_state_resync' });
        expect((await c.read()).sequence).toBe(1);
        const added = { ...chat, tick: 16 };
        const compact = { rows: { nearbyPlayers: [[0, { x: 6 }]] }, chatTail: [1, [added]] };
        bot.send({ type: 'state_patch', base: 6, changes: { tick: 16 }, removed: [], ...compact });
        expect(await c.read()).toMatchObject({ ...compact, base: 1, changes: { tick: 16 } });
        const old = await a.read();
        expect(old).not.toHaveProperty('chatTail');
        const full = { nearbyPlayers: [{ ...player, x: 6 }], gameMessages: [chat, added] };
        expect(old.rows).toEqual({ nearbyPlayers: full.nearbyPlayers });
        expect(old.changes).toEqual({ tick: 16, gameMessages: full.gameMessages });
        expect((await b.read()).changes).toEqual({ tick: 16, ...full });
        expect((await legacy.read()).state).toMatchObject(full);
    } finally {
        for (const socket of sockets) socket.close();
        gateway.kill();
        await gateway.exited;
    }
}, 12000);

test('row references require the exact baseline, preserve order and recover on malformed input', () => {
    const initial = { nearbyNpcs: [{ id: 1 }, { id: 2 }], nearbyLocs: [{ id: 3 }],
        nearbyPlayers: [{ index: 5 }], groundItems: [{ id: 1, count: 1 }, { id: 1, count: 2 }] };
    const rows = { nearbyNpcs: [1, { id: 6 }, 0], nearbyPlayers: [0, { index: 9 }],
        groundItems: [1], nearbyLocs: [0, { id: 7 }] };
    const expected = { nearbyNpcs: [{ id: 2 }, { id: 6 }, { id: 1 }], nearbyPlayers: [{ index: 5 }, { index: 9 }],
        groundItems: [{ id: 1, count: 2 }], nearbyLocs: [{ id: 3 }, { id: 7 }] };
    const frame = { base: 1, changes: {}, removed: [], rows };
    const full = applyPatch(initial, 1, frame, true)!;
    expect(full).toEqual(expected);
    expect(initial.nearbyNpcs).toEqual([{ id: 1 }, { id: 2 }]);
    const modern = new StatePublisher(true), legacy = new StatePublisher(), skipped = new StatePublisher(true);
    for (const stream of [modern, legacy, skipped]) stream.next(initial);
    const patch = modern.next(full);
    expect(patch.rows).toEqual(rows);
    expect(applyPatch(initial, 1, JSON.parse(JSON.stringify(patch)))).toEqual(expected);
    expect(legacy.next(full).changes).toEqual(expected);
    const third = applyPatch(full, 2, { ...frame, base: 2, rows: { nearbyNpcs: [2, 1] } }, true)!;
    const catchup = skipped.next(third);
    expect(catchup.changes).toEqual({ nearbyNpcs: third.nearbyNpcs });
    expect(catchup.rows).not.toHaveProperty('nearbyNpcs');
    expect(applyPatch(initial, 1, JSON.parse(JSON.stringify(catchup)))).toEqual(third);
    expect(modern.next(third).rows).toEqual({ nearbyNpcs: [2, 1] });
    for (const invalid of [{ bogus: [0] }, { nearbyNpcs: [-1] }, { nearbyNpcs: [2] }, { nearbyLocs: [null] }]) {
        const receiver = new StateReceiver<typeof initial>();
        receiver.snapshot(1);
        let count = 0;
        for (let i = 0; i < 2; i++) expect(receiver.patch(initial, { ...frame, rows: invalid } as unknown as typeof frame,
            () => count++)).toBeNull();
        expect(count).toBe(1);
        receiver.snapshot(1);
        expect(receiver.patch(initial, frame, () => count++)).toEqual(expected);
    }
});

test('nine interleaved sessions reconstruct identical rows through reorder, removal, skipped sends and reset', () => {
    const fields = ['nearbyNpcs', 'nearbyPlayers', 'nearbyLocs', 'groundItems'];
    type State = Record<string, { id: number; value: number }[]>;
    const sessions = Array.from({ length: 9 }, () => ({
        native: {} as State, client: {} as State, sequence: 0, publisher: new StatePublisher(true),
    }));
    for (let tick = 1; tick <= 150; tick++) {
        for (const [bot, session] of sessions.entries()) {
            const changes: State = {};
            const rows: Record<string, (number | object)[]> = {};
            const expected: State = {};
            for (const [offset, field] of fields.entries()) {
                const values = Array.from({ length: (tick + bot + offset) % 9 }, (_, i) => ({
                    id: bot * 1000 + offset * 10 + i, value: i === 1 ? tick : i,
                }));
                if (tick % 2) values.reverse();
                expected[field] = values;
                const prior = session.native[field];
                if (!prior || !values.length) changes[field] = values;
                else rows[field] = values.map(v => {
                    const old = prior.findIndex(item => item.id === v.id && item.value === v.value);
                    return old === -1 ? v : old;
                });
            }
            session.native = applyPatch(session.native, tick, { base: tick, changes, rows, removed: [] }, true)!;
            expect(session.native).toEqual(expected);
            // Pressure checks can skip a subscriber without advancing its baseline.
            if ((tick + bot) % 13 === 0) continue;
            if (tick % 47 === 0) session.publisher = new StatePublisher(true);
            const sent = JSON.parse(JSON.stringify(session.publisher.next(session.native, true)));
            if (sent.type === 'state') {
                session.client = sent.state;
                session.sequence = sent.sequence;
            } else {
                session.client = applyPatch(session.client, session.sequence++, sent)!;
            }
            expect(session.client).toEqual(expected);
        }
    }
});

test('partial changes require negotiation, matching array baseline and safe existing fields', () => {
    const one = { nearbyNpcs: [{ id: 2, index: 7, x: 12, hp: 8 as number | null }], nearbyLocs: [{ id: 9, x: 1, distance: 4 }] };
    const patch = { base: 1, changes: {}, removed: [], rows: {
        nearbyNpcs: [[0, { x: 13, hp: null }]], nearbyLocs: [[0, { distance: 2 }]],
    } };
    const modern = new StatePublisher(true, true), older = new StatePublisher(true), slow = new StatePublisher(true, true);
    for (const sender of [modern, older, slow]) sender.next(one);
    const two = applyPatch(one, 1, patch, true)!;
    expect(two.nearbyNpcs[0]).toEqual({ id: 2, index: 7, x: 13, hp: null });
    expect(one.nearbyNpcs[0]?.hp).toBe(8);
    expect(two.nearbyLocs[0]?.distance).toBe(2);
    expect(modern.next(two).rows).toEqual(patch.rows);
    expect(older.next(two)).toEqual({ type: 'state_patch', base: 1, changes: two, removed: [] });
    const three = applyPatch(two, 2, { ...patch, base: 2, rows: { nearbyNpcs: [[0, { hp: 3 }]] } }, true)!;
    const catchup = slow.next(three);
    expect(catchup.changes).toEqual({ nearbyNpcs: three.nearbyNpcs });
    expect(applyPatch(one, 1, catchup)).toEqual(three);
    for (const entry of [[3, { hp: 5 }], [0, { id: 3 }], [0, {}], [0, { x: 'wrong' }], [0, { x: null }],
        [0, { x: 0 }, 4], [0, { reachable: true }], [0, JSON.parse('{"__proto__":{"x":1}}')]]) {
        expect(applyPatch(one, 1, { ...patch, rows: { nearbyNpcs: [entry] } })).toBeNull();
    }
});

test('compact SDK patches use unfiltered, unmodified baselines and refresh player aliases', () => {
    const sdk = new BotSDK({ botUsername: 'offline', password: 'test', showChat: false });
    const receive = (data: unknown) => (sdk as unknown as { handleMessage(data: string): void }).handleMessage(JSON.stringify(data));
    const chat = (tick: number, type = 0) => ({ type, tick, observationId: tick, sender: '', text: 'same', fromSelf: false });
    receive({ type: 'sdk_state', sequence: 1, state: {
        tick: 2, nearbyPlayers: [{ index: 1, name: 'One', x: 11, z: 12 }], gameMessages: [chat(1), chat(2, 2)]
    } });
    const old = sdk.getState()!;
    expect(old.gameMessages).toEqual([chat(1)]);
    expect(sdk.getNewChat({ types: [0, 2] })).toEqual([chat(1)]);
    old.nearbyPlayers[0]!.name = 'Mutated';
    old.gameMessages[0]!.text = 'Mutated';
    receive({ type: 'sdk_state_patch', base: 1, changes: { tick: 3 }, removed: [],
        rows: { nearbyPlayers: [[0, { x: 42, z: 43 }]] }, chatTail: [2, [chat(3), chat(3), chat(3, 2)]] });
    const next = sdk.getState()!;
    expect(next.nearbyPlayers[0]).toMatchObject({ name: 'One', x: 42, z: 43, worldX: 42, worldZ: 43 });
    expect(old.nearbyPlayers[0]!.worldX).toBe(11);
    expect(next.gameMessages).toEqual([chat(1), chat(3), chat(3)]);
    expect(sdk.getNewChat({ types: [0, 2] })).toEqual([chat(3), chat(3)]);
    receive({ type: 'sdk_state_patch', base: 2, changes: { tick: 4 }, removed: [], chatTail: [1, []] });
    expect(sdk.getState()!.gameMessages).toEqual([]);
    expect(sdk.getNewChat({ types: [0, 2] })).toEqual([]);
});

test('bad compact patches request a single resync and never contaminate the next baseline', () => {
    const receiver = new StateReceiver<BotWorldState>();
    const snapshot = (x: number) => ({ nearbyPlayers: [{ x }], gameMessages: [{ text: 'first' }] }) as unknown as BotWorldState;
    const state = snapshot(1);
    const valid = { base: 1, changes: {}, removed: [], rows: { nearbyPlayers: [[0, { x: 2 }]] }, chatTail: [1, []] };
    for (const change of [{ chatTail: [2, []] }, { chatTail: [1, [null]] }, { chatTail: [1, Array(50).fill({})] },
        { chatTail: [1, 'bad'] }, { changes: { gameMessages: [] } }, { removed: ['gameMessages'] },
        { rows: { nearbyPlayers: [[0, { name: 'wrong' }]] } }]) {
        const bad = { ...valid, ...change } as unknown as Parameters<typeof applyPatch>[2];
        expect(applyPatch(state, 1, bad, true)).toBeNull();
    }
    let requests = 0;
    const resync = () => requests++;
    receiver.snapshot(1, state);
    const frame = { ...valid, chatTail: [1, []] as [number, object[]] };
    expect(receiver.patch(state, { ...frame, chatTail: [99, []] }, resync)).toBeNull();
    expect(receiver.patch(state, frame, resync)).toBeNull();
    expect(requests).toBe(1);
    const fresh = snapshot(5);
    receiver.snapshot(1, fresh);
    expect(receiver.patch(fresh, { ...frame, rows: { nearbyPlayers: [0] } }, resync)).toEqual(snapshot(5));
    expect(state).toEqual(snapshot(1));
});
