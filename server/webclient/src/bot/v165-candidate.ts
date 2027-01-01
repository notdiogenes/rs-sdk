import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { duelSelector, type Selector } from '../../../engine/tools/lockstep/v165';
import checkpoint from '../../../../control/bench/pvp/v165/model.json';
import training from '../../../../control/bench/pvp/v165/retry/training.json';
import { strideStablePolicy } from './stride-stable-candidate';
import { v164DuelPolicy } from './v164-candidate';

const selector = checkpoint.hunter.cf as unknown as Selector;

export function v165DuelPolicy(safety = 50) {
    const parent = v164DuelPolicy(safety);
    if (checkpoint.version !== 'v16.5' || checkpoint.parent !== 'v16.4' ||
        JSON.stringify(parent.motion.weights) !== JSON.stringify(checkpoint.hunter.motion) ||
        selector.heads.some(h => h && (h.w.length !== (h.intent ? 210 : 165) || !h.w.every(Number.isFinite))))
        throw Error('Invalid v16.5 duel checkpoint');
    return { ...parent, motion: { ...parent.motion, version: 'v16.5' as const }, selectOrder: duelSelector(selector) };
}

// The qualified hunter keeps the inherited attack order. The counterfactual
// equipment selector and retry schedule were disabled in both chase roles.
export function v165PursuitPolicy(safety = 50) {
    const parent = v164DuelPolicy(safety);
    const { w, wait, motion, attack, keep } = checkpoint.hunter;
    if (checkpoint.version !== 'v16.5' || w.length !== 96 || !w.every(Number.isFinite) || wait !== 2 ||
        JSON.stringify(parent.motion.weights) !== JSON.stringify(motion) ||
        !attack.every(x => x === 0) || !keep.every((x, i) => x === +(i === 0)))
        throw Error('Invalid v16.5 pursuit checkpoint');
    return { ...parent, motion: { ...parent.motion, version: 'v16.5' as const, pursuit: { w, wait } } };
}

// Preserve the original controller for frozen Referee replays only.
export const originalV165 = candidateCombat(strideStablePolicy, (_, safety) => v165DuelPolicy(safety));

export const v165Browser = candidateCombat(strideStablePolicy, (_, safety) => {
    if (training.parent !== checkpoint.policy || training.version !== checkpoint.version)
        throw Error('Retry policy does not match v16.5');
    return { ...v165DuelPolicy(safety), equipmentRetry: training.retry.duel };
}, (_, safety) => v165PursuitPolicy(safety));
