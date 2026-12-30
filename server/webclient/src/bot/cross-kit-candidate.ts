// Opt-in local candidate. Production Fleet Desk imports neither checkpoint.
import { iceBackbone } from './ice-backbone';
import candidate from '../../../../control/bench/pvp/v14/model.json';
import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { fullCombat, type CombatConfig, type CombatMode } from '../../../engine/tools/lockstep/full-combat';

export function crossKitPolicy(mode: CombatMode) {
    if (candidate.schema !== 'cross-kit-v1') throw Error('Wrong checkpoint');
    return { backbone: iceBackbone(mode), weights: candidate.weights };
}

export const browserCandidate = candidateCombat(crossKitPolicy);
export function arenaCandidate(config: CombatConfig) {
    return fullCombat({ ...config, ...crossKitPolicy(config.mode) });
}
