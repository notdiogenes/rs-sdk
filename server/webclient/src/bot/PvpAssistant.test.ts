import { afterEach, expect, test } from 'bun:test';
import '../lite/dom-shim.js';

const { Client } = await import('../client/Client.js');
const { default: ClientPlayer, PlayerUpdate } = await import('#/dash3d/ClientPlayer.js');
const { ServerProt } = await import('#/io/ServerProt.js');
const { default: Packet } = await import('#/io/Packet.js');
const { default: IfType } = await import('#/config/IfType.js');
const { helper } = await import('../../../../control/fleet-pvp-assistant.js');
const { duelCombat } = await import('../../../engine/tools/lockstep/duel-combat.js');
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
    const states: Parameters<Parameters<typeof helper>[1]>[] = [];
    const control = helper(c, (...state) => states.push(state), undefined, duelCombat);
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

test('the real duel client can arm Wind Bolt with an air staff and detects missing chaos runes', async () => {
    const { c, actions, states, control, plan, say, tick } = await ring();
    IfType.list[352] = { text: 'Wind Bolt' } as any;
    IfType.list[1688]!.linkObjType![3] = 1382;
    IfType.list[3214] = { linkObjType: [563], linkObjNumber: [1] } as any;
    c.var[108] = 3;
    c.players[1].appearance[3] = 1381 + 512;
    control.arm('retaliate', plan);
    say('FIGHT!');
    tick();
    expect(actions).toEqual([5621]);
    expect(states.at(-1)?.[3]).toContain('Staff of air equipped');
    IfType.list[3214]!.linkObjType![0] = 0;
    tick();
    expect(states.at(-1)?.[0]).toContain('Check runes for Wind Bolt');
});

test('visible casting on a melee weapon overrides distance and expires on a switch', async () => {
    const { c, actions, say, states, receive } = await ring();
    c.entityUpdateIds = [];
    c.statEffectiveLevel[3] = 99;
    c.localPlayer = c.players[2047] = Object.assign(new ClientPlayer(), c.localPlayer);
    const foe = c.players[1] = Object.assign(new ClientPlayer(), c.players[1]);
    say('FIGHT!');
    c.getPlayerPosDecodeExtended(foe, 1, PlayerUpdate.ANIM, new Packet(Uint8Array.of(2, 199, 0))); // 711
    expect(c.pvpFrame().threats[0].animation).toBe(711);
    c.getPlayerPosDecodeExtended(foe, 1, PlayerUpdate.SPOTANIM, new Packet(Uint8Array.of(0, 117, 0, 0, 0, 0)));
    await receive(ServerProt.PLAYER_INFO, [0x80, 0x47, 0xff, PlayerUpdate.HITMARK, 2, 1, 93, 99]);
    expect(states.at(-1)?.[3]).toContain('Wind Bolt cast');
    expect(actions).toEqual([5621]);
    expect(c.pvpFrame().threats[0].animation).toBeUndefined();
    expect(c.pvpFrame().threats[0].castEffect).toBeUndefined();
    c.var[95] = 1;
    foe.appearance[3] = 837 + 512;
    c.pvpAssistant.tick();
    expect(actions.at(-1)).toBe(5622);
});

test('only new projectiles targeting self from a unique enemy origin contribute to protection', async () => {
    const { c, actions, say, states, receive } = await ring();
    c.entityUpdateIds = [];
    c.statEffectiveLevel[3] = 99;
    c.localPlayer = c.players[2047] = Object.assign(new ClientPlayer(), c.localPlayer);
    Object.assign(c, { zoneUpdateX: 0, zoneUpdateZ: 0, projectiles: [], getAvH: () => 0 });
    const rival = c.players[1] = Object.assign(new ClientPlayer(), c.players[1]);
    const other = c.players[0] = Object.assign(new ClientPlayer(), c.players[0]);
    rival.routeX[0] = 3;
    rival.routeZ[0] = 2;
    const shot = (target: number, id = 118, tile = 0x32) => receive(ServerProt.MAP_PROJANIM,
        [tile, 255, 0, target >> 8 & 255, target & 255, 0, id, 10, 8, 0, 0, 0, 24, 16, 5]);
    say('FIGHT!');
    await shot(-11);
    await shot(10);
    await shot(-10, 118, 0x42);
    expect(c.pvpFrame().threats[0].projectile).toBeUndefined();
    other.routeX[0] = 3;
    other.routeZ[0] = 2;
    await shot(-10);
    expect(c.pvpFrame().threats[0].projectile).toBeUndefined();
    other.routeX[0] = 4;
    await shot(-10);
    expect(c.pvpFrame().threats[0].projectile).toBe(118);
    await receive(ServerProt.PLAYER_INFO, [0x80, 0x47, 0xff, PlayerUpdate.HITMARK, 2, 1, 93, 99]);
    expect(actions).toEqual([5621]);
    expect(states.at(-1)?.[3]).toContain('incoming projectile');
    expect(c.pvpFrame().threats[0].projectile).toBeUndefined();
    c.var[95] = 1;
    await shot(-10, 10);
    c.pvpAssistant.tick();
    expect(actions.at(-1)).toBe(5622);
    // The old bolt and a weapon change arrive in one batch, before the next tick.
    await shot(-10);
    c.playerAppearanceBuffer = [];
    rival.setAppearance = () => { rival.appearance[3] = 837 + 512; };
    c.getPlayerPosDecodeExtended(rival, 1, PlayerUpdate.APPEARANCE, new Packet(Uint8Array.of(0)));
    expect(c.pvpFrame().threats[0].projectile).toBeUndefined();
    c.pvpAssistant.tick();
    expect(states.at(-1)?.[3]).toContain('Crossbow equipped');
});

const { default: CollisionMap } = await import('#/dash3d/CollisionMap.js');
async function fullRing(rules: number, weapon = 1205) {
    const f = await ring(rules | (1 << 9) | (1 << 8));
    const { c, control, plan } = f;
    c.sideIcon = [];
    c.sideIcon[6] = 1151;
    c.mapBuildBaseX = 3340;
    c.mapBuildBaseZ = 3246;
    c.statEffectiveLevel[3] = 99;
    c.var[172] = 1;
    c.var[300] = 1000;
    c.collision = [new CollisionMap()];
    c.collision[0].flags.fill(0);
    const worn = Array(14).fill(0);
    worn[3] = weapon + 1;
    if (weapon === 841) worn[13] = 883;
    IfType.list[1688] = { linkObjType: worn } as any;
    IfType.list[3214] = { linkObjType: [1382, 563, 386], linkObjNumber: [1, 40, 2] } as any;
    const packets: number[][] = [];
    c.out = {
        pos: 0,
        p1Enc(op: number) { packets.push([op]); },
        p2(n: number) { packets.at(-1)!.push(n); }
    };
    c.tryMove = () => { throw Error('Unexpected approach'); };
    control.arm('full', plan);
    return { ...f, packets };
}

