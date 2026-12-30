// Research-only policies. Always require an explicit reproducible sampling stream.
import models from '../../../../control/bench/pvp/v15-joint/model.json';
import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { fullCombat, type CombatConfig } from '../../../engine/tools/lockstep/full-combat';
import { V15_FOUR_SIZE } from '../../../engine/tools/lockstep/v15-sequence';

export type JointStudy = keyof typeof models;

export function jointWeights(study: JointStudy, seed: number) {
    const v15 = models[study].weights;
    if (v15.length !== V15_FOUR_SIZE || !v15.every(Number.isFinite) || v15[V15_FOUR_SIZE - 1]! <= 0) throw Error('Invalid joint checkpoint');
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw Error('Invalid policy seed');
    return { v15, explore: seed, allowRescue: false as const };
}

export function jointBrowser(study: JointStudy, seed: number) {
    return candidateCombat(() => jointWeights(study, seed));
}

export function jointArena(study: JointStudy, config: CombatConfig, seed: number) {
    return fullCombat({ ...config, ...jointWeights(study, seed), fork: undefined });
}
