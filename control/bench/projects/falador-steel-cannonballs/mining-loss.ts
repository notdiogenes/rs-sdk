// Drop the active tool once at a real mining checkpoint on a disposable account.
import { auditEvent } from '../../../../sdk/audit-trace';
import { runScript } from '../../../../sdk/runner';
import { mineResources } from '../../../tasks/mine-resources';

const { SERVER, GATEWAY_URL, BOT_USERNAME } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^ur[a-f0-9]{8}$/.test(BOT_USERNAME ?? '')) throw new Error('Isolated Mining probe only');

const result = await runScript(async ctx => {
    let fired = false;
    await mineResources(ctx, 'mine-copper-bank', 2, async () => {
        const state = ctx.sdk.getState()!;
        if (fired || !state.inventory.some(item => item.id === 436)) return;
        const pick = state.inventory.find(item => item.id === 1267);
        if (!pick) throw new Error('Expected the iron pickaxe before the fault');
        fired = true;
        const drop = await ctx.bot.dropItem(pick, 1);
        const after = ctx.sdk.getState()!;
        if (!drop.success || after.inventory.some(item => item.id === 1267) ||
            !after.inventory.some(item => item.id === 436)) throw new Error('Tool drop was not confirmed');
        auditEvent('milestone', 'probe-dropped-pickaxe', { tick: after.tick, id: pick.id });
    });
    if (!fired) throw new Error('Pickaxe loss was not exercised');
}, { printState: false });
if (!result.success) process.exitCode = 1;
