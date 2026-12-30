import { readFileSync, writeFileSync } from 'node:fs';
import { rng, type Policy, type Option, type Obs } from '../leg2/actor';
import { episode } from '../leg2/fast';
import { spatialWidth } from '../leg6/features';
import { elapsedWidth } from './observations';
import { kinds } from '../policy';

const root = import.meta.dir + '/../leg6/results/';
const initial: Policy = JSON.parse(readFileSync(root + 'spatial.json', 'utf8'));
export const start = {
    ...initial,
    booth: Array<number>(spatialWidth).fill(0),
    target: Array<number>(spatialWidth).fill(0),
    clock: Array<number>(elapsedWidth * kinds.length).fill(0),
};
type Model = typeof start;
export const price = 390;

export function schedule(gen: number, count: number) {
    const cases = [];
    for (let j = 0; j < count; j++) {
        const seed = 1088302205 + gen * 100093 + j * 883;
        const draw = rng(seed ^ 0x79247230);
        const horizon = (gen === 100 ? 18000 : 12000) + Math.floor(draw() * 10001);
        const cutoff = gen !== 100 && draw() < 0.25 ? Math.floor(horizon * (0.4 + 0.6 * draw())) : horizon;
        const band = [6, 1, 7, 5, 0, 1, 3, 1][j % 8]!;
        const food = Math.floor(draw() * 13);
        cases.push({ seed, horizon, cutoff, band, food });
    }
    return cases;
}
export function evaluate(m: Policy, cases: ReturnType<typeof schedule>) {
    let idle = 0,
        longest = 0;
    let bank = 0,
        gross = 0,
        units = 0,
        deaths = 0,
        ticks = 0;
    for (const { seed, cutoff, band, food } of cases) {
        const r = episode(m, seed, cutoff, band, true, true, {
            initialFood: food,
            district: true,
            maxLag: 3,
            modalLag: 3,
            progress: true,
        });
        idle += r.idle!;
        longest = Math.max(longest, r.longest!);
        gross += r.earned;
        bank += r.bank - r.loot!;
        units += r.consumed + (r.initial! - Math.max(0, r.hp)) / 20;
        deaths += +(r.hp <= 0);
        ticks += cutoff;
    }
    // Shared objective based on outcomes. There are no labels for actions or routes.
    const value = ((0.85 * gross + 0.15 * bank - price * units - 50000 * deaths - 20 * idle) * 9000) / ticks;
    return { value, bank, gross, units, deaths, ticks, idle, longest };
}

export const probes = [
    { seed: 824112790, band: 3, ticks: 19737, food: 11, district: false },
    { seed: 1009423181, band: 6, ticks: 10000, food: 0, district: true },
    { seed: 1009423199, band: 1, ticks: 15000, food: 8, district: true },
];
export function development(m: Policy) {
    return probes.map(({ seed, band, ticks, food, district }) => {
        const first: unknown[] = [],
            changes: unknown[] = [],
            exits: unknown[] = [],
            tail: unknown[] = [];
        let last = band === 3,
            run = 0,
            prior = '',
            destination = 0,
            clock = 0;
        const longest: Record<string, number> = {};
        const trace = (
            t: number,
            s: Obs,
            a: Option,
            span: number,
            _i?: Option,
            _u?: Option,
            _h?: Option,
            _w?: Option,
            _q?: Option,
            withoutDestinations?: Option,
            withoutClock?: Option,
        ) => {
            const row = {
                t,
                x: s.x,
                z: s.z,
                hp: s.hp,
                food: s.food,
                gp: s.gp,
                bank: s.bank,
                elapsed: s.elapsed,
                a,
                span,
            };
            run = a.kind === prior ? run + 1 : 1;
            prior = a.kind;
            longest[prior] = Math.max(longest[prior] ?? 0, run);
            if (first.length < 8) first.push(row);
            if (tail.length === 3) tail.shift();
            tail.push(row);
            if (withoutDestinations && JSON.stringify(a) !== JSON.stringify(withoutDestinations)) {
                if (destination++ < 5) changes.push({ ...row, withoutDestinations });
            }
            if (withoutClock && JSON.stringify(a) !== JSON.stringify(withoutClock)) {
                if (clock++ < 5) changes.push({ ...row, withoutClock });
            }
        };

        const result = episode(m, seed, ticks, band, true, true, {
            initialFood: food,
            district,
            maxLag: 3,
            modalLag: 3,
            progress: true,
            trace,
            ledger(tick, open, pack, held, bank) {
                if (last && !open) exits.push({ tick, pack, held, bank });
                last = open;
            },
        });
        return { seed, result, longest, first, tail, exits, destination, clock, changes };
    });
}

