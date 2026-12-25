import { runScript, type ScriptContext } from '../../sdk/runner';
import { faladorSteelCannonballs } from './falador-steel-cannonballs';
import { withTaskUpdateCheckpoints } from './update-checkpoint';

export function runFleetTask(connection?: ScriptContext) {
    return runScript(withTaskUpdateCheckpoints((ctx, checkpoint) =>
        faladorSteelCannonballs(ctx, checkpoint, 'cannonballs')), { connection, printState: !connection });
}

if (import.meta.main) await runFleetTask();
