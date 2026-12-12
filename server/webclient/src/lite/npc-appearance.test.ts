import './dom-shim.js';
import { expect, test } from 'bun:test';
import Packet from '#/io/Packet.js';
import { ServerProt } from '#/io/ServerProt.js';
import type { BotWorldState } from '#/bot/types.js';
import type { BotActionQueue } from '#/bot/ActionQueue.js';
import type { NpcAppearanceAttack } from '../../../../sdk/types';
import { LiteClient } from './LiteClient.js';
import { dispatch } from './protocol/incoming.js';
import { npcAppearanceDecision, prepareNpcAppearanceAttack, type NpcAppearanceGuard } from './npc-appearance.js';
import { LiteGatewayRunner, type RunnerSession } from './runner.js';

const action: NpcAppearanceAttack = {
    type: 'attackNpcOnAppearance', npcIndex: 41, npcId: 181, spawn: { x: 2561, z: 3355, level: 0 },
    expectedTick: 103, reason: 'test',
};
const druid = {
    index: 41, id: 181, tileX: 2561, tileZ: 3355, hp: 20, inCombat: false,
    reachable: true, optionsWithIndex: [{ text: 'Attack', opIndex: 2 }],
};

function fixture(useNpcUpdate = false, watchAction = action) {
    let frame = {
        tick: 100, inGame: true, nearbyNpcs: [],
        player: { worldX: 2562, worldZ: 3355, level: 0, lifeId: 1, combat: { inCombat: false } },
    } as unknown as BotWorldState;
    let onGameTick: ((tick?: number) => void) | null = null;
    let onNpcUpdate: ((firstNewNpc: number) => void) | null = null;
    let onPacketDrain: (() => void) | null = null;
    const attacks: number[][] = [];
    const order: string[] = [];
    const session: RunnerSession = {
        asynchronousActions: !useNpcUpdate,
        stopped: new Promise(() => {}),
        stop() {},
        client: {
            getCredentials: () => ({ username: 'test', password: 'test' }),
            getMaxMessageLength: () => 400,
            findNpcIndexByExactName: () => undefined,
            executeBotAction: () => { throw new Error('The watch should run locally'); },
            setOnBankUpdateCallback() {},
            setOnGameTickCallback(callback) { onGameTick = callback; },
            collectBotState: () => {
                order.push('collect full state');
                return { ...frame };
            },
            ...(useNpcUpdate ? {
                setOnNpcUpdateCallback(callback: ((firstNewNpc: number) => void) | null) { onNpcUpdate = callback; },
                setAfterPacketDrainCallback(callback: (() => void) | null) { onPacketDrain = callback; },
                collectNpcAppearanceGuard() {
                    order.push('collect player guard');
                    return { player: frame.player, modalOpen: frame.modalOpen };
                },
                collectNpcAppearanceFrame(_id: number, _previous: BotWorldState | null, guard?: NpcAppearanceGuard | null) {
                    order.push('read decoded NPCs');
                    return { ...frame, ...guard };
                },
                collectAdjacentNpcAppearances: () => frame.nearbyNpcs.map(npc => ({
                    index: npc.index, id: npc.id, x: npc.tileX ?? npc.x, z: npc.tileZ ?? npc.z, level: 0,
                })),
                get npcPacketReceivedAt() { return performance.now() - 1; },
                collisionDirty: true,
                flush() { order.push('flush Attack'); },
            } : {}),
            interactNpc(index: number, option: number) {
                order.push('queue Attack');
                attacks.push([index, option]);
                return { success: true };
            },
        },
    };
    const runner = new LiteGatewayRunner(session, 'ws://localhost');
    const messages: { type: string; state?: BotWorldState; result?: {
        success: boolean; reason?: string; data?: {
            checks: number; tick: number; trigger: string; visibilityToDispatchMs?: number; socketToDispatchMs?: number;
        };
    } }[] = [];
    const internal = runner as unknown as {
        wsConnected: boolean;
        ws: Pick<WebSocket, 'readyState' | 'send' | 'close'>;
        actionQueue: BotActionQueue;
        npcAppearance?: { checks: number; timing: { startsAt: number; expiresAt: number } | { throughTick: number } };
        lastGameTickAt: number;
        tick(): void;
    };
    internal.wsConnected = true;
    // Exercise the real publication and serialization path, including its
    // open-socket guard. The fixture has no network connection.
    internal.ws = {
        readyState: WebSocket.OPEN,
        send(data) { messages.push(JSON.parse(String(data))); },
        close() {},
    };
    const publish = (changes: Partial<BotWorldState>) => {
        frame = { ...frame, ...changes };
        onGameTick?.(frame.tick);
    };
    publish({});
    internal.actionQueue.enqueue({ action: watchAction, actionId: 'watch' });
    internal.tick();
    const timing = internal.npcAppearance!.timing;
    const wallTiming = 'startsAt' in timing ? timing : undefined;
    const window = wallTiming ? wallTiming.expiresAt - wallTiming.startsAt : undefined;
    if (wallTiming) wallTiming.startsAt = 0;
    const publishNpcs = (nearbyNpcs: BotWorldState['nearbyNpcs']) => {
        frame = { ...frame, nearbyNpcs };
        onNpcUpdate?.(0);
    };
    order.length = 0;

    return { attacks, internal, messages, publish, publishNpcs, window, wallTiming, frame, order,
        drain: () => onPacketDrain?.(), stop: () => runner.stop() };
}