type Cases = ReturnType<typeof schedule>;
type Job = { m: Model; cases: Cases };
type Metrics = ReturnType<typeof evaluate>;
if (!Bun.isMainThread) {
    self.onmessage = ({ data }: { data: Job[] }) => self.postMessage(data.map((j) => evaluate(j.m, j.cases)));
} else if (import.meta.main) {
    const work = process.argv[2]!;
    const workers = Array.from({ length: 4 }, () => new Worker(import.meta.path));
    async function rank(batch: Model[], cases: Cases) {
        const n = Math.ceil(batch.length / workers.length);
        const metrics = (
            await Promise.all(
                workers.map(
                    (w, i) =>
                        new Promise<Metrics[]>((resolve, reject) => {
                            w.onmessage = ({ data }) => resolve(data);
                            w.onerror = reject;
                            w.postMessage(batch.slice(i * n, (i + 1) * n).map((m) => ({ m, cases })));
                        }),
                ),
            )
        ).flat();
        return batch.map((m, i) => ({ m, metrics: metrics[i]! })).sort((a, b) => b.metrics.value - a.metrics.value);
    }
    const draw = rng(7968162);
    const normal = () => Math.sqrt(-2 * Math.log(1 - draw())) * Math.cos(2 * Math.PI * draw());
    function mutate(parent: Model, g: number) {
        const scale = (0.15 + 1.8 * draw()) * (g >= 24 ? 0.55 : 1);
        const pert = (v: number) => Math.min(10, Math.max(-10, v + scale * normal()));
        const change = (w: number[], p: number) => w.map((v) => (draw() < p ? pert(v) : v));
        const booth = change(parent.booth, 0.28),
            target = change(parent.target, 0.18),
            clock = change(parent.clock, 0.18);
        if (g < 6) return { ...parent, booth, target, clock };
        const spatial = change(parent.spatial!, 0.1),
            quantity = change(parent.quantity!, 0.05);
        const extra = parent.extra.slice();
        const f = Math.floor(draw() * kinds.length);
        for (let k = f * 12; k < (f + 1) * 12; k++) if (draw() < 0.35) extra[k] = pert(extra[k]!);

        return {
            ...parent,
            booth,
            target,
            clock,
            spatial,
            quantity,
            extra,
            history: change(parent.history!, 0.05),
            memory: change(parent.memory!, 0.04),
            ui: change(parent.ui!, 0.05),
        };
    }
    let parents = [start];
    function record(name: string, m: Model, metrics: Metrics | null) {
        const trace = development(m);
        writeFileSync(work + '/' + name + '.json', JSON.stringify({ m, metrics, trace }));
        console.log(name, JSON.stringify(metrics), JSON.stringify(trace));
    }
    record('initial', start, null);
    for (let g = 0; g < 36; g++) {
        const batch = await rank(
            Array.from({ length: 32 }, (_, i) =>
                i < parents.length ? parents[i]! : mutate(parents[i % parents.length]!, g),
            ),
            schedule(g, 8),
        );
        parents = batch.slice(0, 6).map((v) => v.m);
        if (g % 3 === 2) record('g' + (g + 1), batch[0]!.m, batch[0]!.metrics);
    }
    const finals = await rank(parents, schedule(100, 48));
    writeFileSync(work + '/finalists.json', JSON.stringify(finals));
    record('winner', finals[0]!.m, finals[0]!.metrics);
    writeFileSync(work + '/final.json', JSON.stringify(finals[0]!.m));
    for (const w of workers) w.terminate();
}
