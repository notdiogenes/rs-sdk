import type { Pair } from './gear.js';
import { hasLead } from './tactics.js';
import type { Mobile, MobileAction, MobileView } from './tactics.js';
import { fighter, type View, type MealPolicy } from './duel.js';

export type Match = {
    seed: number;
    side: 0 | 1;
    safety: number;
    opponent: number;
    mobile?: Mobile;
    gear?: Pair;
    model?: MealPolicy;
};

export function controller(match: Match) {
    if (match.model && (match.model.length !== 3 || match.model.some(hp => !Number.isInteger(hp) || hp < 1 || hp > 99))) {
        throw Error('Invalid meal policy');
    }
    return fighter(match.safety, match.model);
}

// Record only the information needed to score and check a scheduled duel.
export function recorder() {
    const meals: number[][] = [];
    let exposed = 0;
    let branch: string | undefined;
    let prior: { view: MobileView; action: MobileAction } | undefined;
    let pendingShield = false;
    const events: number[][] = [];
    let previous = [0, 1];
    return {
        meals,
        get branch() {
            return branch;
        },
        get events() {
            return prior ? events : undefined;
        },
        get exposed() {
            return exposed;
        },
        check(tick: number, view: View, action: MobileAction, done: boolean) {
            if ('z' in view) {
                const now = view as MobileView;
                if (pendingShield && !now.dead) throw Error('Unconfirmed equipment change');
                if (!done && !view.food.length && !branch) branch = hasLead(view) ? 'ahead' : 'other';
                const last = prior?.action;
                if (prior && last && !now.dead) {
                    if (
                        'equip' in last &&
                        (last.equip === prior.view.shield
                            ? now.shieldSlot !== -1 || now.worn?.[5] !== last.equip
                            : now.weapon !== last.equip || now.spare !== prior.view.weapon)
                    ) {
                        // A lethal hit and regeneration can leave 1 HP until the death
                        // animation. Accept a blocked shield restore only if the next
                        // observation confirms this fighter's death (seed 1070019).
                        if (done || last.equip !== prior.view.shield || prior.view.hp !== 1 || now.hp !== 1)
                            throw Error('Unconfirmed equipment change');
                        pendingShield = true;
                    }
                    if ('pray' in last && now.points && !now.active.includes(last.pray)) throw Error('Unconfirmed prayer');
                    if ('walk' in last && now.x === prior.view.x && now.z === prior.view.z) throw Error('No movement');
                }
                if (done || action || prior?.view.z !== now.z)
                    events.push([
                        tick,
                        now.x,
                        now.z,
                        now.hp,
                        now.weapon ?? -1,
                        now.points,
                        now.active.reduce((m, p) => m | (1 << p), 0)
                    ]);
                prior = { view: now, action };
            }
            if (previous.length !== view.food.length || previous.some((slot, i) => slot !== view.food[i]))
                throw Error('Unconfirmed meal or inventory drift');
            if (!done && view.food.length && view.hp <= 30) exposed++;
            if (action && 'eat' in action) {
                if (action.eat !== previous[0] || tick - (meals.at(-1)?.[0] ?? -3) < 3) throw Error('Illegal meal');
                meals.push([tick, view.hp, view.foe.hp ?? -1]);
                previous = previous.slice(1);
            }
        }
    };
}
