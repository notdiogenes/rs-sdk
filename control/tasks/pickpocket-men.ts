import type { ScriptContext } from '../../sdk/runner';
import { taskEnv } from '../fleet-task';
import { runPickpocket } from './pickpocket';

export function runFleetTask(connection?: ScriptContext) {
    return runPickpocket({ ...taskEnv(), RS_ACTIVITY: 'pickpocket-men' }, connection);
}

if (import.meta.main) await runFleetTask();
