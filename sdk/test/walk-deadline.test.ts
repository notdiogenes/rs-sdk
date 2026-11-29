import { expect, test } from 'bun:test';
import { BotActions } from '../actions';
import { BotSDK } from '../index';
import type { ActionResult } from '../types';

test('walkTo can let a progressing route complete without a whole-route deadline', async () => {
    const bot = new BotActions(new BotSDK({ botUsername: 'walk-test' }));
    const route = bot as unknown as { _walkToRoute: () => Promise<ActionResult> };
    route._walkToRoute = async () => {
        await Bun.sleep(20);
        return { success: true, message: 'Arrived' };
    };
    expect(await bot.walkTo(3092, 3243, 4, { timeout: 1 })).toMatchObject({ success: false, reason: 'timeout' });
    expect(await bot.walkTo(3092, 3243, 4, { timeout: null })).toMatchObject({ success: true, message: 'Arrived' });
});
