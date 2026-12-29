import { afterEach, expect, test } from 'bun:test';
import '../lite/dom-shim.js';

const { Client } = await import('../client/Client.js');
const { default: ClientPlayer, PlayerUpdate } = await import('#/dash3d/ClientPlayer.js');
const { ServerProt } = await import('#/io/ServerProt.js');
const { default: Packet } = await import('#/io/Packet.js');
const { default: IfType } = await import('#/config/IfType.js');
const { helper } = await import('../../../../control/fleet-pvp-assistant.js');
const original = IfType.list;
afterEach(() => {
    IfType.list = original;
});

function fixture() {
    IfType.list = [];
    IfType.list[3214] = { linkObjType: [386], linkObjNumber: [1] } as any;
    IfType.list[1688] = { linkObjType: [0, 0, 0, 4152] } as any;
    const actions: unknown[] = [];
    const keys: number[] = [];
    const c = Object.assign(Object.create(Client.prototype), {
        ingame: true,
        localPlayer: { x: 256, z: 256, damageCycles: [0, 0, 0, 0], damageTypes: [0, 0, 0, 0] },
        selfSlot: 9,
        playerIds: [0, 1],
        playerCount: 2,
        npcCount: 0,
        players: [
            { name: 'Nearby', faceEntity: -1 },
            { name: 'Rival', appearance: [0, 0, 0, 4151 + 512], x: 384, z: 256, faceEntity: 32777, headicons: 8 }
        ],
        var: new Int32Array(500),
        statBaseLevel: [99, 99, 99, 99, 99, 70, 99],
        statEffectiveLevel: [99, 99, 99, 40, 99, 70, 99],
        mainOverlayId: 193,
        minusedlevel: 0,
        mainModalId: -1,
        sideModalId: -1,
        chatModalId: -1,
        mapBuildBaseX: 3100,
        mapBuildBaseZ: 3700,
        chatInput: '',
        pollKey: () => keys.shift() ?? -1,
        clickComponent: (id: number) => {
            actions.push(id);
            return true;
        },
        useInventoryItem: (slot: number, opt: number) => {
            actions.push([slot, opt]);
            return true;
        }
    });
    const states: [string, boolean, string?][] = [];
    const control = helper(c, (...state) => states.push(state));
    const plan = { fallback: { eat: 60, overhead: 'close' as const, boost: false, swap: false }, byKit: {} };
    control.arm('retaliate', plan);
    return {
        c,
        actions,
        states,
        control,
        plan,
        type: async (text: string) => {
            keys.push(...Array.from(text, ch => ch.charCodeAt(0)));
            await c.handleInputKey();
        }
    };
}

test('public stop is intercepted in the real input loop, even before Enter in the same client cycle', async () => {
    const { c, type, actions } = fixture();
    const v = c.pvpFrame();
    expect(v.threats).toEqual([{ key: '1/Rival', distance: 1, weapon: 4151, overhead: 8 }]);
    expect(v.weapon).toBe(4151);
    c.localPlayer.damageCycles[0] = 70;
    c.pvpAssistant.tick();
    expect(actions).toEqual([5623, [0, 1]]);
    await type('sto');
    expect(c.chatInput).toBe('sto');
    await type('p\r');
    expect(c.chatInput).toBe('');
    c.localPlayer.damageCycles[0] = 90;
    c.pvpAssistant.tick();
    expect(actions).toEqual([5623, [0, 1]]);
    await type('stop');
    expect(c.chatInput).toBe('stop');
});

test('private chat stays private and ordinary text stays editable', async () => {
    const { c, type, actions } = fixture();
    c.socialInputOpen = true;
    c.socialInput = '';
    await type('stop');
    expect(c.socialInput).toBe('stop');
    c.socialInputOpen = false;
    await type('nonstop');
    expect(c.chatInput).toBe('nonstop');
    c.localPlayer.damageCycles[1] = 17;
    c.pvpAssistant.tick();
    expect(actions.length).toBeGreaterThan(0);
});

