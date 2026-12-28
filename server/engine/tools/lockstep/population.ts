import { attackHold } from './attack-hold.js';
import type { MobileAction, MobileView } from './tactics.js';
import type { Style } from './style-offense.js';

const actions = [undefined, 'whip', 'darts', 'flames', 'switch', 'feint', 'wave'] as const;
export type PopulationPlan = { role: 'red' | 'blue'; weights: number[][] };
export type PopulationLog = { turns: number; changes: number; actions: number[] };

// Red reconsiders at every offensive opportunity. Blue gets one opportunity
// per new observation and keeps a selected weapon through its visible attack.
export function population(plan: PopulationPlan, log?: { population?: PopulationLog }) {
    const red = plan.role === 'red';
    if ((!red && plan.role !== 'blue') || plan.weights.length !== 6 ||
        plan.weights.some(w => w.length !== 20 || !w.every(Number.isFinite)))
        throw Error('Invalid population model');
    const stats = { turns: 0, changes: 0, actions: actions.map(() => 0) };
    if (log) log.population = stats;
    const hold = red ? undefined : attackHold('repeat');
    let weapon: number | null | undefined, protection: number | undefined;
    let changed = -100, prayer = -100, spell = -100, hit = -100;
    let pending = false, previous = -1;
    let selected: Style | undefined;
    return {
        observe(t: number, v: MobileView) {
            if (weapon !== undefined && weapon !== v.foe.weapon) changed = t;
            if (protection !== undefined && protection !== v.overhead) prayer = t;
            if (v.incoming || v.elementalCast) spell = t;
            if (v.hits.some(h => h.type === 'damage_taken' && h.damage > 0)) hit = t;
            weapon = v.foe.weapon;
            protection = v.overhead;
            if (hold) {
                const wasLocked = hold.current();
                if (!hold.observe(v) && wasLocked) selected = undefined;
                if (!selected && Math.max(changed, prayer, spell, hit) === t) pending = true;
            }
        },
        decide(t: number, v: MobileView) {
            if (v.armed || (!red && !pending)) return selected;
            pending = false;
            const x = [
                1, +(weapon === 4151), +(weapon === 811), +(weapon === 2417),
                +(protection === 8), +(protection === 16), +(protection === 32),
                +(v.weapon === 4151), +(v.weapon === 811), +(v.weapon === 2417),
                +(v.foe.distance <= 1), +(v.foe.distance > 3), +(v.hp <= 45), +((v.foe.hp ?? 100) <= 45),
                +(t - changed < 3), +(t - prayer < 3), +(t - spell < 4), +(v.swing === 4151), +(t - hit < 3),
                +(protection === (v.weapon === 811 ? 16 : v.weapon === 2417 ? 32 : 8))
            ];
            let best = 0, index = 0;
            for (let j = 0; j < (red ? 6 : 3); j++) {
                const score = plan.weights[j].reduce((sum, w, k) => sum + w * x[k], 0);
                if (score > best) {
                    best = score;
                    index = j + 1;
                }
            }
            if (previous >= 0 && index !== previous) stats.changes++;
            previous = index;
            stats.turns++;
            stats.actions[index]++;
            const next = actions[index];
            if (!red) selected = next as Style | undefined;
            return next;
        },
        committed: () => selected,
        dispatch(a: MobileAction, v: MobileView) {
            if (selected) hold!.dispatch(a, v, true);
        }
    };
}
