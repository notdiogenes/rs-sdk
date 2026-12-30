import { kinds } from '../policy';
import type { Option } from '../leg2/actor';

// Last eight submitted orders and the direction of visible changes since each.
export const historyWidth = kinds.length + 4;
export class History {
    private window: { kind: number; df: number; dg: number }[] = [];
    private totals = Array<number>(historyWidth).fill(0);
    private food?: number;
    private gp?: number;
    private add(k: number, amount: number) {
        this.totals[k] = this.totals[k]! + amount / 4;
    }
    private apply(r: { kind: number; df: number; dg: number }, sign: number) {
        this.add(r.kind, sign);
        if (r.df) this.add(kinds.length + (r.df > 0 ? 0 : 1), sign);
        if (r.dg) this.add(kinds.length + (r.dg > 0 ? 2 : 3), sign);
    }
    observe(food: number, gp: number) {
        const last = this.window.at(-1);
        if (last) {
            this.apply(last, -1);
            last.df = food - this.food!;
            last.dg = gp - this.gp!;
            this.apply(last, 1);
        }
        this.food = food;
        this.gp = gp;
        return last ? this.totals.slice() : undefined;
    }
    sent(a: Option) {
        if (this.window.length === 8) this.apply(this.window.shift()!, -1);
        const r = { kind: kinds.indexOf(a.kind), df: 0, dg: 0 };
        this.window.push(r);
        this.apply(r, 1);
    }
}

export class Progress {
    high: number;
    last = 0;
    idle = 0;
    longest = 0;
    gapStart = 0;
    constructor(initial: number) {
        this.high = initial;
    }
    observe(tick: number, total: number) {
        const gap = tick - this.last;
        if (gap > this.longest) this.gapStart = this.last;
        this.longest = Math.max(this.longest, gap);
        if (total > this.high) {
            this.idle += Math.max(0, gap - 120);
            this.high = total;
            this.last = tick;
        }
    }
    excess(end: number) {
        return this.idle + Math.max(0, end - this.last - 120);
    }
}
