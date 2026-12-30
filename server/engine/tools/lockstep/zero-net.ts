// Small recurrent categorical policy for the offline PvP worker. Row-major
// matrices, bias last. Training and evaluation share this exact forward pass.
import { randomStream } from './clock.js';

export const INPUT = 40,
    HIDDEN = 24;
// Main order, direction, protection, offensive prayers, weapon, body, legs.
export const HEADS = [5, 5, 3, 2, 2, 2, 2];
export const OUTPUT = HEADS.reduce((a, b) => a + b, 0);
const WIDTH = INPUT + HIDDEN + 1,
    OFFSET = WIDTH * HIDDEN;
export const WIDE = 48;
const size = (n: number) => (INPUT + n + 1) * n + OUTPUT * (n + 1);
const SIZE = size(HIDDEN);
export function units(net: Checkpoint) {
    return net.version === 'zero-48' ? WIDE : HIDDEN;
}

export type Checkpoint = { version: 'zero-1' | 'zero-48'; weights: number[] };
export type Frame = { input: number[]; hidden: number[]; p: number[]; labels: number[] };
export function initialize(seed: number): Checkpoint {
    const draw = randomStream(seed);
    return {
        version: 'zero-1',
        weights: Array.from({ length: SIZE }, (_, i) => (draw() - 0.5) * (i < OFFSET ? 0.35 : 0.25))
    };
}
export function validate(net: Checkpoint) {
    if (
        (net?.version !== 'zero-1' && net?.version !== 'zero-48') ||
        !Array.isArray(net.weights) ||
        net.weights.length !== size(units(net)) ||
        !net.weights.every(w => Number.isFinite(w) && Math.abs(w) < 100)
    )
        throw Error('Invalid Project Zero weights');
    return net;
}
// A training opponent only. Bias the cast logit before sampling. The normal
// action mask still enforces supplies, line of sight and range.
export function castingRival(net: Checkpoint): Checkpoint {
    const weights = net.weights.slice();
    const cast = 2,
        n = units(net);
    // The cast bias is the last element of output row 2 in a validated checkpoint.
    weights[(INPUT + n + 1) * n + cast * (n + 1) + n]! += 4;
    return { version: net.version, weights };
}
export function forward(
    w: number[],
    x: number[],
    prev: number[],
    allowed: boolean[],
    draw: () => number,
    temperature = 1
): Frame {
    const n = prev.length,
        width = INPUT + n + 1;
    if (
        x.length !== INPUT ||
        (n !== HIDDEN && n !== WIDE) ||
        w.length !== size(n) ||
        !Number.isFinite(temperature) ||
        temperature <= 0 ||
        allowed.length !== OUTPUT
    )
        throw Error('Invalid Zero observation or action mask');
    const input = [...x, ...prev, 1],
        hidden = [],
        p: number[] = [],
        labels: number[] = [];
    // The shape checks above cover n rows of width inputs, then OUTPUT rows of n + 1 hidden values.
    let j = 0;
    for (let h = 0; h < n; h++) {
        let sum = 0;
        for (let i = 0; i < width; i++) sum += w[j++]! * input[i]!;
        hidden.push(Math.tanh(sum));
    }
    hidden.push(1);
    for (const length of HEADS) {
        const start = p.length;
        let max = -Infinity;
        for (let k = 0; k < length; k++) {
            let sum = 0;
            for (let i = 0; i <= n; i++) sum += w[j++]! * hidden[i]!;
            p.push(allowed[p.length] ? sum / temperature : -Infinity);
            max = Math.max(max, p[p.length - 1]!);
        }
        if (!Number.isFinite(max)) throw Error('Empty Zero head or nonfinite logit');
        let total = 0;
        for (let k = start; k < p.length; k++) total += p[k] = Math.exp(p[k]! - max);
        const u = draw();
        let cdf = 0,
            choice = -1;
        for (let k = start; k < p.length; k++) {
            cdf += p[k]! /= total;
            if (u < cdf && choice === -1) choice = k - start;
        }
        if (choice < 0) throw Error('Invalid categorical sample');
        labels.push(choice);
    }
    return { input, hidden, p, labels };
}

