// Research entry points. The deployed Frontier remains a separate import.
import model from '../../../../control/bench/pvp/v15-sequence/model.json';
import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { fullCombat, type CombatConfig } from '../../../engine/tools/lockstep/full-combat';
import { V15_SEQUENCE_SIZE } from '../../../engine/tools/lockstep/v15-sequence';

export function sequenceWeights() {
    if (model.schema !== 'v15-sequence-v1' || model.weights.length !== V15_SEQUENCE_SIZE || !model.weights.every(Number.isFinite)) throw Error('Invalid v15 sequence checkpoint');
    return { v15: model.weights, allowRescue: false as const };
}
export const sequenceBrowser = candidateCombat(sequenceWeights);
export function sequenceArena(config: CombatConfig) {
    return fullCombat({ ...config, ...sequenceWeights(), explore: undefined });
}
