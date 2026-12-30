// Opt-in local candidate. Production Fleet Desk imports neither checkpoint.
import { iceBackbone } from './ice-backbone';
import candidate from '../../../../control/bench/pvp/tide/model.json';
import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { fullCombat, type CombatConfig, type CombatMode } from '../../../engine/tools/lockstep/full-combat';

export function tidePolicy(mode: CombatMode) {
    if (candidate.schema !== 'tide-v1') throw Error('Wrong checkpoint');
    return { backbone: iceBackbone(mode), weights: candidate.weights, allowRescue: false };
}

export const browserCandidate = candidateCombat(tidePolicy);
export function arenaCandidate(config: CombatConfig) {
    return fullCombat({ ...config, ...tidePolicy(config.mode) });
}
