import { runScript, type ScriptContext } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import { adventure } from './adventure';
import { leaveTutorial } from './tutorial';

export function runFleetTask(connection?: ScriptContext) {
    reportTaskActivity('Connecting to the game to pickpocket men in Lumbridge');
    return runScript(async ctx => {
        await leaveTutorial(ctx);
        await adventure(ctx).pickpocket('men');
    }, { connection, printState: false });
}

if (import.meta.main) await runFleetTask();