test('Full Combat waits for our start and a new hit, then switches and casts Wind Bolt on the assigned slot', async () => {
    const { say, tick, packets, actions, states, type, c } = await fullRing(1 << 5);
    say('3');
    tick();
    say('FIGHT!', 1);
    tick();
    say('FIGHT!');
    tick(false);
    expect([packets, actions]).toEqual([[], []]);
    expect(states.at(-1)?.[0]).toContain('waiting for incoming hit');
    tick();
    expect(actions).toEqual([[0, 2]]);
    expect(packets).toEqual([[138, 1, 1160]]);
    await type('stop\r');
    expect(c.chatInput).toBe('');
    expect(states.at(-1)?.[1]).toBe(false);
    for (let i = 0; i < 10; i++) tick();
    expect(packets).toHaveLength(1);
});

for (const weapon of [1205, 841, 1215]) {
    test('Full Combat sends Fight without routing, magic, supplies, prayers or specials for weapon ' + weapon, async () => {
        const { tick, say, packets, actions } = await fullRing((1 << 1) | (1 << 6) | (1 << 13), weapon);
        say('FIGHT!');
        tick();
        expect(packets).toEqual([[51, 1]]);
        expect(actions.every(a => weapon === 841 && a === 1771)).toBe(true);
    });
}

test('Full Combat cancels the remainder of a switch on stop or rejected equip', async () => {
    for (const interrupt of [true, false]) {
        const { c, tick, say, packets, states } = await fullRing(1 << 5);
        c.useInventoryItem = () => interrupt && c.pvpAssistant.draft('stop');
        say('FIGHT!');
        tick();
        expect(packets).toEqual([]);
        if (interrupt) expect(states.at(-1)?.[1]).toBe(false);
        else expect(states.at(-1)?.[2]).toContain('blocked');
    }
});

test('Full Combat disarms on changed identity, lost hints, ambiguity, invalid arena or an unsupported rule', async () => {
    for (const change of [
        (c: any) => c.players[1].name = 'Other',
        (c: any) => c.hintType = 0,
        (c: any) => c.players[0].faceEntity = 32777,
        (c: any) => c.mapBuildBaseX = 3100,
        (c: any) => c.varServ[286] |= 1 << 12,
        (c: any) => c.var[108] = 3,
        (c: any) => c.mainModalId = 6412
    ]) {
        const { c, tick, say, packets, actions, states } = await fullRing(0);
        change(c);
        say('FIGHT!');
        tick();
        expect(states.at(-1)?.[1]).toBe(false);
        expect([packets, actions]).toEqual([[], []]);
    }
});

test('Full Combat disarms in the Wilderness when native retaliation is disabled', () => {
    const { c, control, plan, states, actions } = fixture();
    c.var[172] = 1;
    control.arm('full', plan);
    c.localPlayer.damageCycles[0]++;
    c.pvpAssistant.tick();
    expect(actions).toEqual([]);
    expect(states.at(-1)?.[0]).toContain('Enable Auto Retaliate');
});

test('Full Combat blocks casting through a wall or with the wrong magic tab', async () => {
    for (const wall of [true, false]) {
        const { c, say, tick, packets } = await fullRing(1 << 5);
        if (wall) c.collision[0].flags[CollisionMap.index(3, 2)] = 0x20000;
        else c.sideIcon[6] = 12855;
        say('FIGHT!');
        tick();
        expect(packets).toEqual([]);
    }
});

async function wild(mode: 'deathmatch' | 'escape' = 'deathmatch', weapon = 1333, underground = false) {
    const f = await fullRing(0, weapon);
    const { c, control, plan } = f;
    control.stop();
    c.mainOverlayId = underground ? 197 : 193;
    c.playerOp[1] = 'Attack';
    c.hintType = 0;
    c.mapBuildBaseX = 3105;
    c.mapBuildBaseZ = underground ? 9900 : 3751;
    c.var[172] = 0;
    c.localPlayer.faceEntity = -1;
    c.walkTo = (x: number, z: number) => {
        f.actions.push(['walk', x, z]);
        return { moved: true };
    };
    IfType.list[3214] = { linkObjType: [386], linkObjNumber: [1] } as any;
    control.arm('full', plan, mode);
    return f;
}

for (const underground of [false, true]) {
    test('Full Combat waits for a hit and matching native response, then attacks only the bound slot, underground=' + underground, async () => {
        const { c, tick, actions, packets, states, type } = await wild('deathmatch', 1333, underground);
        tick(false);
        tick();
        expect(states.at(-1)?.[0]).toContain('waiting for native retaliation');
        expect([actions, packets]).toEqual([[], []]);
        c.localPlayer.faceEntity = 32769;
        tick(false);
        expect(packets).toEqual([[51, 1]]);
        expect(states.at(-1)?.[0]).toContain('Rival');
        await type('stop');
        expect(c.chatInput).toBe('');
        tick();
        expect(states.at(-1)?.[1]).toBe(false);
        expect(packets).toHaveLength(1);
    });
}

test('Mid-fight Arm accepts an existing lock only after a fresh ordinary hit', async () => {
    const { c, tick, control, plan, packets } = await wild();
    c.localPlayer.faceEntity = 32769;
    tick(false);
    c.localPlayer.damageTypes[0] = 2;
    tick();
    expect(packets).toEqual([]);
    c.localPlayer.damageTypes[0] = 1;
    control.arm('full', plan, 'deathmatch');
    tick(false);
    expect(packets).toEqual([]);
    tick();
    expect(packets).toEqual([[51, 1]]);
});

test('Manual Wilderness selection changes opponents without accepting another attacker as the target', async () => {
    for (const spell of [undefined, 12871]) {
        const { c, tick, packets, states } = await wild();
        c.localPlayer.faceEntity = 32769;
        tick();
        expect(packets).toEqual([[51, 1]]);
        c.players[0] = { ...c.players[1], name: 'Second', faceEntity: -1 };
        expect(c.pvpAssistant.selectTarget(0, spell)).toBe(true);
        tick(false);
        expect(packets).toEqual([[51, 1], [51, 0]]);
        expect(states.at(-1)?.[0]).toContain('Second');
        c.players[0].faceEntity = 32777;
        c.localPlayer.faceEntity = 32768;
        tick();
        expect(states.at(-1)?.[1]).toBe(true);
        expect(packets.slice(1).every(p => p[1] === 0)).toBe(true);
        c.players[0] = { ...c.players[0] };
        tick(false);
        expect(states.at(-1)?.[1]).toBe(false);
    }
});

