import { expect, test } from 'bun:test';
import {
    forward,
    backward,
    validate,
    initialize,
    Optimizer,
    INPUT,
    HIDDEN,
    WIDE,
    OUTPUT,
    HEADS,
    type Checkpoint
} from '../tools/lockstep/zero-net.js';
import { widen, Critic } from '../tools/lockstep/zero-systems.js';
import { League, type Training } from '../tools/lockstep/zero-train.js';

const mask = Array(OUTPUT).fill(true);
mask[2] = false;
const inputs = Array.from({ length: 7 }, (_, t) => Array.from({ length: INPUT }, (_, i) => Math.sin(0.31 * (i + t))));
function trajectory(model: Checkpoint, n: number, temperature = 1) {
    let hidden = Array(n).fill(0);
    return inputs.map(x => {
        const frame = forward(model.weights, x, hidden, mask, () => 0.39, temperature);
        hidden = frame.hidden.slice(0, n);
        return frame;
    });
}
function parent() {
    const base = initialize(713),
        adam = new Optimizer();
    adam.grad.fill(0.15);
    adam.apply(base.weights, 0.001);
    return {
        model: base,
        optimizer: { ...adam.snapshot(), t: 672 },
        games: 5376,
        init: 713,
        draws: 1344,
        hall: Array.from({ length: 32 }, (_, i) => initialize(i + 101)),
        baseline: [0.45, 0.55]
    };
}
test('widening preserves the entire policy trajectory, moments and old recurrent state', () => {
    const p = parent(),
        large = widen(p.model, p.optimizer, p.init);
    const old = trajectory(p.model, HIDDEN),
        expanded = trajectory(large.model, WIDE);
    old.forEach((frame, i) => {
        expect(expanded[i].p).toEqual(frame.p);
        expect(expanded[i].labels).toEqual(frame.labels);
        expect(expanded[i].hidden.slice(0, HIDDEN)).toEqual(frame.hidden.slice(0, HIDDEN));
    });
    const opt = new Optimizer(WIDE);
    opt.restore(large.optimizer);
    expect(large.optimizer.t).toBe(p.optimizer.t);
    for (const field of ['m', 'v'] as const) {
        const a = large.optimizer[field],
            b = p.optimizer[field];
        expect(a[INPUT + WIDE]).toBe(b[INPUT + HIDDEN]);
        expect(a[INPUT + HIDDEN]).toBe(0);
        expect(a.at(-1)).toBe(b.at(-1));
    }
    const link = WIDE * (INPUT + WIDE + 1) + HIDDEN;
    expect(large.model.weights[link]).toBe(0);
    backward(large.model.weights, expanded, 0.5, opt.grad);
    opt.apply(large.model.weights, 0.00045);
    expect(large.model.weights[link]).not.toBe(0);
    expect(() => validate({ ...large.model, version: 'zero-1' })).toThrow();
});

test('temperature respects masks, increases entropy and scales the learner gradient', () => {
    const net = initialize(19);
    const sharp = trajectory(net, HIDDEN),
        hot = trajectory(net, HIDDEN, 1.25);
    const entropy = (p: number[]) => p.reduce((s, x) => (x ? s - x * Math.log(x) : s), 0);
    hot.forEach((frame, t) => {
        expect(frame.p[2]).toBe(0);
        expect(entropy(frame.p)).toBeGreaterThan(entropy(sharp[t].p));
    });
    expect(() => trajectory(net, HIDDEN, 0)).toThrow();
    checkDerivative(net, HIDDEN, 1.25);
});

