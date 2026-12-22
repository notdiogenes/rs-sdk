import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { BotSDK } from '../index';
import { BotActions } from '../actions';
import * as planner from '../navgrid/planner-client';
import { solveToolkitRoute } from '../navgrid/planner-engine';
import type { BotAction, BotWorldState } from '../types';

afterEach(() => mock.restore());

const here = { x: 2743, z: 3157, level: 0 };
const stand = { x: 2745, z: 3152, level: 0 };
const ack = { success: true, message: 'dispatched' };
function fixture() {
    const sdk = new BotSDK({ botUsername: 'interaction-test' });
    const sent: BotAction[] = [];
    const npc = { index: 3, id: 42, name: 'Guide', x: 2743, z: 3156, tileX: 2744, tileZ: 3152, size: 1,
        optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }, { opIndex: 2, text: 'Attack' }] };
    const state = {
        inGame: true, tick: 10, nearbyNpcs: [npc], nearbyLocs: [], inventory: [{ id: 97, slot: 0, count: 1 }],
        player: { worldX: here.x, worldZ: here.z, level: 0, lifeId: 2, animId: -1 },
        dialog: { isOpen: false }, interface: { isOpen: false }, gameMessages: [],
    } as unknown as BotWorldState;
    Object.assign(sdk, { state, isConnected: () => true, sendPacket: async (a: BotAction) => { sent.push(a); return ack; } });
    const walk = spyOn(BotActions.prototype, 'walkTo').mockImplementation(async (x, z) => {
        Object.assign(state.player!, { worldX: x, worldZ: z });
        return ack;
    });
    const route = spyOn(planner, 'requestToolkitRoute').mockResolvedValue({ id: 1, plan: null, npcStand: stand });
    return { sdk, state, sent, route, walk, npc };
}

test.each(['interactNpc', 'talkToNpc', 'useItemOnNpc'] as const)('%s moves to a checked tile before the only packet', async kind => {
    const { sdk, sent, route, walk } = fixture();
    const r = await (kind === 'interactNpc' ? sdk.sendInteractNpc(3) :
        kind === 'talkToNpc' ? sdk.sendTalkToNpc(3) : sdk.sendUseItemOnNpc(0, 3));
    expect(r.success).toBeTrue();
    expect(route.mock.calls[0]![1]).toEqual({ x: 2744, z: 3152, level: 0 });
    expect(walk).toHaveBeenCalledWith(stand.x, stand.z, 0);
    expect(sent.map(a => a.type)).toEqual([kind]);
});

test.each(['replaced', 'lost item', 'option', 'unreachable', 'death', 'moved', 'size'] as const)('recheck after walking: %s', async mode => {
    const { sdk, state, sent, walk, npc, route } = fixture();
    walk.mockImplementation(async (x, z) => {
        Object.assign(state.player!, { worldX: x, worldZ: z });
        if (mode === 'replaced') npc.id++;
        if (mode === 'lost item') state.inventory[0]!.id++;
        if (mode === 'option') npc.optionsWithIndex[0]!.text = 'Pay';
        if (mode === 'unreachable') state.nearbyNpcs[0]!.reachable = false;
        if (mode === 'death') state.player!.lifeId++;
        if (mode === 'moved') npc.tileX++;
        if (mode === 'size') npc.size++;
        return ack;
    });
    route.mockResolvedValueOnce({ id: 1, plan: null, npcStand: stand }).mockResolvedValue({ id: 2, plan: null });
    const r = await (mode === 'lost item' ? sdk.sendUseItemOnNpc(0, 3) : sdk.sendInteractNpc(3));
    expect(r.success).toBeFalse();
    expect(route).toHaveBeenCalledTimes(mode === 'moved' || mode === 'size' ? 2 : 1);
    expect(sent).toHaveLength(0);
});

test('no route suppresses NPC packets, including an adjacent appearance watch', async () => {
    const { sdk, sent, route } = fixture();
    route.mockResolvedValue({ id: 1, plan: null });
    for (const result of [await sdk.sendTalkToNpc(3), await sdk.sendUseItemOnNpc(0, 3),
        await sdk.sendInteractNpc(3), await sdk.sendSpellOnNpc(3, 1152),
        await sdk.sendAttackNpcOnAppearance(5, 42, { ...here, x: here.x + 1 }, 15)]) {
        expect(result.reason).toBe('cant_reach');
    }
    expect(sent).toHaveLength(0);
});

test('a ranged attack, spell and counter bank use sight from the current tile', async () => {
    const { sdk, sent, state, route, walk, npc } = fixture();
    route.mockResolvedValue({ id: 1, plan: null, npcStand: here });
    state.combatStyle = { currentStyle: 0, styles: [{ index: 0, damageType: 'Ranged' }] } as BotWorldState['combatStyle'];
    await sdk.sendInteractNpc(3, 2);
    await sdk.sendSpellOnNpc(3, 1152);
    npc.optionsWithIndex.push({ opIndex: 3, text: 'Bank' });
    await sdk.sendInteractNpc(3, 3);
    expect(route.mock.calls.map(c => c[2].npcRange)).toEqual([10, 10, 2]);
    expect(sent.map(a => a.type)).toEqual(['interactNpc', 'spellOnNpc', 'interactNpc']);
    expect(walk).not.toHaveBeenCalled();
});

