import { expect, test } from 'bun:test';
import { BotActions } from '../actions';
import { ActionHelpers } from '../actions-helpers';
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
