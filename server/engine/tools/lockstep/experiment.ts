import { fighter, type View, type Action, type MealPolicy } from './duel.js';

export type Match = {
    seed: number;
    side: 0 | 1;
    safety: number;
    opponent: number;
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
    let previous = [0, 1];
    return {
        meals,
        get exposed() {
            return exposed;
        },
        check(tick: number, view: View, action: Action, done: boolean) {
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
