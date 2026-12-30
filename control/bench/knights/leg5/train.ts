import { readFileSync, writeFileSync } from 'node:fs';
import { rng, type Policy, type Option, type Obs } from '../leg2/actor';
import { episode } from '../leg2/fast';
import { historyWidth } from './history';
import { kinds } from '../policy';

const root = import.meta.dir + '/../leg4/results/';
const initial: Policy = JSON.parse(readFileSync(root + 'interface.json', 'utf8'));
export const start = { ...initial, history: Array<number>(kinds.length * historyWidth).fill(0) };
type Model = typeof start;
export const price = 390;

export function schedule(gen: number, count: number) {
    const cases = [];
    for (let j = 0; j < count; j++) {
        const seed = 521091266 + gen * 100093 + j * 883;
        const draw = rng(seed ^ 0x79247230);
        const horizon = 5500 + Math.floor(draw() * 6001);
        const cutoff = draw() < 0.6 ? Math.floor(horizon * (0.15 + 0.85 * draw())) : horizon;
        const band = [5, 1, 4, 5, 0, 1, 3, 1][j % 8]!;
        cases.push({ seed, horizon, cutoff, band });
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
    for (const { seed, cutoff, band } of cases) {
        const r = episode(m, seed, cutoff, band, true, true, { maxLag: 3, modalLag: 3, progress: true });
        idle += r.idle!;
        longest = Math.max(longest, r.longest!);
        gross += r.earned;
        bank += r.bank - r.loot!;
        units += r.consumed + (r.initial! - Math.max(0, r.hp)) / 20;
        deaths += +(r.hp <= 0);
        ticks += cutoff;
    }
    // Shared objective based on outcomes. There are no labels for actions or routes.
    const value = ((0.35 * gross + 0.65 * bank - price * units - 50000 * deaths - 20 * idle) * 9000) / ticks;
    return { value, bank, gross, units, deaths, ticks, idle, longest };
}

export function development(model: Policy) {
    return [5, 1].map((band) => {
        const orders: unknown[] = [],
            changed: unknown[] = [];
        let switches = 0;
        const trace = (
            tick: number,
            s: Obs,
            a: Option,
            span: number,
            _hidden?: Option,
            _ui?: Option,
            withoutHistory?: Option,
        ) => {
            const event = { tick, hp: s.hp, food: s.food, gp: s.gp, open: s.bank, a, span, withoutHistory };
            if (s.bank && orders.length < 10) orders.push(event);
            if (withoutHistory && JSON.stringify(a) !== JSON.stringify(withoutHistory)) {
                if (changed.length < 6) changed.push(event);
                switches++;
            }
        };
        const result = episode(model, 683197220 + band, band === 5 ? 2200 : 7200, band, true, true, {
            maxLag: 3,
            modalLag: 3,
            progress: true,
            trace,
        });
        return { band, result, switches, orders, changed };
    });
}
if (import.meta.main) {
    const work = process.argv[2]!;
    const draw = rng(7453883);
    const normal = () => Math.sqrt(-2 * Math.log(1 - draw())) * Math.cos(2 * Math.PI * draw());
    function mutate(parent: Model, gen: number) {
        const history = parent.history.slice(),
            ui = parent.ui!.slice(),
            memory = parent.memory!.slice(),
            extra = parent.extra.slice();
        const scale = (0.25 + 3 * draw()) * (gen >= 24 ? 0.55 : 1);
        const perturb = (v: number) => Math.max(-10, Math.min(10, v + scale * normal()));
        for (let j = 0; j < history.length; j++) if (draw() < 0.15) history[j] = perturb(history[j]!);
        if (gen >= 4) {
            for (let j = 0; j < ui.length; j++) if (draw() < 0.15) ui[j] = perturb(ui[j]!);
            for (let j = 0; j < memory.length; j++) if (draw() < 0.1) memory[j] = perturb(memory[j]!);
            const family = Math.floor(draw() * kinds.length);
            for (let k = family * 12; k < (family + 1) * 12; k++) if (draw() < 0.5) extra[k] = perturb(extra[k]!);
        }
        return { ...parent, extra, memory, ui, history };
    }

    let parents = [start];
    function record(name: string, m: Model, metrics: unknown) {
        const trace = development(m);
        writeFileSync(work + '/' + name + '.json', JSON.stringify({ m, metrics, trace }));
        console.log(name, JSON.stringify(metrics), JSON.stringify(trace));
    }
    record('initial', start, null);
    for (let g = 0; g < 36; g++) {
        const cases = schedule(g, 8);
        const batch = Array.from({ length: 32 }, (_, i) => {
            const parent = parents[i % parents.length]!;
            const m = i < parents.length ? parent : mutate(parent, g);
            return { m, metrics: evaluate(m, cases) };
        }).sort((a, b) => b.metrics.value - a.metrics.value);
        parents = batch.slice(0, 6).map((r) => r.m);
        if (g % 3 === 2) record('g' + (g + 1), batch[0]!.m, batch[0]!.metrics);
    }
    const finals = parents
        .map((m) => ({ m, metrics: evaluate(m, schedule(100, 48)) }))
        .sort((a, b) => b.metrics.value - a.metrics.value);
    record('winner', finals[0]!.m, finals[0]!.metrics);
    writeFileSync(work + '/final.json', JSON.stringify(finals[0]!.m));
}