test('Wilderness re-arms after a kill or disappearance and accepts a new attacker', async () => {
    for (const kill of [false, true]) {
        const { c, tick, packets, states } = await wild();
        c.localPlayer.faceEntity = 32769;
        tick();
        if (kill) Object.assign(c.players[1], { health: 0, combatCycle: Number.MAX_SAFE_INTEGER });
        else c.playerCount = 1;
        tick(false);
        expect(states.at(-1)?.[0]).toContain('Armed');
        c.playerCount = 1;
        c.players[0] = { name: 'Next', x: 384, z: 256, faceEntity: 32777, headicons: 8, appearance: c.players[1].appearance };
        c.localPlayer.faceEntity = 32768;
        tick();
        expect(packets).toEqual([[51, 1], [51, 0]]);
    }
});

test('A fresh native lock through a delayed hit is valid, a stale cleared one is not', async () => {
    for (const clear of [false, true]) {
        const { c, tick, packets } = await wild();
        c.localPlayer.faceEntity = 32769;
        tick(false);
        if (clear) c.localPlayer.faceEntity = -1;
        for (let i = 0; i < 5; i++) tick(false);
        expect(packets).toEqual([]);
        tick();
        expect(packets).toEqual(clear ? [] : [[51, 1]]);
    }
});

test('Wilderness retains a confirmed opponent while another player faces us', async () => {
    const { c, tick, packets, states } = await wild();
    const events: any[] = [];
    c.duelCapture = { event: (kind: string, reason: string, frame: any, slot: number) =>
        events.push([kind, slot, frame?.threats.length]), order() {} };
    c.localPlayer.faceEntity = 32769;
    tick();
    c.players[0].faceEntity = 32777;
    tick(false);
    expect(events).toContainEqual(['retained', 1, 2]);
    c.localPlayer.faceEntity = -1;
    c.players[1].faceEntity = -1;
    for (let i = 0; i < 6; i++) tick(false);
    expect(states.at(-1)?.[1]).toBe(true);
    expect(packets.every(p => p[1] === 1)).toBe(true);
    c.players[1] = { ...c.players[1] };
    tick(false);
    expect(states.at(-1)?.[1]).toBe(false);
    expect(events.at(-1)?.[0]).toBe('disarmed');
});

test('A tentative observer cannot take priority over the first mutual engagement', async () => {
    const { c, tick, packets, states } = await wild();
    c.players[1].faceEntity = -1;
    c.players[0] = { ...c.players[1], faceEntity: 32777, name: 'Observer' };
    tick(false);
    c.players[1].faceEntity = 32777;
    c.localPlayer.faceEntity = 32769;
    tick();
    expect(packets).toEqual([[51, 1]]);
    expect(states.at(-1)?.[0]).toContain('Rival');
});

test('A contested opening waits for mutual targeting and a fresh hit, independent of player order', async () => {
    for (const ids of [[0, 1], [1, 0]]) {
        const { c, tick, packets } = await wild();
        c.playerIds = ids;
        c.players[0].faceEntity = 32777;
        tick();
        expect(packets).toEqual([]);
        c.localPlayer.faceEntity = 32769;
        tick(false);
        expect(packets).toEqual([]);
        tick();
        expect(packets).toEqual([[51, 1]]);
    }
});

test('Full Combat disarms on target replacement, loss of PvP permission, or a map transition', async () => {
    for (const change of [
        (c: any) => c.players[1] = { ...c.players[1] },
        (c: any) => c.players[1].name = 'Other',
        (c: any) => c.localPlayer.faceEntity = 32768,
        (c: any) => c.playerOp[1] = null,
        (c: any) => c.mainOverlayId = 197,
        (c: any) => c.mainOverlayId = -1,
        (c: any) => c.var[172] = 1,
        (c: any) => c.var[108] = 3,
        (c: any) => c.mainModalId = 6412,
        (c: any) => Object.assign(c, { npcCount: 1, npcIds: [0], npc: [{ faceEntity: 32777 }] })
    ]) {
        const { c, tick, packets, states } = await wild();
        c.localPlayer.faceEntity = 32769;
        tick();
        expect(packets).toHaveLength(1);
        change(c);
        tick();
        expect(states.at(-1)?.[1]).toBe(false);
        expect(packets).toHaveLength(1);
    }
});

test('Wilderness Full Combat rechecks the target between a staff switch and the cast', async () => {
    const { c, tick, packets } = await wild('deathmatch', 1205);
    c.players[1].x = 896;
    c.localPlayer.faceEntity = 32769;
    IfType.list[3214] = { linkObjType: [1382, 563, 386], linkObjNumber: [1, 40, 2] } as any;
    const changes: number[] = [];
    c.useInventoryItem = (slot: number) => {
        changes.push(slot);
        c.players[1].name = 'Other';
        return true;
    };
    tick();
    expect(changes).toEqual([0]);
    expect(packets).toEqual([]);
});

test('Full Combat honors Escape for an unarmed surface opening and leaves logout manual', async () => {
    for (const mode of ['escape', 'deathmatch'] as const) {
        const { c, control, tick, actions, states } = await wild(mode, -1);
        const { default: plans } = await import('../../../../control/bench/pvp/breakout/policies.json');
        IfType.list[3214] = { linkObjType: [], linkObjNumber: [] } as any;
        c.statEffectiveLevel[5] = 0;
        control.arm('full', plans[mode] as Parameters<typeof control.arm>[1], mode);
        c.localPlayer.faceEntity = 32769;
        tick();
        expect(actions.some(a => Array.isArray(a) && a[0] === 'walk')).toBe(mode === 'escape');
        expect(actions).not.toContain(2458);
        expect(states.at(-1)?.[0].includes('Disengaging')).toBe(mode === 'escape');
    }
});

for (const mode of ['deathmatch', 'escape'] as const) {
    test('Wilderness ' + mode + ' stays armed through auto-attacks and expires after real inactivity', async () => {
        const { c, tick, states, packets } = await wild(mode);
        c.localPlayer.faceEntity = 32769;
        tick();
        // Isolate the automatic swing from any further attack requests.
        c.interactPlayer = () => ({ success: false });
        for (let i = 0; i < 9; i++) tick(false);
        c.pvpSignal(c.localPlayer, 'animation', 376);
        tick(false);
        c.pvpSignals.clear();
        for (let i = 0; i < 10; i++) tick(false);
        expect(states.at(-1)?.[1]).toBe(true);
        tick(false);
        expect(states.at(-1)?.[0]).toContain('Contact expired');
        expect(states.at(-1)?.[1]).toBe(true);
        tick(false);
        expect(states.at(-1)?.[0]).toContain('waiting for incoming hit');
    });
}

