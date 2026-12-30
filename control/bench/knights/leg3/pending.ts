import type { Option } from '../leg2/actor';

// Estimates from own submissions and observed inventory only. A change can
// acknowledge several commands. An unconfirmed request expires after eight ticks.
export const width = 10;
type Request = { tick: number; kind: number; units: number };
export class Pending {
    requests: Request[] = [];
    private food?: number;
    private gp?: number;
    sent(a: Option, tick: number) {
        const kind =
            a.kind === 'eat'
                ? 0
                : a.kind === 'deposit'
                  ? a.id === 995
                      ? 1
                      : 2
                  : a.kind === 'withdraw'
                    ? a.id === 995
                        ? 3
                        : 4
                    : -1;
        if (kind < 0) return;
        this.requests.push({ tick, kind, units: a.amount ?? 1 });
    }
    observe(tick: number, food: number, gp: number) {
        const df = food - (this.food ?? food),
            dg = gp - (this.gp ?? gp);
        this.food = food;
        this.gp = gp;
        if (!this.requests.length) return undefined;
        const change = [-df, -dg, -df, dg, df];
        const features = Array<number>(width).fill(0);
        this.requests = this.requests.filter(({ tick: start, kind, units }) => {
            const age = tick - start;
            if (age > 8) return false;
            if (change[kind]! > 0) {
                change[kind] = Math.max(0, change[kind]! - (units === -1 ? Infinity : units));
                if (kind === 0 || kind === 2) change[2 - kind] = change[kind]!;
                return false;
            }
            features[kind] = features[kind]! + 1;
            features[5 + kind] = Math.max(features[5 + kind]!, age / 8);
            return true;
        });
        return this.requests.length ? features : undefined;
    }
}

export type Stock = { food: number; gp: number; bank: number; supply: number };
// Dates are measured from submission. Lag 0 gives next-tick visibility.
// Preserve event order even if a later event draws a shorter delay.
export class Feed {
    queue: { due: number; value: Stock }[] = [];
    constructor(
        public visible: Stock,
        private draw: () => number,
        private maxLag = 3,
    ) {}
    submit(tick: number, value: Stock) {
        const due = tick + 1 + Math.floor(this.draw() * (1 + this.maxLag));
        this.queue.push({ due: Math.max(due, this.queue.at(-1)?.due ?? 0), value });
    }
    read(tick: number) {
        while (this.queue.length && this.queue[0]!.due <= tick) this.visible = this.queue.shift()!.value;
        return this.visible;
    }
}