test('the client checks each cycle but sends only once when the armed druid is visible', () => {
    const { attacks, internal, messages, publish, window } = fixture();
    expect(window).toBeCloseTo(1020, 5);
    for (let i = 0; i < 50; i++) internal.tick();
    expect(internal.npcAppearance?.checks).toBe(50);
    expect(attacks).toEqual([]);
    publish({ tick: 103, nearbyNpcs: [druid] as BotWorldState['nearbyNpcs'] });
    internal.tick();
    internal.tick();
    expect(attacks).toEqual([[41, 2]]);
    expect(messages.find(message => message.type === 'actionResult')?.result).toMatchObject({
        success: true, data: { checks: 51, tick: 103, trigger: 'game-frame' },
    });
});

test('the client yields the watch when another druid appears, the player moves, or the window expires', () => {
    const other = fixture();
    other.publish({ nearbyNpcs: [{ ...druid, index: 42 }] as BotWorldState['nearbyNpcs'] });
    other.internal.tick();
    expect(other.attacks).toEqual([]);
    expect(other.messages.find(message => message.type === 'actionResult')?.result?.reason).toBe('interrupted');

    const moved = fixture();
    moved.publish({ player: { ...moved.frame.player!, worldX: 2563 } });
    moved.internal.tick();
    expect(moved.attacks).toEqual([]);
    expect(moved.messages.find(message => message.type === 'actionResult')?.result?.reason).toBe('interrupted');

    const expired = fixture();
    expired.wallTiming!.expiresAt = 0;
    expired.internal.tick();
    expect(expired.attacks).toEqual([]);
    expect(expired.messages.find(message => message.type === 'actionResult')?.result?.reason).toBe('window_elapsed');
});

test('a tick window ignores a distant druid and dispatches on the last included NPC update', () => {
    const run = fixture(true, { ...action, window: { startTick: 100, throughTick: 105 } });
    try {
        run.publish({ tick: 103 });
        run.publishNpcs([{ ...druid, index: 42, tileX: 2564 }] as BotWorldState['nearbyNpcs']);
        expect(run.internal.npcAppearance).toBeDefined();
        expect(run.attacks).toEqual([]);
        run.publish({ tick: 105 });
        run.publishNpcs([druid] as BotWorldState['nearbyNpcs']);
        expect(run.attacks).toEqual([[41, 2]]);
        expect(run.messages.find(message => message.type === 'actionResult')?.result).toMatchObject({
            success: true, data: { tick: 105, trigger: 'npc-update' },
        });
    } finally {
        run.stop();
    }
});

test('a tick window releases the action after its last tick or a stalled feed', () => {
    const watchAction = { ...action, window: { startTick: 100, throughTick: 105 } };
    const expired = fixture(true, watchAction);
    const stalled = fixture(true, watchAction);
    try {
        expired.publish({ tick: 106 });
        expired.publishNpcs([druid] as BotWorldState['nearbyNpcs']);
        expect(expired.attacks).toEqual([]);
        expect(expired.messages.find(message => message.type === 'actionResult')?.result?.reason).toBe('window_elapsed');
        stalled.internal.lastGameTickAt = -Infinity;
        stalled.internal.tick();
        expect(stalled.messages.find(message => message.type === 'actionResult')?.result?.reason).toBe('scene_unavailable');
    } finally {
        expired.stop();
        stalled.stop();
    }
});


test('the Bun NPC update sends and flushes Attack before collecting a full state or waiting for the timer', () => {
    const run = fixture(true);
    try {
        run.publish({ tick: 103 });
        expect(run.attacks).toEqual([]);
        run.order.length = 0;
        run.publishNpcs([druid] as BotWorldState['nearbyNpcs']);
        expect(run.attacks).toEqual([[41, 2]]);
        expect(run.order).toEqual(['read decoded NPCs', 'queue Attack', 'flush Attack', 'collect full state']);
        const result = run.messages.find(message => message.type === 'actionResult')?.result;
        expect(result).toMatchObject({ success: true, data: { tick: 103, trigger: 'npc-update' } });
        expect(result?.data?.visibilityToDispatchMs).toBeGreaterThanOrEqual(0);
        run.internal.tick();
        expect(run.attacks).toEqual([[41, 2]]);
    } finally {
        run.stop();
    }
});

