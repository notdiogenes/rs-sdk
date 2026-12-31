// Optional v15 continuation. The initial 290 weights retain the original equipment,
// prayer and special-attack preferences. No scripted macro or fallback policy.
import type { MobileAction } from './tactics.js';
import type { CombatFrame } from './full-combat.js';
import { EDGE_Z } from './arena-map.js';
import { randomStream } from './clock.js';

const WIDTH = 48,
    OFFSET = 290,
    SPAN = 6;
export const V15_SEQUENCE_SIZE = OFFSET + 15 * WIDTH;
const FOUR_WIDTH = 56;
export const V15_FOUR_SIZE = OFFSET + 15 * FOUR_WIDTH + 1;
// Optional sixteenth head scores keeping the current latent plan.
export const V15_INTENT_SIZE = V15_FOUR_SIZE + FOUR_WIDTH;
// Three role indicators crossed with eight observable features, shared across venues.
const ROLE_WIDTH = FOUR_WIDTH + 3 * 8;
export const V15_ROLE_SIZE = OFFSET + 16 * ROLE_WIDTH + 1;
export const V15_AGENCY_SIZE = V15_ROLE_SIZE + 3 * ROLE_WIDTH;
// Hierarchical checkpoints store the manager period just before temperature.
export const V15_HIERARCHY_SIZE = V15_AGENCY_SIZE + 1;
export const GOAL_SPAN = 4 * SPAN;
export const V15_CAPACITY_SIZE = V15_HIERARCHY_SIZE + 19 * 32;
export const V15_OBSERVATIONS_SIZE = V15_HIERARCHY_SIZE + 19 * 16;
// Fixed random features expand the trainable readout without new sensors.
const basisRandom = randomStream(235);
const basis = Array.from({ length: 32 }, () =>
    Array.from({ length: 64 }, () => basisRandom() < 0.5 ? -0.25 : 0.25));
