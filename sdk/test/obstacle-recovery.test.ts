import { expect, test } from 'bun:test';
import { BotSDK } from '../index';
import type { BotAction, BotWorldState, NearbyLoc } from '../types';
import type { Portal } from '../navgrid/levels';
import { executeToolkitRoute } from '../navgrid/travel-executor';
import { BotActions } from '../actions';
import { withVerifiedQuestCrossing } from "../obstacle";

const start = { level: 0, x: 3100, z: 3200 };
const dest = { ...start, x: 3102 };
const edge: Portal = { ...start, x: 3101, locId: 8001, dest, op: 1 };
const ack = { success: true, message: 'Sent' };

function fixture(text = 'Cross') {
    const sdk = new BotSDK({ botUsername: 'crossing-test' });
    const loc = { x: edge.x, z: edge.z, level: 0, id: edge.locId!, name: 'Test crossing', distance: 1,
        optionsWithIndex: [{ text, opIndex: 1 }], options: [text] } as NearbyLoc;
    const state = {
        inGame: true, tick: 100, gameMessages: [], inventory: [], equipment: [], skills: [], nearbyNpcs: [], nearbyLocs: [loc],
        dialog: { isOpen: false, options: [] }, interface: { isOpen: false },
        player: { worldX: start.x, worldZ: start.z, level: start.level, lifeId: 1, isDead: false, animId: -1 },
    } as unknown as BotWorldState;
    const calls: number[] = [];
    const move = (x: number) => { state.player!.worldX = x; };
    const hooks = {
        tick: () => { state.nearbyLocs = state.tick % 2 ? [] : [loc]; },
        clicked: (_id: number): { success: boolean; message: string; reason?: string } => ack,
    };
    Object.assign(sdk, {
        async sendWalk(x: number) { move(x); return ack; },
        state, isConnected: () => true, async scanNearbyLocs() { return state.nearbyLocs; },
        async sendPacket(action: Extract<BotAction, { type: 'interactLoc' | 'useItemOnLoc' }>) {
            calls.push(action.locId);
            return hooks.clicked(action.locId);
        },
        async waitForCondition(ready: (s: BotWorldState) => boolean) {
            if (!ready(state)) {
                if (state.tick++ > 124) throw new Error('waitForCondition timed out');
                hooks.tick();
            }
            if (!ready(state)) throw new Error('waitForCondition timed out');
            return state;
        },
    });
    const run = (p: Portal = edge, verify?: () => Promise<'current' | 'changed'>) =>
        executeToolkitRoute(sdk, state.player!, [{ waypoints: [start], portal: p }], p.dest, 0,
            async t => { move(t.x); return ack; }, undefined, verify);
    return { sdk, loc, state, hooks, move, run, calls };
}

for (const kind of ['route', 'raw', 'interactLoc'] as const) {
    test('uncatalogued crossing survives repeated competition via ' + kind, async () => {
        const f = fixture();
        f.hooks.clicked = () => {
            if (f.calls.length === 5) f.move(dest.x);
            return ack;
        };
        const result = await (kind === 'route' ? f.run() : kind === 'raw'
            ? f.sdk.sendInteractLoc(edge.x, edge.z, edge.locId!)
            : new BotActions(f.sdk).interactLoc(f.loc, 1));
        expect(result.success).toBeTrue();
        expect(f.calls).toHaveLength(5);
        expect(f.state.player!.worldX).toBe(dest.x);
    });
}

test('retry only the interrupted step of a chain', async () => {
    const f = fixture('Chop-down');
    const next = { ...f.loc, id: 8002, x: 3103 };
    f.hooks.tick = () => { f.state.nearbyLocs = f.state.tick % 2 ? [] : [next]; };
    f.hooks.clicked = id => {
        if (id === f.loc.id) { f.move(dest.x); f.state.nearbyLocs = [next]; }
        if (f.calls.length === 3) f.move(3104);
        return ack;
    };
    const result = await f.run({ ...edge, dest: { ...dest, x: 3104 }, action: { kind: 'chain', steps: [
        { from: start, x: edge.x, z: edge.z, locId: f.loc.id },
        { from: dest, x: next.x, z: next.z, locId: next.id },
    ] } });
    expect(result.success).toBeTrue();
    expect(f.calls).toEqual([8001, 8002, 8002]);
});

test('revalidate hot transport data before a retry', async () => {
    const f = fixture();
    const result = await f.run({ ...edge, id: 'new-crossing', transportVersion: 'first' },
        async () => f.calls.length ? 'changed' : 'current');
    expect(result.reason).toBe('replan_transport');
    expect(f.calls).toHaveLength(1);
});

