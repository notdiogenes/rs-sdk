// Training-only alternatives. Neither action labels nor combat logs enter this module.
import { mix, randomStream } from './clock.js';
import { HIDDEN, WIDE, INPUT, OUTPUT, validate, type Checkpoint, type AdamState, type Frame } from './zero-net.js';

export type System = 'capacity' | 'diversity' | 'exploration' | 'credit';

// Preserve every original connection and bias. Randomize only the new
// units' inputs. Their outputs and links into the old units start at zero.
export function widen(net: Checkpoint, adam: AdamState, init: number) {
    if (validate(net).version !== 'zero-1') throw Error('Expected a narrow parent');
    const draw = randomStream(mix(init, 826));
    function lift(source: number[], random = false) {
        if (source.length !== net.weights.length) throw Error('Invalid original optimizer size');
        let j = 0;
        const dest: number[] = [];
        const copyRows = (rows: number, width: number) => {
            for (let i = 0; i < rows; i++) {
                for (let k = 0; k < width; k++) dest.push(source[j++]);
                for (let k = HIDDEN; k < WIDE; k++) dest.push(0);
                dest.push(source[j++]);
            }
        };
        copyRows(HIDDEN, INPUT + HIDDEN);
        for (let i = 0; i < (WIDE - HIDDEN) * (INPUT + WIDE + 1); i++) dest.push(random ? (draw() - 0.5) * 0.35 : 0);
        copyRows(OUTPUT, HIDDEN);
        return dest;
    }
    return {
        model: validate({ version: 'zero-48', weights: lift(net.weights, true) }),
        optimizer: { t: adam.t, m: lift(adam.m), v: lift(adam.v) }
    };
}

// Monte Carlo baseline from the observation and previous recurrent state.
// Compute all predictions before fitting the completed fight. The critic is
// separate from the policy and its gradients never flow into the actor.
export class Critic {
    weights: number[][];
    constructor(baseline: number[], saved?: number[][]) {
        const width = INPUT + HIDDEN + 1;
        if (saved && (saved.length !== 2 || saved.some(a => a.length !== width || !a.every(Number.isFinite))))
            throw Error('Invalid critic');
        this.weights = saved
            ? saved.map(w => w.slice())
            : baseline.map(b => {
                  const p = Math.max(0.001, Math.min(0.999, b));
                  return [...Array(width - 1).fill(0), Math.log(p / (1 - p))];
              });
    }
    finish(frames: Frame[], mode: number, score: number) {
        const w = this.weights[mode],
            grad = new Float64Array(w.length);
        const advantages = new Float64Array(frames.length);
        for (let t = 0; t < frames.length; t++) {
            const x = frames[t].input;
            if (x.length !== w.length) throw Error('Invalid critic observation');
            let z = 0;
            for (let j = 0; j < w.length; j++) z += w[j] * x[j];
            const residual = score - 1 / (1 + Math.exp(-z));
            advantages[t] = residual;
            for (let j = 0; j < w.length; j++) grad[j] += residual * x[j];
        }
        if (frames.length) for (let j = 0; j < w.length; j++) w[j] += (0.02 * grad[j]) / frames.length;
        return advantages;
    }
}
