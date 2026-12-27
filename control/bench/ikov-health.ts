import { auditEvent } from '../../sdk/audit-trace';
import { runScript } from '../../sdk/runner';
import { finishWarriorKit, foodItem, throwingKnivesHeld } from '../tasks/quests/temple-of-ikov-supplies';

const result = await runScript(async ctx => {
    await ctx.sdk.waitForReady();
    const player = ctx.sdk.getState()?.player;
    if (player?.hp !== 85 || player.maxHp !== 99 || throwingKnivesHeld(ctx) !== 96 ||
        ctx.sdk.getInventory().filter(foodItem).length !== 20) throw new Error('Expected the low-HP Warrior kit.');
    const kit = await finishWarriorKit(ctx, true, 'knives');
    auditEvent('check', 'ikov-health-recovery', kit);
    if (!kit.ready || kit.hp < 90 || kit.knives !== 96 || kit.meals < 15 || kit.meals >= 20 || kit.missing.length)
        throw new Error('Warrior kit recovery was not confirmed.');
}, { printState: false });
process.exitCode = result.success ? 0 : 1;
