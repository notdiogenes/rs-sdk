// Explicit research entry points. No change to the Frontier selector.
import models from '../../../../control/bench/pvp/v15-four/model.json';
import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { fullCombat, type CombatConfig } from '../../../engine/tools/lockstep/full-combat';
import { V15_FOUR_SIZE } from '../../../engine/tools/lockstep/v15-sequence';

export type Study = keyof typeof models;

export function studyWeights(study: Study, seed?: number) {
    const v15 = models[study].weights;
    if (v15.length !== V15_FOUR_SIZE || !v15.every(Number.isFinite)) throw Error('Invalid research vector');
    const sample = v15[V15_FOUR_SIZE - 1]! > 0;
    if (sample && !Number.isSafeInteger(seed)) throw Error('Sampling requires a policy seed');
    return { v15, explore: sample ? seed : undefined, allowRescue: false as const };
}

export function studyBrowser(study: Study, seed?: number) {
    return candidateCombat(() => studyWeights(study, seed));
}

export function studyArena(study: Study, config: CombatConfig, seed?: number) {
    return fullCombat({ ...config, ...studyWeights(study, seed), fork: undefined });
}
