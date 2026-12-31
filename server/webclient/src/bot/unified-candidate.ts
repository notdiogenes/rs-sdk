import { iceBackbone } from './ice-backbone';
import candidate from '../../../../control/bench/pvp/unified/model.json';
import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { fullCombat, type CombatConfig, type CombatMode } from '../../../engine/tools/lockstep/full-combat';
import { DISTILL_PARAMETERS, STRIDE_PARAMETERS, UNIFIED_PARAMETERS } from '../../../engine/tools/lockstep/tide';

export function unifiedPolicy(mode: CombatMode, safety = 50, weights: number[] = candidate.weights) {
    if (candidate.schema !== 'unified-v1' || ![UNIFIED_PARAMETERS, STRIDE_PARAMETERS, DISTILL_PARAMETERS].includes(weights.length)) throw Error('Wrong checkpoint');
    if (!Number.isFinite(safety) || safety < 0 || safety > 100) throw Error('Invalid safety');
    return { backbone: iceBackbone(mode), weights, safety, allowRescue: false };
}

export const unifiedBrowser = candidateCombat(unifiedPolicy);
export function unifiedArena(config: CombatConfig) {
    return fullCombat({ ...config, ...unifiedPolicy(config.mode, config.safety) });
}