test('outside a duel, missing Wilderness overlay and ambiguous targets block assistance', () => {
    const { c, actions } = fixture();
    c.mainOverlayId = -1;
    c.localPlayer.damageCycles[0] = 20;
    c.pvpAssistant.tick();
    c.mainOverlayId = 197;
    c.players[0] = { ...c.players[1], name: 'Second' };
    c.localPlayer.damageCycles[0] = 30;
    c.pvpAssistant.tick();
    expect(actions).toEqual([]);
});

test('Escape tracks a confirmed rival through a cleared face, then releases on loss', () => {
    const { c, control, plan } = fixture();
    const moves: number[][] = [];
    c.walkTo = (x: number, z: number) => {
        moves.push([x, z]);
        return { moved: true };
    };
    c.statEffectiveLevel[5] = 0;
    c.localPlayer.spotanimId = 369;
    c.players[1].faceEntity = -1;
    control.arm('retaliate', { ...plan, rescue: { depleted: { ...plan.fallback, withdraw: 3 } } });
    c.localPlayer.damageCycles[0] = 70;
    c.pvpAssistant.tick();
    expect(moves).toEqual([]);
    c.players[1].faceEntity = 32777;
    c.localPlayer.damageCycles[0] = 80;
    c.pvpAssistant.tick();
    c.localPlayer.spotanimId = -1;
    c.players[1].faceEntity = -1;
    for (let t = 0; t < 27; t++) c.pvpAssistant.tick();
    expect(moves).toEqual([]);
    for (let t = 0; t < 5; t++) c.pvpAssistant.tick();
    expect(moves).toEqual([[3099, 3702]]);
    c.playerCount = 1;
    for (let t = 0; t < 5; t++) c.pvpAssistant.tick();
    expect(moves).toHaveLength(1);
});

async function ring(rules = 0) {
    const f = fixture();
    const { c } = f;
    Object.assign(c, {
        playerOp: [], playerOpPriority: [], varServ: new Int32Array(500),
        addChat() {}, clientVar() {}, ifAnimReset() {},
        walkTo() { throw Error('No Escape route in the Duel Arena'); }
    });
    async function receive(op: number, data: number[]) {
        c.ptype = op;
        c.psize = data.length;
        c.in = new Packet(new Uint8Array(data.length));
        c.stream = { available: data.length, readBytes: (dst: Uint8Array) => dst.set(data) };
        expect(await c.tcpIn()).toBe(true);
    }
    const hint = (slot: number) => receive(ServerProt.HINT_ARROW, [10, 0, slot, 0, 0, 0]);
    function say(text: string, index = 2047) {
        const packet = new Packet(new Uint8Array(32));
        packet.pjstr(text);
        packet.pos = 0;
        const player = index === 2047 ? c.localPlayer : c.players[index];
        c.getPlayerPosDecodeExtended(player, index, PlayerUpdate.SAY, packet);
    }
    function tick(hit = true) {
        if (hit) c.localPlayer.damageCycles[0]++;
        c.pvpAssistant.tick();
    }
    await receive(ServerProt.IF_OPENOVERLAY, [0, 201]);
    tick();
    expect(f.actions).toEqual([]);
    await receive(ServerProt.VARP_LARGE, [1, 30, 0, 0, rules >> 8, rules & 255]);
    await receive(ServerProt.IF_OPENOVERLAY, [255, 255]);
    await receive(ServerProt.SET_PLAYER_OP, [2, 1, ...new TextEncoder().encode('Fight\n')]);
    await hint(1);
    return { ...f, say, tick, receive, hint };
}

