import type { MobileView } from './tactics.js';
import type { Style } from './style-offense.js';
import type { StrikeLog } from './single-strike.js';

export const options = ['reserve', 'flames', 'whip', 'darts', 'flamesOpen', 'whipOpen', 'dartsOpen'] as const;
export type CoverOption = (typeof options)[number] | 'bait' | 'baitOpen';
export type CoverPlan = CoverOption | { weights: number[][] };
export type CoverLog = { option: CoverOption; features: number[] };

export function selectCover(plan: CoverPlan, strike: StrikeLog, view: MobileView): CoverLog {
    const features = [
        ...strike.features,
        +(view.overhead === 8), +(view.overhead === 16), +(view.weapon === 4151),
        +(view.weapon === 811), +(view.worn?.[4] === 4091), +(strike.lead === 0), +(strike.lead === 2)
    ];
    if (typeof plan === 'string') {
        if (plan !== 'bait' && plan !== 'baitOpen' && !options.includes(plan)) throw Error('Unknown cover choice');
        return { option: plan, features };
    }
    if (plan.weights.length !== options.length) throw Error('Wrong number of cover choices');
    let best = -Infinity;
    let option: CoverOption = 'reserve';
    for (const [i, weights] of plan.weights.entries()) {
        if (weights.length !== features.length) throw Error('Wrong cover feature count');
        const value = features.reduce((sum, x, j) => sum + x * weights[j], 0);
        if (!Number.isFinite(value)) throw Error('Invalid cover prediction');
        if (value > best) {
            best = value;
            option = options[i];
        }
    }
    return { option, features };
}

export function coverStyle(option: CoverOption): Style {
    if (option === 'whip' || option === 'whipOpen' || option === 'bait' || option === 'baitOpen') return 'whip';
    if (option === 'darts' || option === 'dartsOpen') return 'darts';
    return 'flames';
}
