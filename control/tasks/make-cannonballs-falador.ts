import { runScript } from '../../sdk/runner';
import { faladorSteelCannonballs } from './falador-steel-cannonballs';
import { withTaskUpdateCheckpoints } from './update-checkpoint';

if (import.meta.main) {
    await runScript(withTaskUpdateCheckpoints((ctx, checkpoint) =>
        faladorSteelCannonballs(ctx, checkpoint, 'cannonballs')));
}
