import { runScript } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import { adventure } from './adventure';
import { withTaskUpdateCheckpoints } from './update-checkpoint';

reportTaskActivity('Connecting to the game to train Hitpoints');
const result = await runScript(withTaskUpdateCheckpoints(async (ctx, checkpoint) => {
    await ctx.sdk.waitForReady();
    await adventure(ctx, checkpoint).trainHitpoints(Infinity);
}), { printState: false });

if (!result.success) process.exitCode = 1;