// Accumulate the gradient of log probability through the entire fight.
// A negative label denotes an unused head (e.g. direction on a cast).
export function backward(
    w: number[],
    frames: Frame[],
    advantage: number | Float64Array,
    grad: Float64Array,
    protection?: Int8Array,
    temperature = 1
) {
    const n = w.length === SIZE ? HIDDEN : WIDE,
        width = INPUT + n + 1,
        offset = width * n;
    if (
        grad.length !== w.length ||
        w.length !== size(n) ||
        (typeof advantage !== 'number' && advantage.length !== frames.length)
    )
        throw Error('Mismatched Zero gradient');
    if (protection && protection.length !== frames.length) throw Error('Mismatched protection labels');
    let dh = new Float64Array(n);
    // Each forward frame has one label per head, OUTPUT probabilities and bias-extended input and hidden rows.
    for (let t = frames.length - 1; t >= 0; t--) {
        const { input, hidden, p, labels } = frames[t]!;
        let row = 0;
        for (let a = 0; a < HEADS.length; a++) {
            const choice = labels[a]!;
            for (let k = 0; k < HEADS[a]!; k++, row++) {
                if (choice < 0) continue;
                let d =
                    ((typeof advantage === 'number' ? advantage : advantage[t]!) / temperature) *
                    (+(k === choice) - p[row]!);
                // Auxiliary log likelihood on the protection head only. The shared
                // recurrent state still receives the gradient through time.
                if (a === 2 && protection && protection[t]! > 0) d += 0.25 * (+(k === protection[t]) - p[row]!);
                let j = offset + row * (n + 1);
                for (let h = 0; h < n; h++, j++) {
                    grad[j]! += d * hidden[h]!;
                    dh[h]! += d * w[j]!;
                }
                grad[j]! += d;
            }
        }
        const back = new Float64Array(n);
        for (let h = 0; h < n; h++) {
            const d = dh[h]! * (1 - hidden[h]! ** 2),
                start = h * width;
            for (let i = 0; i < width; i++) grad[start + i]! += d * input[i]!;
            for (let i = 0; i < n; i++) back[i]! += d * w[start + INPUT + i]!;
        }
        dh = back;
    }
}

export type AdamState = { t: number; m: number[]; v: number[] };
export class Optimizer {
    private m: Float64Array;
    private v: Float64Array;
    private t = 0;
    readonly grad: Float64Array;
    constructor(n = HIDDEN) {
        this.m = new Float64Array(size(n));
        this.v = new Float64Array(size(n));
        this.grad = new Float64Array(size(n));
    }
    snapshot(): AdamState {
        if (this.grad.some(x => x !== 0)) throw Error('Cannot save a partial batch');
        return { t: this.t, m: Array.from(this.m), v: Array.from(this.v) };
    }
    restore(state: AdamState) {
        if (
            !Number.isSafeInteger(state.t) ||
            state.t <= 0 ||
            !Array.isArray(state.m) ||
            !Array.isArray(state.v) ||
            state.m.length !== this.grad.length ||
            state.v.length !== this.grad.length ||
            !state.m.every(Number.isFinite) ||
            !state.v.every(x => Number.isFinite(x) && x >= 0)
        )
            throw Error('Invalid Zero optimizer state');
        this.t = state.t;
        this.m.set(state.m);
        this.v.set(state.v);
        this.grad.fill(0);
    }
    apply(w: number[], rate: number) {
        this.t++;
        const scale = (rate * Math.sqrt(1 - 0.999 ** this.t)) / (1 - 0.9 ** this.t);
        if (w.length !== this.grad.length) throw Error('Mismatched Adam weights');
        // The constructor sizes both moments to grad, whose length matches w here.
        for (let j = 0; j < w.length; j++) {
            const d = this.grad[j]!;
            this.m[j] = 0.9 * this.m[j]! + 0.1 * d;
            this.v[j] = 0.999 * this.v[j]! + 0.001 * d * d;
            w[j]! += (scale * this.m[j]!) / (Math.sqrt(this.v[j]!) + 1e-8);
        }
        this.grad.fill(0);
    }
}
