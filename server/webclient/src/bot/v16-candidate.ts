import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { fullCombat, type CombatConfig, type CombatMode } from '../../../engine/tools/lockstep/full-combat';
import { styles, width } from '../../../engine/tools/lockstep/v16';
import model from '../../../../control/bench/pvp/v16/model.json';
import { switchPolicy } from './guided-candidate';

export function v16Policy(mode: CombatMode, safety = 50) {
    if (model.schema !== 'v16-attack-v1' || model.actions.join() !== styles.join() || model.weights.length !== width * styles.length)
        throw Error('Invalid v16 policy');
    return { ...switchPolicy(mode, safety), v16: { weights: model.weights } };
}

export const v16Browser = candidateCombat(v16Policy);
export function v16Arena(config: CombatConfig) {
    return fullCombat({ ...config, ...v16Policy(config.mode, config.safety) });
}
