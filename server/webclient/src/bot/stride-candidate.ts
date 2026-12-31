import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { type CombatMode } from '../../../engine/tools/lockstep/full-combat';
import { STRIDE_PARAMETERS } from '../../../engine/tools/lockstep/tide';
import candidate from '../../../../control/bench/pvp/stride-b/model.json';
import { unifiedPolicy } from './unified-candidate';

export function stridePolicy(mode: CombatMode, safety = 50, checkpoint = candidate) {
    if (checkpoint.schema !== 'stride-v1' || checkpoint.weights.length !== STRIDE_PARAMETERS) throw Error('Wrong Stride checkpoint');
    return unifiedPolicy(mode, safety, checkpoint.weights);
}

export const strideBrowser = candidateCombat((mode, safety) => stridePolicy(mode, safety));