test('Cross-Kit research candidate waits for contact and dispatches a single-target standard spell', async () => {
    const { browserCandidate } = await import('./cross-kit-candidate');
    for (const mode of ['escape', 'deathmatch'] as const) {
        const { c, control, plan, tick, packets } = await wild(mode, 1205);
        control.stop();
        c.players[1].x = 896;
        IfType.list[3214] = { linkObjType: [1382, 563, 386], linkObjNumber: [1, 40, 2] } as any;
        const local = helper(c, () => {}, undefined, browserCandidate);
        local.arm('full', plan, mode);
        tick(false);
        expect(packets).toEqual([]);
        c.localPlayer.faceEntity = 32769;
        tick();
        expect(packets).toEqual([[138, 1, 1160]]);
        local.stop();
    }
});

test('Corrected v14 waits for browser authorization, leaves logout manual and honors stop', async () => {
    const { browserCandidate } = await import('./tide-candidate');
    for (const mode of ['escape', 'deathmatch'] as const) {
        const { c, control, plan, tick, packets, actions } = await wild(mode, 1215);
        control.stop();
        const local = helper(c, () => {}, undefined, browserCandidate);
        local.arm('full', plan, mode);
        tick(false);
        tick();
        expect([actions, packets]).toEqual([[], []]);
        c.localPlayer.faceEntity = 32769;
        tick(false);
        expect(packets.length + actions.length).toBeGreaterThan(0);
        expect(actions).not.toContain(2458);
        local.stop();
        const sent = [packets.length, actions.length];
        tick();
        expect([packets.length, actions.length]).toEqual(sent);
    }
});

const stableStride = process.env.STRIDE_STABLE === '1';
const { strideStablePolicy } = await import('./stride-stable-candidate');
const nextStride = stableStride || process.env.STRIDE_NEXT === '1';
const { strideNextPolicy } = await import('./stride-next-candidate');
const distill = nextStride || process.env.DISTILL === '1';
const { distilledPolicy } = await import('./distilled-candidate');
const originalStride = !distill && process.env.STRIDE_ARCHIVE === '1';
const { stridePolicy } = await import('./stride-candidate');
const { candidateCombat: strideCombat } = await import('../../../engine/tools/lockstep/duel-combat');
const archivedStride = (await import('../../../../control/bench/pvp/stride/model.json')).default;
const testedPolicy = (mode: 'escape' | 'deathmatch', safety?: number) =>
    stableStride ? strideStablePolicy(mode, safety) : nextStride ? strideNextPolicy(mode, safety) : distill ? distilledPolicy(mode, safety) : stridePolicy(mode, safety, originalStride ? archivedStride : undefined);

// Run identical byte-level checks on the archived and current checkpoints.
for (const [prefix, browserCandidate] of [
    ['Archived Break Contact', (await import('./tide-candidate')).browserCandidate],
    ['Archived adaptive', (await import('./adaptive-candidate')).adaptiveBrowser],
    ['Archived unified v14', (await import('./unified-candidate')).unifiedBrowser],
    ['v16.4 Duel historical', (await import('./v164-candidate')).v164Browser],
    ['v16.5 Duel Frontier', (await import('./v165-candidate')).v165Browser],
    ['Browser qualification', strideCombat(testedPolicy)]
] as const) {
    // Capture bytes from Client's packet writer, without a socket or a live account.
    test(prefix + ' · Duel Arena gates Fight on countdown and incoming contact and honors stop', async () => {
        const { c, plan, control, tick, say, actions } = await fullRing((1 << 1) | (1 << 6) | (1 << 13));
        control.stop();
        const bytes = new Uint8Array(64);
        const out = c.out = new Packet(bytes);
        const candidate = helper(c, () => {}, undefined, browserCandidate);
        candidate.arm('full', plan, 'deathmatch');
        say('3');
        tick();
        say('FIGHT!', 1);
        tick();
        say('FIGHT!');
        tick(false);
        expect([out.pos, actions]).toEqual([0, []]);
        tick();
        expect([...bytes.slice(0, out.pos)]).toEqual([51, 0, 1]);
        candidate.stop();
        tick();
        expect(out.pos).toBe(3);
    });

    test(prefix + ' · Wilderness requires native authorization before attack and honors stop', async () => {
        const { c, plan, control, tick, actions } = await wild('deathmatch', 1333);
        control.stop();
        const bytes = new Uint8Array(64);
        const out = c.out = new Packet(bytes);
        const candidate = helper(c, () => {}, undefined, browserCandidate);
        candidate.arm('full', plan, 'deathmatch');
        tick(false);
        tick();
        expect([out.pos, actions]).toEqual([0, []]);
        c.localPlayer.faceEntity = 32769;
        tick(false);
        expect([...bytes.slice(0, out.pos)]).toEqual([51, 0, 1]);
        candidate.stop();
        tick();
        expect(out.pos).toBe(3);
    });

    async function wildernessPacket(preference: number, attack: boolean, wait = 1) {
        const { c, plan, control, tick, actions } = await wild('escape', -1);
        control.stop();
        const bytes = new Uint8Array(128);
        const out = c.out = new Packet(bytes);
        IfType.list[3214] = { linkObjType: [], linkObjNumber: [] } as any;
        delete c.walkTo;
        delete c.tryMove;
        // Exercise both packets. The distilled policy routes in the original
        // opening and attacks on open ground outside the escape corridor.
        c.mapBuildBaseX = distill && attack ? 3088 : 3055;
        c.mapBuildBaseZ = 3701;
        c.localPlayer.x = c.localPlayer.z = 52 * 128;
        c.players[1].x = 53 * 128;
        c.players[1].z = 52 * 128;
        c.localPlayer.routeX = c.localPlayer.routeZ = [52];
        c.dirMap = new Int32Array(104 * 104);
        c.distMap = new Int32Array(104 * 104);
        c.routeX = new Int32Array(4096);
        c.routeZ = new Int32Array(4096);
        c.keyHeld = new Int32Array(128);
        c.projectTileToScreen = () => null;
        const candidate = helper(c, () => {}, undefined, browserCandidate);
        candidate.arm('full', plan, 'escape', preference);
        for (let i = 0; i < wait; i++) tick(false);
        expect(out.pos).toBe(0);
        c.localPlayer.faceEntity = 32769;
        tick();
        if (attack) {
            expect([...bytes.slice(0, out.pos)]).toEqual([51, 0, 1]);
        } else {
            expect(bytes[0]).toBe(234);
            expect(bytes[1]).toBe(out.pos - 2);
            expect(bytes[2]).toBe(1);
        }
        expect(actions).not.toContain(2458);
        candidate.stop();
        const sent = out.pos;
        tick();
        expect(out.pos).toBe(sent);
    }

    test(prefix + ' · Wilderness Escape writes a routed movement packet and leaves logout manual', async () => {
        const stride = prefix === 'Browser qualification';
        await wildernessPacket(stride && originalStride ? 100 : 50, false, stride && !distill && !originalStride ? 5 : 1);
    });
    if (prefix === 'Browser qualification') {
        test(distill ? 'Browser qualification · Stride attacks the assigned target on open ground' : 'Browser qualification · Stride at neutral safety attacks the assigned target in the same opening', async () => {
            if (distill) {
                await wildernessPacket(50, false, 5);
                await wildernessPacket(100, false, 5);
            }
            await wildernessPacket(50, true, distill ? 5 : 1);
            if (!originalStride) await wildernessPacket(100, true, distill ? 5 : 1);
        });
    }

    test(prefix + ' · Duel Arena serializes Standard spell on the assigned opponent', async () => {
        const { c, plan, control, tick, say } = await fullRing((1 << 1) | (1 << 5));
        control.stop();
        const bytes = new Uint8Array(64);
        const out = c.out = new Packet(bytes);
        const candidate = helper(c, () => {}, undefined, browserCandidate);
        candidate.arm('full', plan, 'deathmatch');
        say('FIGHT!');
        tick(false);
        expect(out.pos).toBe(0);
        tick();
        expect([...bytes.slice(0, out.pos)]).toEqual([138, 0, 1, 4, 136]);
        candidate.stop();
        tick();
        expect(out.pos).toBe(5);
    });
}

