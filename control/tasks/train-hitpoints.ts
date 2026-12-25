import { runScript, type ScriptContext } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import { adventure } from './adventure';
import { withTaskUpdateCheckpoints } from './update-checkpoint';

export function runFleetTask(connection?: ScriptContext) {
    reportTaskActivity('Connecting to the game to train Hitpoints');
    return runScript(withTaskUpdateCheckpoints(async (ctx, checkpoint) => {
        await ctx.sdk.waitForReady();
        await adventure(ctx, checkpoint).trainHitpoints(Infinity);
    }), { connection, printState: false });
}

if (import.meta.main) await runFleetTask();