test('a script-armed tick watch refreshes the player, flushes Attack, then publishes one snapshot with timing', () => {
    const run = fixture(true, { ...action, window: { startTick: 100, throughTick: 105 } });
    try {
        run.messages.length = 0;
        run.publish({ tick: 103 });
        expect(run.order).toEqual(['collect player guard']);
        run.publishNpcs([druid] as BotWorldState['nearbyNpcs']);
        run.drain();
        expect(run.order).toEqual(['collect player guard', 'read decoded NPCs', 'queue Attack', 'flush Attack', 'collect full state']);
        const states = run.messages.filter(message => message.type === 'state');
        expect(states).toHaveLength(1);
        expect(states[0].state?.adjacentNpcAppearances).toEqual([
            { index: 41, id: 181, x: 2561, z: 3355, level: 0, tick: 103, armedAtAppearance: true,
                collisionDirty: true, stateDeferred: true },
        ]);
        const result = run.messages.find(message => message.type === 'actionResult')?.result;
        expect(result?.data?.socketToDispatchMs).toBeGreaterThan(result!.data!.visibilityToDispatchMs!);
        run.publish({ tick: 104 });
        expect(run.messages.at(-1)?.state?.adjacentNpcAppearances).toBeUndefined();
        run.publishNpcs([{ ...druid, index: 42 }] as BotWorldState['nearbyNpcs']);
        run.publish({ tick: 105 });
        expect(run.messages.at(-1)?.state?.adjacentNpcAppearances).toMatchObject([
            { index: 42, armedAtAppearance: false, stateDeferred: false },
        ]);
    } finally {
        run.stop();
    }
});

test('a split update publishes at the packet drain and new combat facing still cancels the watch', () => {
    const run = fixture(true, { ...action, window: { startTick: 100, throughTick: 105 } });
    try {
        run.publish({ tick: 102 });
        run.drain();
        expect(run.order).toEqual(['collect player guard', 'collect full state']);
        expect(run.internal.npcAppearance).toBeDefined();
        run.order.length = 0;
        run.publish({ tick: 103, player: { ...run.frame.player!, combat: { ...run.frame.player!.combat, inCombat: true } } });
        run.publishNpcs([druid] as BotWorldState['nearbyNpcs']);
        expect(run.attacks).toEqual([]);
        expect(run.order).toEqual(['collect player guard', 'read decoded NPCs', 'collect full state']);
        expect(run.messages.find(message => message.type === 'actionResult')?.result?.reason).toBe('interrupted');
    } finally {
        run.stop();
    }
});

test('the raw scene uses the decoded route tile and the current collision check', () => {
    const { frame } = fixture();
    const local = { routeX: [12], routeZ: [5], combatCycle: -1 };
    const npc = { type: { id: 181, size: 1, op: [null, 'Attack'] }, routeX: [11], routeZ: [5],
        combatCycle: -1, faceEntity: -1 };
    let canReach = false;
    const lite = {
        localPlayer: local, loopCycle: 1, minusedlevel: 0, mapBuildBaseX: 2550, mapBuildBaseZ: 3350,
        npcCount: 1, npcIds: [41], npc: { 41: npc },
        statBaseLevel: [0, 0, 0, 99], statEffectiveLevel: [0, 0, 0, 99],
        isInGame: () => true, isViewportInterfaceOpen: () => false, chatModalId: -1,
        activate() {}, ensureCollision() {}, collision: [{ testLoc: () => canReach }],
    } as unknown as LiteClient;
    const raw = () => LiteClient.prototype.collectNpcAppearanceFrame.call(lite, action.npcId, frame);
    const armed = prepareNpcAppearanceAttack(action, frame)!;
    expect(npcAppearanceDecision(action, armed, raw())).toEqual({ type: 'wait' });
    canReach = true;
    expect(npcAppearanceDecision(action, armed, raw())).toEqual({ type: 'attack', option: 2 });
    local.routeX[0] = 13;
    expect(npcAppearanceDecision(action, armed, raw())).toEqual({ type: 'cancel' });
});


test('the NPC packet callback observes a slot only after its removal has been decoded', () => {
    const scene = {
        npcCount: 1, npcIds: [41], npc: { 41: { cycle: 1, type: {} } }, cycle: { value: 2 },
        entityRemovalIds: [], entityUpdateIds: [], activate() {},
        notifyNpcUpdate() { expect(this.npc[41]).toBeNull(); },
    };
    const packet = new Packet(Uint8Array.of(0));
    dispatch(scene as unknown as LiteClient, ServerProt.NPC_INFO, packet, 1);
    expect(scene.npcCount).toBe(0);
});