test('a transient refusal and a missed disappearance both recover from the same tile', async () => {
    const f = fixture();
    f.hooks.tick = () => {};
    f.hooks.clicked = () => {
        if (f.calls.length === 1) return { success: false, reason: 'busy', message: 'In use' };
        if (f.calls.length === 3) f.move(dest.x);
        return ack;
    };
    expect((await f.run()).success).toBeTrue();
    expect(f.state.tick).toBeGreaterThanOrEqual(107);
    expect(f.calls).toHaveLength(3);
});

test('a different player clears a walk-through obstacle before the retry', async () => {
    const f = fixture('Slash');
    expect((await f.run({ ...edge, action: { kind: 'walkafter', doneMsgs: ['Cut through'] } })).success).toBeTrue();
    expect(f.calls).toHaveLength(1);
    expect(f.state.player!.worldX).toBe(dest.x);
});

test('permanent dispatch errors, gathering and paid interactions do not replay', async () => {
    const f = fixture('Mine');
    f.hooks.clicked = () => ({ success: false, reason: 'timeout', message: 'Lost dispatch' });
    expect((await f.run()).reason).toBe('timeout');
    f.hooks.clicked = () => ack;
    expect(await f.sdk.sendInteractLoc(edge.x, edge.z, edge.locId!)).toEqual(ack);
    f.state.inventory = [{ id: 995, name: 'Coins', slot: 0, count: 80, optionsWithIndex: [] }];
    expect((await f.run({ ...edge, req: { coins: 20 } })).success).toBeFalse();
    expect(f.calls).toHaveLength(3);
});

test('a cut receipt precedes the actual removal of the web', async () => {
    const f = fixture('Slash');
    let openedAt = 0;
    f.hooks.tick = () => {
        if (f.state.tick === 101) f.state.gameMessages = [
            { type: 0, tick: f.state.tick, text: 'Cut through', sender: '', fromSelf: false },
        ];
        if (f.state.tick === 103) {
            f.state.nearbyLocs = [];
            openedAt = f.state.tick;
        }
    };
    const result = await f.run({ ...edge, action: { kind: 'walkafter', doneMsgs: ['Cut through'] } });
    expect(result.success).toBeTrue();
    expect(f.calls).toHaveLength(1);
    expect(openedAt).toBe(103);
});

test('an explicitly priced jump cannot fall through to the generic traversal handler', async () => {
    const f = fixture('Jump-over');
    Object.assign(f.state.player!, { worldX: 2530, worldZ: 3025 });
    Object.assign(f.loc, { x: 2530, z: 3026, id: 2830 });
    expect(await f.sdk.sendInteractLoc(2530, 3026, 2830)).toEqual(ack);
    expect(f.calls).toEqual([2830]);
});

test.each([false, true])('contested item crossing, consumed=%s', async consumed => {
    const f = fixture();
    f.state.inventory = [{ id: 1590, slot: 0, name: 'Key', count: 1, optionsWithIndex: [] }];
    f.hooks.clicked = () => {
        if (consumed) f.state.inventory = [];
        if (f.calls.length === 2) f.move(dest.x);
        return ack;
    };
    const result = await f.run({ ...edge, action: { kind: 'useitem', obj: 1590 } });
    expect(f.calls).toHaveLength(consumed ? 1 : 2);
    expect(result.success).toBe(!consumed);
});

test('an in-progress arena exit needs exact, life-scoped checkpoint proof', async () => {
    const f = fixture('Open');
    Object.assign(f.state.player!, { worldX: 2916, worldZ: 3628 });
    Object.assign(f.loc, { x: 2916, z: 3629, id: 3785, name: 'Arena exit' });
    f.state.questJournal = { 191: 'in-progress' };
    f.hooks.clicked = () => { f.state.player!.worldZ = 3629; return ack; };
    const click = () => f.sdk.sendInteractLoc(2916, 3629, 3785);
    expect((await click()).reason).toBe('portal_unavailable');
    expect((await withVerifiedQuestCrossing(f.sdk, 'troll-arena-exit-south', 'troll', click)).reason).toBe('portal_unavailable');
    expect((await withVerifiedQuestCrossing(f.sdk, 'troll-arena-exit-north', 'troll', () => {
        f.state.player!.lifeId++;
        return click();
    })).reason).toBe('portal_unavailable');
    expect(f.calls).toHaveLength(0);
    expect((await withVerifiedQuestCrossing(f.sdk, 'troll-arena-exit-north', 'troll', click)).success).toBeTrue();
    expect(f.calls).toEqual([3785]);
    expect(f.state.questJournal[191]).toBe('in-progress');
    f.state.player!.worldZ = 3628;
    expect((await click()).reason).toBe('portal_unavailable');
});
