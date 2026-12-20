import { runScript } from '../../../../sdk/runner';
import { advanceItemRequirements } from '../../../tasks/item-providers';

const { SERVER, GATEWAY_URL, BOT_USERNAME } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^sp[a-f0-9]{9}$/.test(BOT_USERNAME ?? '')) throw new Error('Isolated storage probe only');

const result = await runScript(async ctx => {
    await ctx.sdk.waitForReady();
    const goals = [
        { itemId: 453, quantity: 3, location: 'bank' },
        { itemId: 4, quantity: 1, location: 'inventory' },
    ] as const;
    if (await advanceItemRequirements(ctx, goals) !== 'inspect-bank') throw new Error('Expected an unknown bank');
    const opened = await ctx.bot.openBank();
    if (!opened.success) throw new Error(opened.message);
    for (const expected of ['recheck', 'recheck', 'satisfied', 'satisfied']) {
        const actual = await advanceItemRequirements(ctx, goals);
        if (actual !== expected) throw new Error(`Expected ${expected}, got ${actual}`);
    }
    await ctx.bot.closeBank();
}, { printState: false });
if (!result.success) process.exitCode = 1;
