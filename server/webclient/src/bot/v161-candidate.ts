import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { fullCombat, type CombatConfig, type CombatMode } from '../../../engine/tools/lockstep/full-combat';
import { movementSize } from '../../../engine/tools/lockstep/v161';
import { styles, width } from '../../../engine/tools/lockstep/v16';
import model from '../../../../control/bench/pvp/v161/model.json';
import { switchPolicy } from './guided-candidate';

export function v161Policy(mode: CombatMode, safety = 50) {
    if (model.schema !== 'v16.1-motion-v1' || model.attack.length !== width * styles.length || model.motion.length !== movementSize)
        throw Error('Invalid v16.1 policy');
    return {
        ...switchPolicy(mode, safety),
        v16: { weights: model.attack },
        motion: { weights: model.motion, temperature: model.temperature }
    };
}

export const v161Browser = candidateCombat(v161Policy);
export function v161Arena(config: CombatConfig) {
    return fullCombat({ ...config, ...v161Policy(config.mode, config.safety) });
}
