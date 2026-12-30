// Offline evaluation only. Fleet Desk continues to import the released checkpoint.
import model from '../../../../control/bench/pvp/v15/model.json';
import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { fullCombat, type CombatConfig } from '../../../engine/tools/lockstep/full-combat';
import { V15_SIZE } from '../../../engine/tools/lockstep/v15';

export function independentPolicy() {
    if (model.schema !== 'v15-independent-v1' || model.weights.length !== V15_SIZE || !model.weights.every(Number.isFinite))
        throw Error('Invalid v15 checkpoint');
    return { v15: model.weights, allowRescue: false as const };
}

export const independentBrowser = candidateCombat(independentPolicy);
export function independentArena(config: CombatConfig) {
    return fullCombat({ ...config, ...independentPolicy() });
}
