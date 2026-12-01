import { expect, test } from 'bun:test';
import type { BotWorldState } from '#/bot/types.js';
import type { BotActionQueue } from '#/bot/ActionQueue.js';
import type { NpcAppearanceAttack } from '../../../../sdk/types';
import { LiteGatewayRunner, type RunnerSession } from './runner.js';

const action: NpcAppearanceAttack = {
    type: 'attackNpcOnAppearance', npcIndex: 41, npcId: 181, spawn: { x: 2561, z: 3355, level: 0 },
    expectedTick: 103, reason: 'test',
};
const druid = {
    index: 41, id: 181, tileX: 2561, tileZ: 3355, hp: 20, inCombat: false,
    reachable: true, optionsWithIndex: [{ text: 'Attack', opIndex: 2 }],
};

function fixture() {
    let frame = {
        tick: 100, inGame: true, nearbyNpcs: [],
        player: { worldX: 2562, worldZ: 3355, level: 0, lifeId: 1, combat: { inCombat: false } },
    } as unknown as BotWorldState;
    let onGameTick: ((tick?: number) => void) | null = null;
    const attacks: number[][] = [];
    const session: RunnerSession = {
        asynchronousActions: true,
        stopped: new Promise(() => {}),
        stop() {},
        client: {
            getCredentials: () => ({ username: 'test', password: 'test' }),
            getMaxMessageLength: () => 400,
            findNpcIndexByExactName: () => undefined,
            executeBotAction: () => { throw new Error('The watch should run locally'); },
            setOnBankUpdateCallback() {},
            setOnGameTickCallback(callback) { onGameTick = callback; },
            collectBotState: () => frame,
            interactNpc(index: number, option: number) {
                attacks.push([index, option]);
                return { success: true };
            },
        },
    };
    const runner = new LiteGatewayRunner(session, 'ws://localhost');
    const messages: { type: string; result?: { success: boolean; reason?: string; data?: { checks: number; tick: number } } }[] = [];
    const internal = runner as unknown as {
        wsConnected: boolean;
        send(message: (typeof messages)[number]): void;
        actionQueue: BotActionQueue;
        npcAppearance?: { checks: number; startsAt: number; expiresAt: number };
        tick(): void;
    };
    internal.wsConnected = true;
    internal.send = message => messages.push(message);
    const publish = (changes: Partial<BotWorldState>) => {
        frame = { ...frame, ...changes };
        onGameTick?.(frame.tick);
    };
    publish({});
    internal.actionQueue.enqueue({ action, actionId: 'watch' });
    internal.tick();
    const watch = internal.npcAppearance!;
    const window = watch.expiresAt - watch.startsAt;
    watch.startsAt = 0;

    return { attacks, internal, messages, publish, window, frame };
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
        success: true, data: { checks: 51, tick: 103 },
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
    expired.internal.npcAppearance!.expiresAt = 0;
    expired.internal.tick();
    expect(expired.attacks).toEqual([]);
    expect(expired.messages.find(message => message.type === 'actionResult')?.result?.reason).toBe('window_elapsed');
});
