import { runScript, type ScriptContext } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import { leaveTutorial } from './tutorial';

export function runFleetTask(connection?: ScriptContext) {
    reportTaskActivity('Connecting to the game to leave Tutorial Island');
    return runScript(leaveTutorial, { connection, printState: false, timeout: 90_000 });
}

if (import.meta.main) await runFleetTask();
