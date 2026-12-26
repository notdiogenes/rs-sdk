import { expect, test } from 'bun:test';
import { BotActions } from '../actions';
import { ActionHelpers } from '../actions-helpers';
import { executionContext } from '../execution-context';
import { BotSDK } from '../index';
import type { ActionResult, BotWorldState } from '../types';

test('walkTo can let a progressing route complete without a whole-route deadline', async () => {
    const bot = new BotActions(new BotSDK({ botUsername: 'walk-test' }));
    const route = bot as unknown as { _walkToRoute: () => Promise<ActionResult> };
    route._walkToRoute = async () => {
        await Bun.sleep(20);
        return { success: true, message: 'Arrived' };
    };
    expect(await bot.walkTo(3092, 3243, 4, { timeout: 1 })).toMatchObject({ success: false, reason: 'timeout' });
    expect(await bot.walkTo(3092, 3243, 4)).toMatchObject({ success: true, message: 'Arrived' });
});

test('travelTo uses progress by default and honors an explicit caller deadline', async () => {
    const bot = new BotActions(new BotSDK({ botUsername: 'travel-test' }));
    const route = bot as unknown as { runTravel: () => Promise<ActionResult> };
    route.runTravel = async () => {
        await Bun.sleep(20);
        return { success: true, message: 'Arrived' };
    };
    const destination = { x: 3092, z: 3243, level: 0 };
    await expect(bot.travelTo(destination, { timeout: 1 })).resolves.toMatchObject({ success: false, reason: 'timeout' });
    await expect(bot.travelTo(destination)).resolves.toMatchObject({ success: true });
});

test('walks a waypoint at one tile every two ticks while game state advances', async () => {
    const sdk = new BotSDK({ botUsername: 'walking-pace-test' });
    const state = { inGame: true, tick: 1, player: { worldX: 3200, worldZ: 3200, level: 0, lifeId: 1 } };
    let observe: ((state: BotWorldState) => void) | undefined;
    Object.assign(sdk, {
        getState: () => state,
        onStateUpdate(listener: typeof observe) {
            observe = listener;
            return () => { observe = undefined; };
        },
    });

    const pending = new ActionHelpers(sdk).waitForMovementComplete(3206, 3200, 0);
    for (let elapsedTicks = 1; elapsedTicks <= 12; elapsedTicks++) {
        state.tick = elapsedTicks + 1;
        state.player.worldX = 3200 + Math.floor(elapsedTicks / 2);
        observe?.(state as BotWorldState);
    }
    await expect(pending).resolves.toMatchObject({ arrived: true, x: 3206, z: 3200 });
});

function dockWalk(startX: number, z: number, targetX: number) {
    const sdk = new BotSDK({ botUsername: 'ferry-walk-test' });
    let state = {
        inGame: true, tick: 10006, player: { worldX: startX, worldZ: z, level: 0, lifeId: 1 },
        nearbyLocs: [],
    } as unknown as BotWorldState;
    const listeners = new Set<(value: BotWorldState) => void>();
    const dispatchTicks: number[] = [];
    const reports: string[] = [];
    Object.assign(sdk, {
        getState: () => state,
        getStateAge: () => 0,
        getNearbyLocs: () => [],
        sendFindPath: async () => ({
            success: true, reachedDestination: true, waypoints: [{ x: targetX, z, level: 0 }],
        }),
        async sendWalk() {
            dispatchTicks.push(state.tick);
            return { success: true };
        },
        onStateUpdate(listener: (value: BotWorldState) => void) {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
        },
    });
    const bot = new BotActions(sdk);
    bot.dismissBlockingUI = async () => {};
    async function advance(x: number, ticks = 1) {
        state = { ...state, tick: state.tick + ticks, player: { ...state.player!, worldX: x } };
        for (const listener of listeners) listener(state);
        // Let the observed step settle before publishing its next tick.
        for (let i = 0; i < 20; i++) await Promise.resolve();
    }
    return { sdk, bot, listeners, dispatchTicks, reports, advance, options: { report: (message: string) => reports.push(message) } };
}

test.each([
    [3044, 3236, 3041],
    [2837, 3335, 2840],
])('lets the ferry approach from (%i, %i) finish after a reversal and delayed movement', async (x, z, target) => {
    const dock = dockWalk(x, z, target);
    const pending = dock.bot.walkTo(target, z, 2, dock.options);
    await Bun.sleep(0);
    expect(dock.dispatchTicks).toEqual([10006]);
    await dock.advance(x - Math.sign(target - x));
    await dock.advance(x);
    expect(dock.reports).toEqual([]);
    await dock.advance(x, 2);
    expect(dock.reports).toEqual([expect.stringContaining('Watching for movement')]);
    await dock.advance(x + Math.sign(target - x));
    await expect(pending).resolves.toMatchObject({ success: true });
    expect(dock.dispatchTicks).toEqual([10006]);
    expect(dock.listeners.size).toBe(0);
});

test('a stationary route gives the caller a bounded failure so it can choose another destination', async () => {
    const dock = dockWalk(3044, 3236, 3041);
    const pending = dock.bot.walkTo(3041, 3236, 2, dock.options);
    await Bun.sleep(0);
    for (let i = 0; i < 100; i++) await dock.advance(3044);
    await expect(pending).resolves.toMatchObject({ success: false, reason: 'walk_stalled' });
    expect(dock.dispatchTicks.slice(1).map((tick, index) => tick - dock.dispatchTicks[index]!)).toEqual([7, 11, 19, 35]);
    expect(dock.listeners.size).toBe(0);
});

test('the caller can still cancel a blocked waypoint during recovery', async () => {
    const dock = dockWalk(3044, 3236, 3041);
    const controller = new AbortController();
    const pending = executionContext.run({ signal: controller.signal }, () =>
        dock.bot.walkTo(3041, 3236, 2, dock.options));
    const outcome = pending.catch((error: unknown) => error);
    try {
        await Bun.sleep(0);
        for (let i = 0; i < 25; i++) await dock.advance(3044);
        expect(dock.dispatchTicks.length).toBe(3);
        expect(dock.listeners.size).toBe(1);
    } finally {
        controller.abort(new Error('Stop the plan'));
    }
    expect(await outcome).toEqual(new Error('Stop the plan'));
    expect(dock.listeners.size).toBe(0);
});

test('honors an explicit caller deadline while observing a stalled waypoint', async () => {
    const dock = dockWalk(3044, 3236, 3041);
    const pending = dock.bot.walkTo(3041, 3236, 2, { ...dock.options, timeout: 75 });
    await Bun.sleep(0);
    await dock.advance(3044, 3);
    expect(dock.reports).toHaveLength(1);
    await expect(pending).resolves.toMatchObject({ success: false, reason: 'timeout' });
    expect(dock.dispatchTicks).toEqual([10006]);
    expect(dock.listeners.size).toBe(0);
});
