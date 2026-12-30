import type { Option } from '../leg2/actor';

// Count ticks since the last new high observable to the actor. The closed
// bank is never inspected. Delayed transfers may temporarily skew this estimate.
export class VisibleProgress {
    private peak = -Infinity;
    private last = 0;
    private balance = 0;
    observe(tick: number, held: number, visibleBank?: number) {
        if (visibleBank !== undefined) this.balance = visibleBank;
        const total = held + this.balance;
        if (total > this.peak) {
            this.peak = total;
            this.last = tick;
        }
        return tick - this.last;
    }
}

export const elapsedWidth = 3;
export function elapsedScore(w: number[], k: number, t: number) {
    const j = k * elapsedWidth;
    return w[j]! * Math.tanh(t / 20) + w[j + 1]! * Math.tanh(t / 120) + w[j + 2]! * Math.log1p(t / 240);
}

// Five booth coordinates from the prior native logs. Vary coverage
// independently of the market RNG. Keep at least one booth per bank.
export function district(draw: () => number) {
    const options: Option[] = [];
    for (const group of [
        [
            [2656, 3283],
            [2656, 3286],
        ],
        [
            [2615, 3331],
            [2618, 3331],
            [2619, 3331],
        ],
    ] as const) {
        const keep = group[Math.floor(draw() * group.length)]!;
        for (const [x, z] of group) {
            if ((x !== keep[0] || z !== keep[1]) && draw() < 0.25) continue;
            for (const op of [1, 2]) options.push({ kind: 'open', id: 2213, op, x, z });
        }
    }
    return options;
}

// Native success messages carry game ticks and survive bank snapshot lag.
export function sinceEarning(tick: number, start: number, lastWin: number) {
    return Math.max(0, tick - Math.max(start, lastWin));
}