test('real planner rejects overlap and out-of-range spells, and allows an open shot', () => {
    const sight = (x: number) => solveToolkitRoute({ id: 1, from: here, to: { ...here, x },
        opts: { npcSize: 1, npcRange: 10 } }).npcStand;
    expect(sight(here.x)).toBeUndefined();
    expect(sight(here.x + 11)).toBeUndefined();
    expect(sight(here.x + 2)).toEqual(here);
}, 30000);

test('a wall blocks the shot between two adjacent walkable tiles', () => {
    const from = { level: 0, x: 3208, z: 3208 };
    const to = { ...from, z: 3209 };
    expect(solveToolkitRoute({ id: 2, from, to, opts: { npcSize: 1, npcRange: 10 } }).npcStand).toBeUndefined();
    expect(solveToolkitRoute({ id: 3, from, to, opts: { npcSize: 1 } }).npcStand).not.toEqual(from);
}, 30000);

test('arrival during NPC planning discards the stale stand and sends one interaction', async () => {
    const { sdk, route, state, sent, walk } = fixture();
    route.mockImplementationOnce(async () => {
        state.player!.worldZ++;
        return { id: 1, plan: null, npcStand: here };
    });
    expect((await sdk.sendInteractNpc(3)).success).toBeTrue();
    expect(route.mock.calls[1]![0]).toEqual({ ...here, z: here.z + 1 });
    expect(walk).toHaveBeenCalledTimes(1);
    expect(walk).toHaveBeenCalledWith(stand.x, stand.z, 0);
    expect(sent.map(a => a.type)).toEqual(['interactNpc']);
});

test.each(['death', 'replacement', 'floor'] as const)('arrival cannot retarget after %s during planning', async mode => {
    const { sdk, route, state, npc, sent, walk } = fixture();
    route.mockImplementationOnce(async () => {
        state.player!.worldZ++;
        if (mode === 'death') state.player!.lifeId++;
        if (mode === 'replacement') npc.id++;
        if (mode === 'floor') state.player!.level++;
        return { id: 1, plan: null, npcStand: here };
    });
    expect((await sdk.sendInteractNpc(3)).success).toBeFalse();
    expect(route).toHaveBeenCalledTimes(1);
    expect(walk).not.toHaveBeenCalled();
    expect(sent).toHaveLength(0);
});

test.each([[3106, 9827], [3117, 9833]])('ranged combat finds a clear shot at a giant at %i,%i', async (x, z) => {
    const { sdk, state, route, npc, sent } = fixture();
    Object.assign(state.player!, { worldX: 3106, worldZ: 9827 });
    Object.assign(npc, { tileX: x, tileZ: z, size: 2 });
    state.combatStyle = { currentStyle: 0, styles: [{ index: 0, damageType: 'Ranged' }] } as BotWorldState['combatStyle'];
    route.mockImplementation(async (from, to, opts) => solveToolkitRoute({ id: 1, from, to, opts }));
    const step = spyOn(sdk, 'sendWalk').mockImplementation(async (worldX, worldZ) => {
        Object.assign(state.player!, { worldX, worldZ });
        return ack;
    });
    expect((await sdk.sendInteractNpc(3, 2)).success).toBeTrue();
    expect(step).toHaveBeenCalledTimes(1);
    expect(sent.map(a => a.type)).toEqual(['interactNpc']);
    const from = { level: 0, x: state.player!.worldX, z: state.player!.worldZ };
    expect(solveToolkitRoute({ id: 2, from, to: { x, z, level: 0 },
        opts: { npcSize: 2, npcRange: 10 } }).npcStand).toEqual(from);
}, 30000);

test('Tenzing: walk inside the hut without activating the door again', async () => {
    const { sdk, state, route, npc, walk, sent } = fixture();
    Object.assign(state.player!, { worldX: 2822, worldZ: 3555 });
    Object.assign(npc, { name: 'Tenzing', tileX: 2820, tileZ: 3557 });
    route.mockImplementation(async (from, to, opts) => solveToolkitRoute({ id: 1, from, to, opts }));
    const step = spyOn(sdk, 'sendWalk').mockImplementation(async (worldX, worldZ) => {
        Object.assign(state.player!, { worldX, worldZ });
        return ack;
    });
    expect((await sdk.sendTalkToNpc(3)).success).toBeTrue();
    expect(step).toHaveBeenCalledWith(2820, 3556);
    expect(walk).not.toHaveBeenCalled();
    expect(sent.map(a => a.type)).toEqual(['talkToNpc']);
}, 30000);

test('a dialogue during a short approach prevents NPC dispatch', async () => {
    const { sdk, state, route, sent, walk } = fixture();
    route.mockResolvedValue({ id: 1, plan: null, npcStand: { ...here, x: here.x + 1 } });
    spyOn(sdk, 'sendWalk').mockImplementation(async () => {
        state.dialog.isOpen = true;
        return ack;
    });
    expect((await sdk.sendTalkToNpc(3)).success).toBeFalse();
    expect(sent).toHaveLength(0);
    expect(walk).not.toHaveBeenCalled();
});
