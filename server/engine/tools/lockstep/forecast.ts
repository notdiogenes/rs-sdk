import type { OpponentModel } from './opponent.js';
import type { MobileView } from './tactics.js';

// Whip, darts, Flames, dagger special. The learner never receives server objects.
export type Network = {
    opponent?: OpponentModel;
    q: number[][];
    anticipate?: Record<string, number>;
    forecast: Record<string, number[]>;
};
export type Choice = [tick: number, key: number, features: number[], mask: number, action: number];
export type Trial = { choices: Choice[]; history: number[]; seed: number; epsilon: number };

export function weapon(id: number | null) {
    return id === 2417 ? 2 : id === 811 || id === 861 ? 1 : 0;
}

export function predictor(network: Network, trial?: Trial) {
    let seed = trial?.seed ?? 0;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    let previous = -1,
        changed = 0;
    let lastWeapon = 3,
        before = 3,
        equipped = 0;
    return (tick: number, v: MobileView, overheadForecast?: number[]) => {
        const foe = weapon(v.foe.weapon);
        const overhead = [8, 16, 32].indexOf(v.overhead ?? 0);
        const self = weapon(v.weapon);
        const context = 9 * (overhead + 1) + 3 * self + foe;
        if (context !== previous) changed = tick;
        previous = context;
        const key = 3 * context + Math.min(2, tick - changed);
        trial?.history.push(key);
        // Two-tick overhead probabilities and one-tick weapon probabilities.
        const p =
            network.forecast[key] ?? [0, 1, 2, 3, 4, 5, 6].map(i => Number(i < 4 ? i === overhead + 1 : i - 4 === foe));
        let predicted = foe;
        for (let j = 0; j < 3; j++) if (p[4 + j] > p[4 + predicted]) predicted = j;
        if (foe !== lastWeapon) {
            before = lastWeapon;
            lastWeapon = foe;
            equipped = tick;
        }
        const sequence = (before * 15 + Math.min(tick - equipped, 14)) * 108 + key;
        predicted = network.anticipate?.[sequence] ?? predicted;
        return {
            protect: 14 - predicted,
            choose(usable: boolean[]) {
                const hp = v.foe.hp ?? 100;
                const bits = (n: number) => [0, 1, 2].map(i => Number(n === i));
                const x = [
                    1,
                    ...bits(self),
                    ...bits(foe),
                    ...bits(overhead),
                    Number(v.weapon === 1231),
                    Number(v.foe.weapon === 1231),
                    Number(v.foe.distance > 1),
                    Number(v.foe.hp === null),
                    hp / 100,
                    Number(hp <= 55),
                    Number(hp <= 38),
                    Number(hp <= 22),
                    v.hp / 100,
                    v.energy! / 100,
                    v.food.length / 2,
                    Number(v.armed)
                ];
                const legal = [...usable, v.energy! >= 25];
                const mask = legal.reduce((m, ok, i) => m | (Number(ok) << i), 0);
                const indices = [0, 1, 2, 3].filter(i => legal[i]);
                const input = [...x, ...(overheadForecast ?? p.slice(0, 4)), ...p.slice(4)];
                let action = indices[0],
                    best = -Infinity;
                if (trial && random() < trial.epsilon) {
                    action = indices[Math.floor(random() * indices.length)];
                } else {
                    for (const i of indices) {
                        const q = network.q[i];
                        if (q.length !== input.length) throw Error('Wrong tribrid feature count');
                        const value = q.reduce((sum, w, j) => sum + w * input[j], 0);
                        if (!Number.isFinite(value)) throw Error('Invalid tribrid value');
                        if (value > best) {
                            best = value;
                            action = i;
                        }
                    }
                }
                trial?.choices.push([tick, key, x, mask, action]);
                return action;
            }
        };
    };
}
