import { iceBackbone } from './ice-backbone';
import candidate from '../../../../control/bench/pvp/adaptive/model.json';
import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { fullCombat, type CombatConfig, type CombatMode } from '../../../engine/tools/lockstep/full-combat';
import { ADAPTIVE_PARAMETERS } from '../../../engine/tools/lockstep/tide';

export function adaptivePolicy(mode: CombatMode, safety = 50, weights: number[] = candidate.weights) {
    if (candidate.schema !== 'adaptive-v1' || weights.length !== ADAPTIVE_PARAMETERS) throw Error('Wrong checkpoint');
    if (!Number.isFinite(safety) || safety < 0 || safety > 100) throw Error('Invalid safety');
    return { backbone: iceBackbone(mode), weights, safety, allowRescue: false };
}

export const adaptiveBrowser = candidateCombat(adaptivePolicy);
export function adaptiveArena(config: CombatConfig) {
    return fullCombat({ ...config, ...adaptivePolicy(config.mode, config.safety) });
}