// Compare backpropagation against finite differences of a fixed trajectory.
// Unequal step weights exercise the state-baseline code path too.
function checkDerivative(net: Checkpoint, n: number, temp: number) {
    const w = net.weights;
    const gain = Float64Array.from(inputs, (_, i) => 0.3 - 0.11 * i);
    const frames = trajectory(net, n, temp);
    const grad = new Float64Array(w.length);
    backward(w, frames, gain, grad, undefined, temp);
    const objective = () =>
        trajectory(net, n, temp).reduce((s, f, t) => {
            let j = 0;
            for (let a = 0; a < HEADS.length; a++) {
                s += gain[t] * Math.log(f.p[j + frames[t].labels[a]]);
                j += HEADS[a];
            }
            return s;
        }, 0);
    const output = n * (INPUT + n + 1);
    for (const i of [0, INPUT, INPUT + n - 1, output + n - 1, w.length - 1]) {
        const old = w[i],
            eps = 1e-5;
        w[i] = old + eps;
        const plus = objective();
        w[i] = old - eps;
        const minus = objective();
        w[i] = old;
        expect(grad[i]).toBeCloseTo((plus - minus) / (2 * eps), 6);
    }
}

test('widened recurrent and output gradients agree with finite differences', () => {
    const p = parent();
    const net = widen(p.model, p.optimizer, p.init).model;
    checkDerivative(net, WIDE, 1);
});

test('critic fits only after scoring each trajectory and can resume', () => {
    const c = new Critic([0.25, 0.75]);
    const frames = trajectory(initialize(1), HIDDEN);
    const advantages = c.finish(frames, 0, 1);
    for (const a of advantages) expect(a).toBeCloseTo(0.75, 12);
    const copy = new Critic([0.5, 0.5], c.weights);
    expect(c.finish(frames, 0, 1)).toEqual(copy.finish(frames, 0, 1));
    expect(c.finish(frames, 1, 0)[0]).toBeCloseTo(-0.75, 12);
    expect(() => new Critic([0.5, 0.5], [[0], [0]])).toThrow();
});

test('diversity changes only archive draws and excludes incompatible branches', () => {
    const spec: Training = {
        init: 713,
        demonstrations: 0,
        method: 'imitation',
        generation: 64,
        population: 1,
        resumeRL: parent()
    };
    const rivals = Array.from({ length: 12 }, (_, i) => initialize(999 + i));
    const group = new League({ ...spec, system: 'diversity', rivals });
    for (let i = 0; i < 64; i++) {
        const { own, rival } = group.start(i);
        if (Math.floor(i / 8) % 4 === 2) expect(rivals.includes(rival!)).toBeTrue();
        else expect(rival).toBe(own);
    }
    expect(() => new League({ ...spec, system: 'diversity', rivals: rivals.slice(1) })).toThrow();
    expect(() => new League({ ...spec, system: 'credit', prayer: 'practice' })).toThrow();
    expect(() => new League({ ...spec, system: 'exploration', rivals })).toThrow();
    const credit = new League({ ...spec, system: 'credit', saveRLState: true }).export();
    expect(() => new League({ ...spec, system: 'capacity', resumeRL: credit.rollout })).toThrow();
    expect(new League({ ...spec, system: 'exploration' }).temperature).toBe(1.25);
    expect(group.temperature).toBe(1);
});

test('persistent opponents follow the paired schedule without changing the old RNG position', () => {
    const pool = [initialize(71), initialize(72)];
    const pairs = Array.from({ length: 32 }, (_, i) => i % 3 - 1);
    const spec: Training = {
        init: 713, demonstrations: 0, method: 'imitation', generation: 64, population: 1,
        resumeRL: parent(), prayer: 'measure', saveRLState: true, populationPlan: { pool, pairs }
    };
    const group = new League(spec);
    const before = JSON.stringify(pool);
    for (let i = 0; i < 64; i++) {
        const { own, rival } = group.start(i);
        const index = pairs[Math.floor(i / 2)];
        expect(rival).toBe(index < 0 ? own : pool[index]);
    }
    expect(JSON.stringify(pool)).toBe(before);
    expect(group.export().rollout?.draws).toBe(1344 + 16);
    expect(() => group.start(64)).toThrow();
    expect(() => new League({ ...spec, prayer: 'practice' })).toThrow();
    expect(() => new League({ ...spec, recordInputs: true })).toThrow();
    for (const invalid of [[], pairs.slice(1), pairs.map(() => -2), pairs.map(() => 2), pairs.map(() => 0.5)]) {
        expect(() => new League({ ...spec, populationPlan: { pool, pairs: invalid } })).toThrow();
    }
});