test('Browser qualification · safety reaches the shared policy at all five settings', async () => {
    const { candidateCombat } = await import('../../../engine/tools/lockstep/duel-combat');
    const unifiedPolicy = testedPolicy;
    const seen: number[] = [];
    const observe = candidateCombat((mode, safety) => {
        const policy = unifiedPolicy(mode, safety);
        expect(mode).toBe('escape');
        expect(policy.weights).toBe(unifiedPolicy('deathmatch').weights);
        seen.push(policy.safety);
        return policy;
    });
    for (const value of [0, 25, 50, 75, 100]) {
        const { c, plan, control, tick } = await wild('escape', -1);
        control.stop();
        const candidate = helper(c, () => {}, undefined, observe);
        candidate.arm('full', plan, 'escape', value);
        tick(false);
        c.localPlayer.faceEntity = 32769;
        tick();
        candidate.stop();
    }
    expect(seen).toEqual([0, 25, 50, 75, 100]);
    for (const invalid of [-1, 101, Infinity, NaN]) expect(() => unifiedPolicy('escape', invalid)).toThrow('Invalid safety');
});

test('Browser qualification · a single movement packet preserves the turn and stops before an unreachable corner', async () => {
    const { c, control } = await wild('escape', -1);
    control.stop();
    const bytes = new Uint8Array(128);
    const out = c.out = new Packet(bytes);
    delete c.walkTo;
    delete c.tryMove;
    c.mapBuildBaseX = 3050;
    c.mapBuildBaseZ = 3640;
    c.localPlayer.routeX = [52];
    c.localPlayer.routeZ = [49];
    c.dirMap = new Int32Array(104 * 104);
    c.distMap = new Int32Array(104 * 104);
    c.routeX = new Int32Array(4096);
    c.routeZ = new Int32Array(4096);
    c.keyHeld = new Int32Array(128);
    c.projectTileToScreen = () => null;
    expect(c.walkTo(3109, 3699, true, [3109, 3689]).moved).toBe(true);
    expect([...bytes.slice(0, out.pos)]).toEqual([234, 7, 1, 3109 >> 8, 3109 & 255, 3689 >> 8, 3689 & 255, 0, 10]);
    out.pos = 0;
    c.collision[0].flags[CollisionMap.index(55, 49)] = 0xffffff;
    expect(c.walkTo(3109, 3699, true, [3109, 3689]).moved).toBe(true);
    const x = (bytes[3] << 8) + bytes[4];
    const z = (bytes[5] << 8) + bytes[6];
    const turns = [[x, z]];
    const signed = new Int8Array(bytes.buffer);
    for (let i = 7; i < out.pos; i += 2) turns.push([x + signed[i], z + signed[i + 1]]);
    expect(turns.some(([, tz]) => tz !== 3689 && tz !== 3699)).toBe(true);
    expect(turns.slice(-2)).toEqual([[3109, 3689], [3109, 3699]]);
    const sent = out.pos;
    c.collision[0].flags.fill(0xffffff);
    expect(c.walkTo(3109, 3699, true, [3109, 3689]).moved).toBe(false);
    expect(c.walkTo(3109, 3699, true, [3000, 3689]).moved).toBe(false);
    expect(out.pos).toBe(sent);
});

test('Stride · a melee-distance protection switch sends Snare to the assigned duelist', async () => {
    const { c, control, plan, say, tick } = await fullRing(0, 1383);
    control.stop();
    c.statEffectiveLevel[6] = 50;
    IfType.list[3214] = { linkObjType: [4152, 562, 558, 386], linkObjNumber: [1, 3, 4, 1] } as any;
    const out = c.out = new Packet(new Uint8Array(64));
    const actor = helper(c, () => {}, undefined, strideCombat(strideStablePolicy));
    actor.arm('full', plan, 'deathmatch');
    say('FIGHT!');
    c.players[1].headicons = 32;
    tick();
    out.pos = 0;
    c.players[1].headicons = 8;
    tick();
    expect([...out.data.slice(0, out.pos)]).toEqual([138, 0, 1, 6, 46]);
    actor.stop();
});

