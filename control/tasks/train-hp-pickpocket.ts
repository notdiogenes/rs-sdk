import { runScript, type ScriptContext } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import { taskEnv } from '../fleet-task';
import { pocketOptions } from './pickpocket-timing';
import { adventure } from './adventure';
import { withTaskUpdateCheckpoints } from './update-checkpoint';

export function runFleetTask(connection?: ScriptContext) {
    reportTaskActivity('Connecting to the game to train Hitpoints and pickpocket');
    return runScript(withTaskUpdateCheckpoints(async (ctx, checkpoint) => {
        await ctx.sdk.waitForReady();
        const { trainHitpoints, pickpocket } = adventure(ctx, checkpoint);
        await trainHitpoints(60, true);
        await pickpocket('adaptive', false, undefined, undefined, undefined, pocketOptions(taskEnv()));
    }), { connection, printState: false });
}

if (import.meta.main) await runFleetTask();
