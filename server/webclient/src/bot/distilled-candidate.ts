import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { fullCombat, type CombatConfig, type CombatMode } from '../../../engine/tools/lockstep/full-combat';
import { DISTILL_PARAMETERS } from '../../../engine/tools/lockstep/tide';
import candidate from '../../../../control/bench/pvp/distill/model.json';
import { unifiedPolicy } from './unified-candidate';

export function distilledPolicy(mode: CombatMode, safety = 50) {
    if (candidate.schema !== 'stride-distilled-v1' || candidate.weights.length !== DISTILL_PARAMETERS) throw Error('Wrong distilled checkpoint');
    return unifiedPolicy(mode, safety, candidate.weights);
}

export const distilledBrowser = candidateCombat(distilledPolicy);
export function distilledArena(config: CombatConfig) {
    return fullCombat({ ...config, ...distilledPolicy(config.mode, config.safety) });
}
