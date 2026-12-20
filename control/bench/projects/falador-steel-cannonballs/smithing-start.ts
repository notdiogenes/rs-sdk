// Exercise the same inline provider as the production controller for one level.
import { runScript } from '../../../../sdk/runner';
import { advanceBankedRequirement } from '../../../tasks/resolve-activity';

const { SERVER, GATEWAY_URL, BOT_USERNAME } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^ur[a-f0-9]{8}$/.test(BOT_USERNAME ?? '')) throw new Error('Isolated Smithing probe only');

const result = await runScript(async ctx => {
    const opened = await ctx.bot.openBank();
    if (!opened.success) throw new Error(opened.message);
    const requirement = { type: 'level', skill: 'Smithing', level: 2 } as const;
    if (!await advanceBankedRequirement(ctx, [requirement], { x: 3253, z: 3420 })) {
        throw new Error('Expected Smithing training');
    }
}, { printState: false });
if (!result.success) process.exitCode = 1;
