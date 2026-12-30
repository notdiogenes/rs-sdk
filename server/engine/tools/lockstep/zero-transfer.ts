// Offline, one-decision comparison of two frozen actors. Only the chosen
// packet bundle reaches the client. Neither actor sees the result of the duel.
import type { MobileAction } from './tactics.js';
import { INPUT, type Frame } from './zero-net.js';

type Bundle = { main: MobileAction; extras: MobileAction[] };
export type Contrast = { at: number } | { weights: number[] };

function encode(action: MobileAction) {
    const name = action && Object.keys(action)[0];
    return [null, 'attack', 'cast', 'eat', 'walk'].map(k => +(k === name));
}

export class Exchange {
    log: { swapped: number; x?: number[]; before?: Bundle; after?: Bundle } = { swapped: -1 };
    constructor(private plan: Contrast) {
        if ('at' in plan ? !Number.isInteger(plan.at) || plan.at < -1 || plan.at > 255 : plan.weights.length !== INPUT + 13 || !plan.weights.every(Number.isFinite)) throw Error('Invalid contrast plan');
    }
    decide(tick: number, x: number[], before: Bundle, after: Bundle) {
        if (this.log.swapped !== -1 || ('at' in this.plan && this.plan.at !== tick)) return before;
        if (JSON.stringify(before) === JSON.stringify(after)) return before;
        const features = [1, ...x, ...encode(before.main), ...encode(after.main), before.extras.length / 5, after.extras.length / 5];
        if ('weights' in this.plan) {
            const w = this.plan.weights;
            if (features.reduce((s, v, i) => s + v * w[i], 0) <= 0) return before;
            this.log.swapped = tick;
        } else this.log = { swapped: tick, x: features, before, after };
        return after;
    }
}

// Frozen observation clusters. Values were fitted to terminal outcomes on
// prior training trajectories. No labels or hidden opponent data are used.
type Center = { x: number[]; value: number; goal: boolean };
export type Discovery = { method: 'credit' | 'subgoal'; centers: Center[][] };

export function validateDiscovery(d: Discovery) {
    if (
        !['credit', 'subgoal'].includes(d.method) ||
        d.centers.length !== 2 ||
        d.centers.some(group => group.length !== 16 || group.some(c => c.x.length !== INPUT || !c.x.every(Number.isFinite) || !(c.value >= 0 && c.value <= 1) || typeof c.goal !== 'boolean'))
    )
        throw Error('Invalid discovered states');
}

function nearest(centers: Center[], frame: Frame) {
    let best = centers[0],
        min = Infinity;
    for (const c of centers) {
        let d = 0;
        for (let j = 0; j < INPUT; j++) d += (c.x[j] - frame.input[j]) ** 2;
        if (d < min) {
            min = d;
            best = c;
        }
    }
    return best;
}

export function advantages(d: Discovery, frames: Frame[], mode: number, score: number, baseline: number) {
    const centers = d.centers[mode];
    const gains = new Float64Array(frames.length);
    if (d.method === 'subgoal') {
        // A first visit credits earlier decisions only. Pay the remaining
        // outcome at the end, so the sum of redistributed rewards is unchanged.
        let attributed = 0;
        for (let t = 0; t < frames.length; t++) {
            const c = nearest(centers, frames[t]);
            if (c.goal && !attributed) attributed = Math.max(0, c.value - baseline);
            gains[t] = score - baseline - attributed;
        }
        return gains;
    }

    // TD(lambda), gamma = 1, terminal bootstrap = 0.
    let next = 0,
        gae = 0;
    for (let t = frames.length - 1; t >= 0; t--) {
        const value = nearest(centers, frames[t]).value;
        gae = (t === frames.length - 1 ? score : next) - value + 0.95 * gae;
        gains[t] = gae;
        next = value;
    }
    return gains;
}