export function autonomousSize(size?: number) {
    return size === V15_AGENCY_SIZE || size === V15_HIERARCHY_SIZE ||
        size === V15_CAPACITY_SIZE || size === V15_OBSERVATIONS_SIZE;
}
export type Fork = { at: number; seed: number };
type Choice = { action: MobileAction; id: number; bonus: number; direction?: number[] };
export type SequenceTrace = { trace?: number[][]; modes?: number[]; switches?: number };
export function sequencePolicy(w: number[], seed?: number, audit?: SequenceTrace, fork?: Fork, pursuit = false) {
    const agency = autonomousSize(w.length);
    const hierarchical = agency && w.length !== V15_AGENCY_SIZE;
    const frames: number[][] = [];
    if (hierarchical && w[w.length - 2] !== GOAL_SPAN) throw Error('Invalid goal period');
    if (agency && pursuit) throw Error('External role on autonomous policy');
    let mode = -1;
    if (agency && audit) {
        audit.modes = [0, 0, 0];
        audit.switches = 0;
    }
    const roles = agency || w.length === V15_ROLE_SIZE;
    const intent = roles || w.length === V15_INTENT_SIZE;
    const extended = intent || w.length === V15_FOUR_SIZE;
    const width = hierarchical ? (w.length - OFFSET - 2) / 19 : roles ? ROLE_WIDTH : extended ? FOUR_WIDTH : WIDTH;
    const temperature = extended ? w[w.length - 1]! : 0;
    if (temperature < 0 || (temperature && seed === undefined)) throw Error('Invalid sampler');
    let random = seed === undefined ? undefined : randomStream(seed);
    const trace = random && audit && (!temperature || audit.trace !== undefined) ? (audit.trace = [] as number[][]) : undefined;
    const history = Array<number>(7).fill(0);
    let previous = -1,
        plan = -1,
        age = 0;
    function value(x: number[], head: number) {
        let sum = 0;
        for (let i = 0; i < width; i++) sum += x[i]! * w[OFFSET + head * width + i]!;
        return sum;
    }
    let previousFoe: [number, number] | undefined;
    let origin: [number, number] | undefined, previousXY: [number, number] | undefined;
    // Exploration and fixed-temperature inference use a stream independent of combat RNG.
    function pick(scores: number[]) {
        let index = 0,
            best = -Infinity;
        for (const [i, s] of scores.entries()) {
            const u = random?.();
            const sampled = u === undefined ? s : s - (temperature || 1) * Math.log(-Math.log(Math.max(1e-12, u)));
            if (sampled > best) {
                best = sampled;
                index = i;
            }
        }
        return index;
    }
    return (v: CombatFrame, ctx: number[], duel: boolean) => {
        if (fork && age === fork.at) random = randomStream(fork.seed);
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
        if (extended) {
            origin ??= [v.x, v.z];
            previousXY ??= origin;
            const depth = duel ? 0 : v.z - EDGE_Z;
            x.push(duel ? 0 : (v.x - 3136) / 64, depth / 240,
                Math.exp(-Math.abs(depth) / 8) * +!duel,
                (v.x - origin[0]) / 64, (v.z - origin[1]) / 240,
                (v.x - previousXY[0]) / 2, (v.z - previousXY[1]) / 2,
                Math.min(1, age / 300));
            previousXY = [v.x, v.z];
        }
        if (roles) {
            const fx = v.foeX!, fz = v.foeZ!;
            previousFoe ??= [fx, fz];
            const clamp = (n: number) => Math.max(-1, Math.min(1, n));
            const state = [1, clamp(v.foe.distance / 12), clamp((fx - v.x) / 8), clamp((fz - v.z) / 8),
                clamp((fx - previousFoe[0]) / 2), clamp((fz - previousFoe[1]) / 2), +!!v.caught, v.hp / v.maxHp];
            previousFoe = [fx, fz];
            let extra: number[] = [];
            if (w.length === V15_CAPACITY_SIZE) {
                const input = [...x, ...state];
                extra = basis.map(row => Math.tanh(row.reduce((s, a, i) => s + a * input[i]!, 0)));
            } else if (w.length === V15_OBSERVATIONS_SIZE) {
                const now = [v.x / 16, v.z / 16, fx / 16, fz / 16,
                    v.hp / v.maxHp, ctx[3]!, v.foe.distance / 12, v.points / 99];
                for (const lag of [8, GOAL_SPAN]) {
                    const then = frames[Math.max(0, frames.length - lag)] ?? now;
                    extra.push(...now.map((n, i) => clamp(n - then[i]!)));
                }
                frames.push(now);
                if (frames.length > GOAL_SPAN) frames.shift();
            }
            // Autonomous checkpoints select a latent context before scoring the plan.
            // The environment input still describes the map, never an assigned goal.
            if (agency && (hierarchical ? (age - 1) % GOAL_SPAN === 0 : !phase)) {
                const input = [...x, ...state, ...Array<number>(16).fill(0), ...extra];
                const next = pick([16, 17, 18].map(i => value(input, i)));
                if (audit) {
                    audit.modes![next]!++;
                    if (mode >= 0 && next !== mode) audit.switches!++;
                }
                mode = next;
            }
            const role = agency ? mode : pursuit ? 1 : ctx[1]! > 0 ? 0 : 2;
            for (let i = 0; i < 3; i++) for (const n of state) x.push(i === role ? n : 0);
            x.push(...extra);
        }
        // At a decision boundary, compare renewal with retaining the
        // previous code. The first decision always samples a new code.
        let renewed = !phase;
        if (intent && !phase && plan >= 0) {
            x[44 + plan] = 1;
            renewed = pick([0, value(x, 15)]) === 0;
            x[44 + plan] = 0;
        }
        if (renewed) plan = pick([7, 8, 9, 10].map(i => value(x, i)));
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
                    const record = [row, renewed ? plan : phase ? -1 : -2, move, ...x, ...logits.map(s => (Number.isFinite(s) ? s : -1000))];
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