test('duel waits for our scripted FIGHT! and fresh contact with the marked player', async () => {
    const { c, actions, tick, say, states } = await ring();
    for (const count of ['3', '2', '1']) {
        say(count);
        tick();
    }
    c.localPlayer.chatMessage = 'FIGHT!';
    say('FIGHT!', 1);
    tick();
    expect(states.at(-1)?.[0]).toContain('waiting for FIGHT!');
    say('FIGHT!');
    tick(false);
    expect(actions).toEqual([]);
    c.localPlayer.chatMessage = null;
    c.players[1].faceEntity = -1;
    c.players[0].faceEntity = 32777;
    tick();
    expect(actions).toEqual([]);
    c.players[0].faceEntity = -1;
    c.players[1].faceEntity = 32777;
    c.mainModalId = 6412;
    tick();
    c.mainModalId = -1;
    tick(false);
    expect(actions).toEqual([]);
    tick();
    expect(actions).toEqual([5623, [0, 1]]);
});

for (const [rules, expected] of [
    [1 << 8, [5623, 5619, 5620]],
    [1 << 9, [[0, 1]]],
    [(1 << 8) | (1 << 9), []]
] satisfies [number, unknown[]][]) {
    test('duel suppresses restricted supplies and combat prayers for options ' + rules, async () => {
        const { plan, control, say, tick, actions } = await ring(rules);
        const fallback = { ...plan.fallback, boost: true, retreat: 100, withdraw: 1 };
        control.arm('retaliate', { fallback, byKit: {}, rescue: { depleted: fallback } });
        say('FIGHT!');
        tick();
        expect(actions).toEqual(expected);
    });
}

test('a duel ends on hint removal and a rematch needs a new Arm and countdown', async () => {
    const { c, actions, tick, say, receive, hint, states, control, plan } = await ring();
    say('FIGHT!');
    tick();
    expect(actions).toEqual([5623, [0, 1]]);
    await receive(ServerProt.HINT_ARROW, [255, 0, 0, 0, 0, 0]);
    tick();
    expect(states.at(-1)).toEqual(['Off · duel ended', false]);
    await hint(1);
    say('FIGHT!');
    tick();
    expect(actions).toHaveLength(2);
    await hint(1);
    control.arm('defend', plan);
    tick();
    expect(actions).toHaveLength(2);
    say('FIGHT!');
    tick();
    expect(actions).toHaveLength(4);
    c.mainOverlayId = 201;
    tick();
    expect(states.at(-1)?.[1]).toBe(false);
});

test('losing visibility pauses a duel and reusing the marked slot disarms', async () => {
    const { c, actions, say, tick, states } = await ring();
    say('FIGHT!');
    tick(false);
    c.playerCount = 1;
    tick();
    expect(states.at(-1)?.[1]).toBe(true);
    c.playerCount = 2;
    c.players[1].name = 'SomeoneElse';
    tick();
    expect(states.at(-1)).toEqual(['Off · duel opponent changed', false]);
    expect(actions).toEqual([]);
});

test('Observe and unsent stop work when armed mid-duel', async () => {
    const { control, plan, states, actions, say, tick, type } = await ring(1 << 9);
    say('FIGHT!');
    control.arm('observe', plan);
    tick();
    expect(states.at(-1)?.[2]).toContain('Proposed eat #385');
    expect(actions).toEqual([]);
    control.arm('retaliate', plan);
    await type('stop');
    tick();
    expect(states.at(-1)).toEqual(['Off · stopped locally', false]);
    expect(actions).toEqual([]);
});

test('PLAYER_INFO publishes local duel speech and damage to the assistant in order', async () => {
    const { c, actions, receive } = await ring();
    c.entityUpdateIds = [];
    c.localPlayer = c.players[2047] = Object.assign(new ClientPlayer(), c.localPlayer);
    // Local extended update, two unchanged visible players, end-of-list marker.
    const update = (...bytes: number[]) => receive(ServerProt.PLAYER_INFO, [0x80, 0x47, 0xff, ...bytes]);
    await update(PlayerUpdate.HITMARK, 3, 1, 42, 99);
    await update(PlayerUpdate.SAY, ...new TextEncoder().encode('FIGHT!\n'));
    expect(actions).toEqual([]);
    await update(PlayerUpdate.HITMARK, 2, 1, 40, 99);
    expect(actions).toEqual([5623, [0, 1]]);
});
