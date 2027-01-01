import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { deathmatchSelector, type Selector } from '../../../engine/tools/lockstep/v165';
import checkpoint from '../../../../control/bench/pvp/v165/model.json';
import training from '../../../../control/bench/pvp/v165/retry/training.json';
import { strideStablePolicy } from './stride-stable-candidate';
import { v164DuelPolicy } from './v164-candidate';

const selector = checkpoint.hunter.cf as unknown as Selector;

function deathmatchPolicy(safety = 50) {
    const parent = v164DuelPolicy(safety);
    if (checkpoint.version !== 'v16.5' || checkpoint.parent !== 'v16.4' ||
        JSON.stringify(parent.motion.weights) !== JSON.stringify(checkpoint.hunter.motion) ||
        selector.heads.some(h => h && (h.w.length !== (h.intent ? 210 : 165) || !h.w.every(Number.isFinite))))
        throw Error('Invalid v16.5 deathmatch checkpoint');
    return { ...parent, motion: { ...parent.motion, version: 'v16.5' as const }, selectOrder: deathmatchSelector(selector) };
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
export const originalV165 = candidateCombat(strideStablePolicy, (_, safety) => deathmatchPolicy(safety));

function patchedDeathmatch(venue: 'field' | 'duel', safety: number) {
    if (training.parent !== checkpoint.policy || training.version !== checkpoint.version)
        throw Error('Retry policy does not match v16.5');
    return { ...deathmatchPolicy(safety), equipmentRetry: training.retry[venue] };
}

export const v165Browser = candidateCombat(
    (mode, safety) => mode === 'escape' ? strideStablePolicy(mode, safety) : patchedDeathmatch('field', safety),
    (_, safety) => patchedDeathmatch('duel', safety),
    (_, safety) => v165PursuitPolicy(safety)
);