const { guidedBrowser } = await import('./guided-candidate');
for (const hit of [true, false]) {
    test('Guided Stride decodes a Snare ' + (hit ? 'hit, walks under and exits' : 'miss without stepping under'), async () => {
        const { c, control, plan, say, tick } = await fullRing(0, 1383);
        control.stop();
        c.statEffectiveLevel[6] = 50;
        const runes = [1, 60, 80];
        IfType.list[3214] = { linkObjType: [4152, 562, 558], linkObjNumber: runes } as any;
        const out = c.out = new Packet(new Uint8Array(256));
        delete c.walkTo;
        delete c.tryMove;
        c.localPlayer.routeX = [2];
        c.localPlayer.routeZ = [2];
        c.dirMap = new Int32Array(104 * 104);
        c.distMap = new Int32Array(104 * 104);
        c.routeX = new Int32Array(4096);
        c.routeZ = new Int32Array(4096);
        c.keyHeld = new Int32Array(128);
        c.projectTileToScreen = () => null;
        const records: string[] = [];
        const actor = helper(c, (_, __, record) => { if (record) records.push(record); }, undefined, guidedBrowser);
        actor.arm('full', plan, 'deathmatch');
        say('FIGHT!');
        c.players[1].headicons = 32;
        tick();
        out.pos = 0;
        c.players[1].headicons = 8;
        tick();
        expect([...out.data.slice(0, out.pos)]).toEqual([138, 0, 1, 6, 46]);
        expect(records.at(-1)).toContain('cast snare sent');
        out.pos = 0;
        runes[1] -= 3;
        runes[2] -= 4;
        c.getPlayerPosDecodeExtended(c.players[1], 1, PlayerUpdate.SPOTANIM, new Packet(Uint8Array.of(0, hit ? 180 : 85, 0, 0, 0, 0)));
        tick(false);
        c.pvpSignals.clear();
        if (hit) {
            expect(records.at(-1)).toContain('walk under');
            expect(records.at(-1)).toContain('target effect 180');
            expect(out.data[0]).toBe(234);
            c.localPlayer.routeX[0] = 3;
            out.pos = 0;
            tick(false);
            tick(false);
            expect(out.pos).toBe(0);
            tick(false);
            expect(records.at(-1)).toContain('step out');
            expect(out.data[0]).toBe(234);
        } else {
            expect(records.at(-1)).not.toContain('walk under');
            expect(out.pos).toBe(0);
        }
        actor.stop();
    });
}

test('Guided Stride records a failed staff switch and suppresses the dependent Snare', async () => {
    const { c, control, plan, say, tick } = await fullRing(0, 4151);
    control.stop();
    c.statEffectiveLevel[6] = 50;
    IfType.list[3214] = { linkObjType: [1384, 562, 558], linkObjNumber: [1, 60, 80] } as any;
    c.useInventoryItem = () => false;
    const records: string[] = [];
    const actor = helper(c, (_, __, record) => { if (record) records.push(record); }, undefined, guidedBrowser);
    const out = c.out = new Packet(new Uint8Array(256));
    actor.arm('full', plan, 'deathmatch');
    say('FIGHT!');
    c.players[1].headicons = 32;
    tick();
    c.players[1].headicons = 8;
    out.pos = 0;
    tick();
    expect(out.pos).toBe(0);
    expect(records.at(-1)).toContain('equipment request refused');
    expect(records.at(-1)).toContain('cast snare skipped after blocked prerequisite');
    actor.stop();
});

const { loadoutBrowser } = await import('./guided-candidate');
for (const [bits, allowed] of [[0, [1019, 1708, 1185]], [1 << 3, [1708]], [1 << 11, [1019, 1185]], [(1 << 3) | (1 << 11), []]] as const) {
    test('v15.2 confirms only permitted accessory slots, duel bits ' + bits, async () => {
        const { c, control, plan, say, tick } = await fullRing(bits, 1305);
        control.stop();
        const ids = [1019, 1708, 1185];
        const inv = ids.map(id => id + 1);
        IfType.list[3214] = { linkObjType: inv, linkObjNumber: [1, 1, 1] } as any;
        const sent: number[] = [], records: string[] = [];
        c.useInventoryItem = (slot: number, option: number) => {
            expect(option).toBe(2);
            sent.push(ids[slot]);
            return true;
        };
        const actor = helper(c, (_, __, record) => { if (record) records.push(record); }, undefined, loadoutBrowser);
        actor.arm('full', plan, 'deathmatch');
        say('FIGHT!');
        tick();
        expect(sent.slice().sort()).toEqual([...allowed].sort());
        expect(records.at(-1)).not.toContain('confirmed #');
        tick(false);
        expect(sent.length).toBe(allowed.length);
        for (const id of allowed) {
            const index = ids.indexOf(id);
            IfType.list[1688]!.linkObjType![[1, 2, 5][index]] = id + 1;
            inv[index] = 0;
        }
        tick(false);
        for (const id of allowed) expect(records.at(-1)).toContain('confirmed #' + id);
        if (bits) expect(records.join(' ')).toContain('duel restriction');
        actor.stop();
    });
}

test('v15.2 refuses an optional cape without cancelling the attack or retrying every tick', async () => {
    const { c, control, plan, say, tick } = await fullRing(0, 1305);
    control.stop();
    IfType.list[3214] = { linkObjType: [1020], linkObjNumber: [1] } as any;
    let attempts = 0;
    c.useInventoryItem = () => { attempts++; return false; };
    const records: string[] = [];
    const actor = helper(c, (_, __, record) => { if (record) records.push(record); }, undefined, loadoutBrowser);
    actor.arm('full', plan, 'deathmatch');
    say('FIGHT!');
    tick();
    expect(records.at(-1)).toContain('equipment request refused');
    expect(records.at(-1)).toContain('attack sent');
    for (let i = 0; i < 5; i++) tick(false);
    expect(attempts).toBe(1);
    expect(records.join(' ')).toContain('unconfirmed #1019');
    actor.stop();
});

const { switchBrowser } = await import('./guided-candidate');

test('v15.3 waits for the hidden-quest sword to be worn before sending Cleave and Fight', async () => {
    const { c, control, plan, say, tick, packets, actions } = await fullRing(0, 1383);
    control.stop();
    const inv = [1306, 3141];
    IfType.list[3214] = { linkObjType: inv, linkObjNumber: [1, 1] } as any;
    const sent: number[] = [], records: string[] = [];
    c.useInventoryItem = (slot: number) => { sent.push(inv[slot] - 1); return true; };
    c.sideIcon[0] = 2423;
    IfType.list[2423] = { children: [7587] } as any;
    IfType.list[7587] = { buttonText: 'Use Special Attack' } as any;
    c.players[1].headicons = 0;
    const actor = helper(c, (_, __, record) => { if (record) records.push(record); }, undefined, switchBrowser);
    actor.arm('full', plan, 'deathmatch');
    say('FIGHT!');
    tick();
    expect(sent).toEqual([1305]);
    expect(actions).not.toContain(7587);
    expect(packets).toEqual([]);
    expect(records.join(' ')).toContain('quest unknown');
    IfType.list[1688]!.linkObjType![3] = 1306;
    inv[0] = 1384;
    tick(false);
    expect(records.join(' ')).toContain('confirmed #1305');
    expect(sent).toContain(3140);
    expect(actions.filter(action => action === 7587)).toHaveLength(1);
    expect(packets).toEqual([[51, 1]]);
    actor.stop();
});

