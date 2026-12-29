import { afterEach, expect, test } from 'bun:test';
import '../lite/dom-shim.js';

const { Client } = await import('../client/Client.js');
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
    const control = helper(c, () => {});
    const plan = { fallback: { eat: 60, overhead: 'close' as const, boost: false, swap: false }, byKit: {} };
    control.arm('retaliate', plan);
    return {
        c,
        actions,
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

test('only the active Wilderness overlay allows actions and an ambiguous target blocks assistance', () => {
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
