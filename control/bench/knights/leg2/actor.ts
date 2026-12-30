import { elapsedScore } from '../leg7/observations';
import { spatialScore, quantityScore, type Step } from '../leg6/features';
import { kinds, type Model, choices } from '../policy';
export type Option = ReturnType<typeof choices>[number];
export type Obs = {
    x: number;
    z: number;
    hp: number;
    food: number;
    gp: number;
    bank: boolean;
    stun: boolean;
    pending?: number[];
    ui?: number[];
    history?: number[];
    elapsed?: number;
};
export type Policy = Model & {
    clock?: number[];
    booth?: number[];
    target?: number[];
    spatial?: number[];
    quantity?: number[];
    extra: number[];
    memory?: number[];
    ui?: number[];
    history?: number[];
};
export const stride = 12;
export const dimension = stride * kinds.length + 20;
export function rng(seed: number) {
    return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
export class Agent {
    // Optional diagnostic on shadow actors. Captures scores before sampling noise.
    inspect?: (option: Option, score: number) => void;
    past: Step[] = [];
    prev?: Option;
    last?: Obs;
    trace = new Float64Array(dimension);
    constructor(
        public m: Policy,
        readonly online = false,
    ) {}
    learn(reward: number, dt: number) {
        for (let j = 0; j < dimension; j++) {
            const step = 0.0002 * reward * this.trace[j]!;
            this.m.extra[j] = Math.max(-9, Math.min(9, this.m.extra[j]! + Math.max(-0.01, Math.min(0.01, step))));
            this.trace[j] = this.trace[j]! * Math.pow(0.96, dt);
        }
        this.m.updates++;
    }
    choose(s: Obs, opts: Option[], rand: () => number, noise = 0) {
        const x = s.x,
            z = s.z,
            food = s.food,
            gp = s.gp;
        const p = this.m.weights,
            e = this.m.extra;
        const present = opts.some((a) => a.kind === 'pick'),
            booth = opts.some((a) => a.kind === 'open');
        const context = [
            1,
            s.hp / 99,
            food / 28,
            +!!food,
            Math.tanh(gp / 10000),
            +!!gp,
            +s.bank,
            +present,
            +booth,
            (x - 2660) / 30,
            (z - 3298) / 30,
            +(!!this.last && (this.last.x !== x || this.last.z !== z)),
            +s.stun,
        ];
        const stock = [
            1,
            (s.hp - 55) / 45,
            Math.tanh(food / 4),
            +!!food,
            Math.tanh(gp / 2500),
            +!!gp,
            +present,
            +s.bank,
        ];
        const terms: { a: Option; d: number; v: number }[] = [];
        const bases = Array<number>(8);
        let best = -Infinity,
            selected = opts[0]!,
            span = 1,
            walk = 0;
        for (const a of opts) {
            const k = kinds.indexOf(a.kind),
                b = 25 * k,
                d = stride * k;
            if (bases[k] === undefined) {
                let v = 0;
                for (let j = 0; j < context.length; j++) v += p[b + j]! * context[j]!;
                for (let j = 0; j < stock.length; j++) v += e[d + j]! * stock[j]!;
                if (s.pending && this.m.memory)
                    for (let j = 0; j < s.pending.length; j++)
                        v += this.m.memory[k * s.pending.length + j]! * s.pending[j]!;
                if (s.ui && this.m.ui) for (let j = 0; j < 4; j++) v += this.m.ui[4 * k + j]! * s.ui[j]!;
                if (s.history && this.m.history)
                    for (let j = 0; j < s.history.length; j++)
                        v += this.m.history[k * s.history.length + j]! * s.history[j]!;
                if (this.m.clock && s.elapsed !== undefined) v += elapsedScore(this.m.clock, k, s.elapsed);
                bases[k] = v;
            }
            const dx = (a.x ?? x) - x,
                dz = (a.z ?? z) - z;
            const dist = Math.min(1, Math.max(Math.abs(dx), Math.abs(dz)) / 20);
            const repeat = this.prev?.kind === a.kind;
            let v =
                bases[k]! +
                p[b + 13]! * +repeat +
                (p[b + 14]! * dx) / 32 +
                (p[b + 15]! * dz) / 32 +
                (p[b + 16]! + e[d + 8]!) * dist +
                p[b + 17]! * Math.tanh(((a.x ?? x) - 2660) / 12) +
                p[b + 18]! * Math.tanh(((a.z ?? z) - 3298) / 12) +
                p[b + 19]! * +(a.id === 995) +
                p[b + 20]! * +(a.id === 385) +
                p[b + 21]! * +(a.amount === -1) +
                (p[b + 22]! * (a.amount ?? 0)) / 10 +
                p[b + 23]! * +(repeat && this.prev?.id === a.id) +
                (p[b + 24]! * (a.op ?? 0)) / 2;
            if (a.kind === 'walk') {
                v += e[8 * stride + walk++]!;
                if (this.m.spatial) v += spatialScore(this.m.spatial, this.past, x, z, a.x!, a.z!);
            }
            if (a.kind === 'open' && this.m.booth) v += spatialScore(this.m.booth, this.past, x, z, a.x!, a.z!);
            if (a.kind === 'pick' && this.m.target) v += spatialScore(this.m.target, this.past, x, z, a.x!, a.z!);
            if (a.kind === 'withdraw' && this.m.quantity) v += quantityScore(this.m.quantity, s, a);
            if (a.amount !== undefined)
                v += e[d + 9]! * (a.id === 995 ? 1 : -1) + e[d + 10]! * (a.amount === -1 ? 1 : a.amount / 20);
            else v += e[d + 9]! * ((a.op ?? 0) - 1.5) + e[d + 10]! * +repeat;
            this.inspect?.(a, v);
            if (this.online) terms.push({ a, d, v });
            if (noise) v -= noise * Math.log(-Math.log(Math.max(1e-10, rand())));
            if (v > best) {
                best = v;
                selected = a;
                span = 2 ** Math.max(0, Math.min(4, Math.round(e[d + 11]!)));
            }
        }
        // Exact score gradient for the eight state coefficients of each command family.
        if (this.online) {
            if (!noise) throw Error('Online sampling needs positive temperature');
            const max = Math.max(...terms.map((r) => r.v));
            const total = terms.reduce((sum, r) => sum + Math.exp((r.v - max) / noise), 0);
            for (const { a, d, v } of terms) {
                const delta = (+(a === selected) - Math.exp((v - max) / noise) / total) / noise;
                for (let j = 0; j < stock.length; j++) this.trace[d + j] = this.trace[d + j]! + stock[j]! * delta;
            }
        }
        if (this.m.spatial || this.m.booth || this.m.target) {
            this.past.push({ x, z, tx: selected.x, tz: selected.z });
            if (this.past.length > 8) this.past.shift();
        }
        this.prev = selected;
        this.last = s;
        return { a: selected, span };
    }
}