test('v15.3 can cast through a refused optional armour removal', async () => {
    const { c, control, plan, say, tick, packets } = await fullRing(0, 1383);
    control.stop();
    c.statEffectiveLevel[6] = 50;
    IfType.list[3214] = { linkObjType: [4152, 562, 558], linkObjNumber: [1, 60, 80] } as any;
    IfType.list[1688]!.linkObjType![0] = 1164;
    IfType.list[1688]!.linkObjType![5] = 1202;
    const removed: number[] = [];
    c.clickEquipmentSlot = (slot: number) => { removed.push(slot); return false; };
    const actor = helper(c, () => {}, undefined, switchBrowser);
    actor.arm('full', plan, 'deathmatch');
    say('FIGHT!');
    c.players[1].headicons = 32;
    tick();
    packets.length = 0;
    c.players[1].headicons = 8;
    tick();
    expect(removed).toEqual([5, 0]);
    expect(packets).toEqual([[138, 1, 1582]]);
    actor.stop();
});

const { v16Browser } = await import('./v16-candidate');

const { v161Browser } = await import('./v161-candidate');
for (const [version, browser] of [['v16', v16Browser], ['v16.1', v161Browser]] as const) {
    test(version + ' traces its legal choices and keeps the Browser contact gate and assigned slot', async () => {
        const { c, control, plan, say, tick, packets } = await fullRing(0, 1305);
        control.stop();
        IfType.list[3214] = { linkObjType: [1384, 562, 558], linkObjNumber: [1, 80, 100] } as any;
        c.sideIcon[0] = 2423;
        IfType.list[2423] = { children: [7587] } as any;
        IfType.list[7587] = { buttonText: 'Use Special Attack' } as any;
        const records: string[] = [];
        const actor = helper(c, (_, __, record) => { if (record) records.push(record); }, undefined, browser);
        actor.arm('full', plan, 'deathmatch');
        say('FIGHT!');
        tick(false);
        expect(packets).toEqual([]);
        tick();
        expect(records.at(-1)).toContain(version + ' ');
        expect(records.at(-1)).toContain('options melee');
        expect(packets.length).toBe(1);
        expect(packets[0][1]).toBe(1);
        actor.stop();
    });
}

for (const outcome of ['victory', 'death'] as const) {
    test('decoded FIGHT! through ' + outcome + ' records only the marked duel, including manual play', async () => {
        const { duelCapture } = await import('../../../../control/duel-capture.js');
        const { c, receive, control } = await ring();
        control.stop();
        const saved: import('../../../../control/duel-capture.js').Duel[] = [];
        c.duelCapture = duelCapture('Scout', 'local', fight => saved.push(fight));
        c.entityUpdateIds = [];
        c.localPlayer = c.players[2047] = Object.assign(new ClientPlayer(), c.localPlayer);
        const update = (...bytes: number[]) => receive(ServerProt.PLAYER_INFO, [0x80, 0x47, 0xff, ...bytes]);
        const bytes = (s: string) => Array.from(new TextEncoder().encode(s + '\n'));
        await update(PlayerUpdate.SAY, ...bytes('1'));
        await update(PlayerUpdate.SAY, ...bytes('FIGHT!'));
        c.out = {p1Enc() {}, p2() {}};
        c.tryMove = () => true;
        Object.assign(c.players[1], { routeX: [3], routeZ: [2] });
        const { MiniMenuAction } = await import('#/client/MiniMenuAction.js');
        Object.assign(c, { menuAction: [MiniMenuAction.OP_PLAYER2], menuParamA: [1], menuParamB: [0], menuParamC: [0] });
        c.doAction(0);
        await update(PlayerUpdate.HITMARK, 2, 1, 40, 99);
        expect(saved).toHaveLength(0);
        await receive(ServerProt.HINT_ARROW, [0,0,0,0,0,0]);
        await update(PlayerUpdate.SAY, ...bytes('after'));
        if (outcome === 'victory') {
            IfType.list[6825] = {} as any;
            c.sideIcon = [];
            await receive(ServerProt.IF_SETTEXT, [26,169,...bytes('You are victorious!')]);
        } else await receive(ServerProt.MESSAGE_GAME, bytes('Oh dear you are dead!'));
        expect(saved).toHaveLength(1);
        const fight = saved[0]!;
        expect(fight.result).toBe(outcome);
        expect(fight.frames).toHaveLength(2);
        expect(fight.frames[0]!.manual).toEqual([['fight', 1]]);
        expect(fight.opponent).toBe('Rival');
        expect(JSON.stringify(fight)).not.toContain('Nearby');
    });
}

const { browserModels } = await import('./browser-models.js');
const { versions, duelCapture } = await import('../../../../control/duel-capture.js');
const { installAssistant } = await import('../../../../control/fleet-pvp-assistant.js');

