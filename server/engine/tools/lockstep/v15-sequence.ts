// Optional v15 continuation. The initial 290 weights retain the original equipment,
// prayer and special-attack preferences. No scripted macro or fallback policy.
import type { MobileAction } from './tactics.js';
import type { CombatFrame } from './full-combat.js';
import { randomStream } from './clock.js';

const WIDTH = 48,
    OFFSET = 290,
    SPAN = 6;
export const V15_SEQUENCE_SIZE = OFFSET + 15 * WIDTH;
type Choice = { action: MobileAction; id: number; bonus: number; direction?: number[] };
export type SequenceTrace = { trace?: number[][] };
export function sequencePolicy(w: number[], seed?: number, audit?: SequenceTrace) {
    const random = seed === undefined ? undefined : randomStream(seed);
    const trace = random && audit ? (audit.trace = [] as number[][]) : undefined;
    const history = Array<number>(7).fill(0);
    let previous = -1,
        plan = -1,
        age = 0;
    function value(x: number[], head: number) {
        let sum = 0;
        for (let i = 0; i < WIDTH; i++) sum += x[i]! * w[OFFSET + head * WIDTH + i]!;
        return sum;
    }
    // Categorical sampling only for training. Greedy evaluation never reads RNG.
    function pick(scores: number[]) {
        let index = 0,
            best = -Infinity;
        for (const [i, s] of scores.entries()) {
            const u = random?.();
            const sampled = u === undefined ? s : s - Math.log(-Math.log(Math.max(1e-12, u)));
            if (sampled > best) {
                best = sampled;
                index = i;
            }
        }
        return index;
    }
    return (v: CombatFrame, ctx: number[], duel: boolean) => {
        const phase = age++ % SPAN;
        const x = [
            ...ctx,
            ...history.map((_, i) => +(i === previous)),
            ...history,
            Math.sign(v.foeX! - v.x),
            Math.sign(v.foeZ! - v.z),
            +duel,
            +(v.targetDamage !== undefined),
            +v.hits.some(h => h.type === 'damage_taken'),
            +(v.usedWeapon !== undefined),
            +!!v.impact,
            phase / (SPAN - 1),
            +(v.foe.hp !== null),
            v.food.length / 5,
            0,
            0,
            0,
            0
        ];
        if (!phase) plan = pick([7, 8, 9, 10].map(i => value(x, i)));
        x[44 + plan] = 1;
        const choices: (Choice | undefined)[] = Array(7);
        const moves: Choice[] = [];
        return {
            offer(row: number, action: MobileAction, id: number, bonus: number, direction?: number[]) {
                const c = { action, id, bonus, direction };
                if (direction) moves.push(c);
                if (!choices[row] || bonus > choices[row]!.bonus) choices[row] = c;
            },
            choose() {
                const logits = Array.from(choices, (c, i) => (c ? value(x, i) + (i === 6 ? 0 : c.bonus) : -Infinity));
                const row = pick(logits);
                let selected = choices[row]!;
                let move = -1;
                let scores: number[] = [];
                if (row === 6) {
                    const coeff = [11, 12, 13, 14].map(i => value(x, i));
                    scores = moves.map(c => c.direction!.reduce((sum, d, i) => sum + d * coeff[i]!, 0));
                    move = pick(scores);
                    selected = moves[move]!;
                }
                if (trace) {
                    const record = [row, phase === 0 ? plan : -1, move, ...x, ...logits.map(s => (Number.isFinite(s) ? s : -1000))];
                    if (move >= 0) for (const [i, m] of moves.entries()) record.push(scores[i]!, ...m.direction!);
                    trace.push(record.map(n => Math.round(1e5 * n) / 1e5));
                }
                for (let i = 0; i < 7; i++) history[i] = 0.8 * history[i]! + 0.2 * +(i === row);
                previous = row;
                return selected;
            }
        };
    };
}
