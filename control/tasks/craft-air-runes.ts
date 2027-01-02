import { runScript, type ScriptContext } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import { craftAirRunes } from './craft-body-runes';
import { withTaskUpdateCheckpoints } from './update-checkpoint';

export function runFleetTask(connection?: ScriptContext) {
    reportTaskActivity('Connecting to craft Air runes via Falador East Bank');
    return runScript(withTaskUpdateCheckpoints(craftAirRunes), { connection, printState: !connection });
}

if (import.meta.main) await runFleetTask();
