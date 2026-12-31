import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { movementSize } from '../../../engine/tools/lockstep/v161';
import { styles, width } from '../../../engine/tools/lockstep/v16';
import checkpoint from '../../../../control/bench/pvp/v164/refinement/routing/model.json';
import { switchPolicy } from './guided-candidate';
import { strideStablePolicy } from './stride-stable-candidate';

export function v164DuelPolicy(safety = 50) {
    const { attack, keep, motion } = checkpoint.hunter;
    // The Referee's keep score is always 1, above every attack logit (0).
    // Preserve the original order directly. The pursuit window is off in duels.
    if (
        checkpoint.schema !== 'v16.4-window-recovery' ||
        attack.length !== styles.length * width || !attack.every(w => w === 0) ||
        keep.length !== width || !keep.every((w, i) => w === (i === 0 ? 1 : 0)) ||
        motion.length !== movementSize || !motion.every(Number.isFinite)
    ) throw Error('Invalid v16.4 duel checkpoint');
    return {
        ...switchPolicy('deathmatch', safety),
        motion: { version: 'v16.4' as const, weights: motion, temperature: 1 }
    };
}

export const v164Browser = candidateCombat(strideStablePolicy, (_, safety) => v164DuelPolicy(safety));
