import type { MobileView } from './tactics.js';
import type { Style } from './style-offense.js';

const turns = [8, 12, 16];
const styles: Style[] = ['whip', 'darts', 'flames'];
export type InterventionPolicy = { weights: number[][][]; margin: number } | { force: string };
export type InterventionLog = { frames: number[][]; choice: string };

// Matched trials force one option. The fitted model can abstain at every turn.
// The actor receives only its own view, never the training label or referee data.
export function intervention(policy: InterventionPolicy) {
    if ('force' in policy) {
        if (policy.force !== 'rush' && !/^(8|12|16)\/(whip|darts|flames)$/.test(policy.force))
            throw Error('Unknown forced intervention');
    } else if (!Number.isFinite(policy.margin) || policy.margin < 0 || policy.weights.length !== turns.length ||
        policy.weights.some(m => m.length !== styles.length || m.some(w => w.length !== 18 || !w.every(Number.isFinite))))
        throw Error('Invalid intervention model');

    const log: InterventionLog = { frames: [], choice: 'rush' };
    let prior: number | null | undefined;
    let spell = -100, change = -100;
    let choice: Style | undefined;
    return {
        log,
        selected: () => choice,
        observe(t: number, v: MobileView) {
            if (choice) return choice;
            const foe = v.foe.weapon;
            if (prior !== undefined && prior !== foe) change = t;
            prior = foe;
            if (v.elementalCast || v.incoming) spell = t;
            const i = turns.indexOf(t);
            if (i < 0) return;
            const x = [
                1, +(foe === 4151), +(foe === 811), +(foe === 2417),
                +(v.overhead === 8), +(v.overhead === 16), +(v.overhead === 32),
                +(v.weapon === 4151), +(v.weapon === 811), +(v.foe.distance === 1), +(v.foe.distance > 1),
                (v.hp - 99) / 50, ((v.foe.hp ?? 99) - 99) / 50, +(v.foe.hp != null),
                +(t - spell < 4), +(t - change < 3), +(v.swing === 4151), +v.active.includes(12)
            ];
            log.frames.push(x);
            if ('force' in policy) {
                choice = styles.find(s => policy.force === t + '/' + s);
            } else {
                let best = policy.margin;
                for (const [j, w] of policy.weights[i].entries()) {
                    const score = x.reduce((sum, value, k) => sum + value * w[k], 0);
                    if (score > best) {
                        best = score;
                        choice = styles[j];
                    }
                }
            }
            if (choice) log.choice = t + '/' + choice;
            return choice;
        }
    };
}