for (const [id, label] of Object.entries({ ...versions, observe: 'observe', defend: 'defend', retaliate: 'retaliate' })) {
    test(label + ' · Browser records Duel Arena wins and losses with the armed policy', async () => {
        const { mkdtempSync, rmSync } = await import('node:fs');
        const { tmpdir } = await import('node:os');
        const { join } = await import('node:path');
        const { duelReceiver } = await import('../../../../control/duel-archive.js');
        const { uploadDuel } = await import('../../../../control/duel-upload.js');
        const dir = mkdtempSync(join(tmpdir(), 'browser-duel-'));
        const receiver = duelReceiver();
        const full = Object.hasOwn(versions, id);
        const globals = { document, window };
        function element() {
            return { value: '', disabled: false, hidden: false, textContent: '', onclick() {}, onchange() {}, setAttribute() {}, replaceChildren() {}, prepend() {} };
        }
        const nodes = new Map<string, ReturnType<typeof element>>();
        function get(key: string) {
            if (!nodes.has(key)) nodes.set(key, element());
            return nodes.get(key)!;
        }
        try {
            Object.assign(globalThis, {
                document: { getElementById: get, querySelector: () => null, createElement: element },
                window: { addEventListener() {}, setInterval() {} }
            });
            for (const result of ['victory', 'death']) {
                nodes.clear();
                const { c, control, receive } = await fullRing((1 << 1) | (1 << 6) | (1 << 13));
                control.stop();
                if (id === 'retaliate') c.var[172] = 0;
                c.entityUpdateIds = [];
                c.localPlayer = c.players[2047] = Object.assign(new ClientPlayer(), c.localPlayer);
                c.localPlayer.routeX[0] = c.localPlayer.routeZ[0] = 2;
                const saved: import('../../../../control/duel-capture.js').Duel[] = [];
                c.duelCapture = duelCapture('Scout', 'local', fight => saved.push(fight));
                get('pvp-mode').value = full ? 'full' : id;
                get('pvp-model').value = id;
                get('pvp-settings').value = 'deathmatch';
                installAssistant(c, browserModels);
                expect(get('pvp-pursuit').disabled).toBe(id !== 'v165');
                if (id === 'v165') {
                    get('pvp-settings').value = 'pursuit';
                    get('pvp-model').value = 'stride';
                    get('pvp-model').onchange();
                    expect(get('pvp-pursuit').hidden).toBe(true);
                    expect(get('pvp-settings').value).toBe('escape');
                    get('pvp-model').value = id;
                    get('pvp-model').onchange();
                    expect(get('pvp-pursuit').disabled).toBe(false);
                    get('pvp-settings').value = 'pursuit';
                    get('pvp-settings').onchange();
                    expect(get('pvp-safety').disabled).toBe(true);
                }
                get('pvp-arm').onclick();
                expect(get('pvp-mode').disabled).toBe(true);
                const update = (...data: number[]) => receive(ServerProt.PLAYER_INFO, [0x80, 0x47, 0xff, ...data]);
                const bytes = (s: string) => Array.from(new TextEncoder().encode(s + '\n'));
                await update(PlayerUpdate.SAY, ...bytes('FIGHT!'));
                await update(PlayerUpdate.HITMARK, 2, 1, 97, 99);
                if (result === 'victory') {
                    IfType.list[6825] = {} as any;
                    await receive(ServerProt.IF_SETTEXT, [26, 169, ...bytes('You are victorious!')]);
                } else await receive(ServerProt.MESSAGE_GAME, bytes('Oh dear you are dead!'));
                expect(saved).toHaveLength(1);
                const fight = saved[0]!;
                expect(fight.frames.map(f => f.model || f.mode)).toEqual([label, label]);
                if (full) {
                    expect(fight.frames[1]!.orders.some(o => o.result === 'sent')).toBe(true);
                    expect(fight.frames[1]!.record).toBeTruthy();
                    expect(get('pvp-save-trace').hidden).toBe(false);
                }
                await uploadDuel(fight, async (url, init) => {
                    const status = await receiver(dir, new Request('https://test' + url, init));
                    return Response.json({ saved: status === 200 }, { status });
                });
                const archived = await Bun.file(join(dir, fight.id + '.json')).json();
                expect(archived.summary).toMatchObject({ source: 'in-game-duel', model: label, result, valid: true, ticks: 2 });
            }
        } finally {
            Object.assign(globalThis, globals);
            rmSync(dir, { recursive: true, force: true });
        }
    });
}

for (const [version, factory] of [
    ['v16.4', (await import('./v164-candidate')).v164Browser],
    ['v16.5', (await import('./v165-candidate')).v165Browser]
] as const) {
    for (const [held, pack, attack, energy, flags] of [
        [1383, [1305, 4151], 99, 1000, 0],
        [1383, [4151, 1305], 99, 1000, 0],
        [1383, [1305, 4151], 69, 1000, 0],
        [1383, [1305, 4151], 70, 1000, 0],
        [1305, [4151], 99, 1000, 0],
        [1305, [4151], 99, 0, 0],
        [1305, [4151], 99, 240, 0],
        [1305, [4151], 99, 250, 0],
        [1305, [4151], 99, 1000, 1 << 13],
        [4151, [1305], 99, 1000, 0]
    ] as const) {
        test(version + ' weapon decision ' + [held, pack, attack, energy, flags].join('/'), async () => {
            const { c, control, plan, say, tick, packets, actions } = await fullRing(flags, held);
            control.stop();
            c.statBaseLevel[0] = c.statEffectiveLevel[0] = attack;
            c.var[300] = energy;
            c.players[1].headicons = 0;
            c.sideIcon[0] = 2423;
            IfType.list[2423] = { children: [7587] } as any;
            IfType.list[7587] = { buttonText: 'Use Special Attack' } as any;
            IfType.list[3214] = { linkObjType: pack.map(id => id + 1), linkObjNumber: pack.map(() => 1) } as any;
            const sent: number[] = [], records: string[] = [];
            c.useInventoryItem = (slot: number) => { sent.push(pack[slot]); return true; };
            const actor = helper(c, (_, __, record) => { if (record) records.push(record); }, undefined, factory);
            actor.arm('full', plan, 'deathmatch');
            say('FIGHT!');
            tick();
            const cleave = held === 1305 && energy >= 250 && !flags;
            expect(sent).toEqual(held === 4151 || cleave ? [] : [attack < 70 ? 1305 : 4151]);
            expect(actions).toEqual(cleave ? [7587] : []);
            expect(packets).toEqual(attack < 70 ? [] : [[51, 1]]);
            if (attack < 70) expect(records.join(' ')).toContain('Attack 70 required');
            actor.stop();
        });
    }
}

test('Frontier Pursuit requires native retaliation, targets the assigned slot and stops', async () => {
    const { c, tick, control, plan, packets, actions } = await wild();
    control.stop();
    const records: string[] = [];
    const hunter = helper(c, (_, __, record) => { if (record) records.push(record); }, undefined, browserModels.v165);
    hunter.arm('full', plan, 'pursuit');
    tick(false);
    tick();
    expect([packets, actions]).toEqual([[], []]);
    c.localPlayer.faceEntity = 32769;
    tick(false);
    expect(packets).toEqual([[51, 1]]);
    expect(records.join(' ')).toContain('observed gap');
    hunter.stop();
    tick();
    expect(packets).toHaveLength(1);
});

test('Pursuit selection still uses Duel Arena restrictions in the ring', async () => {
    const { c, control, plan, say, tick, packets, actions } = await fullRing((1 << 1) | (1 << 6) | (1 << 13));
    control.stop();
    const actor = helper(c, () => {}, undefined, browserModels.v165);
    actor.arm('full', plan, 'pursuit');
    tick();
    expect(packets).toEqual([]);
    say('FIGHT!');
    tick();
    expect(packets).toEqual([[51, 1]]);
    expect(actions).toEqual([]);
    actor.stop();
});

test('Frontier uses the guided Wilderness controller only for Deathmatch and Pursuit', async () => {
    for (const mode of ['escape', 'deathmatch', 'pursuit'] as const) {
        const { c, plan, control, tick, packets } = await wild();
        control.stop();
        const records: string[] = [];
        const actor = helper(c, (_, __, record) => { if (record) records.push(record); }, undefined, browserModels.v165);
        actor.arm('full', plan, mode);
        tick();
        expect(packets).toEqual([]);
        c.localPlayer.faceEntity = 32769;
        tick(false);
        expect(records.length).toBeGreaterThan(0);
        expect(records.some(r => r.includes('observed gap'))).toBe(mode !== 'escape');
        actor.stop();
    }
});
