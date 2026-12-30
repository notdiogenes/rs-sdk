import { readFileSync, writeFileSync } from 'node:fs';
import { rng, type Policy } from '../leg2/actor';
import { episode } from '../leg2/fast';
import { explain as probes, development } from './explain';
import { width } from './pending';
import { kinds } from '../policy';
const out = process.argv[2]!;
const original: Policy = JSON.parse(readFileSync(import.meta.dir + '/../leg2/results/independent.json', 'utf8'));
const seed = 72491610,
    draw = rng(seed);
const normal = () => Math.sqrt(-2 * Math.log(1 - draw())) * Math.cos(2 * Math.PI * draw());
const base = { ...original, memory: Array<number>(width * kinds.length).fill(0) };
type Model = typeof base;
function mutate(parent: Model, gen: number): Model {
    const memory = parent.memory.slice(),
        extra = parent.extra.slice();
    const sigma = (0.3 + draw() * 3) * (gen >= 24 ? 0.55 : 1);
    const perturb = (v: number) => Math.max(-10, Math.min(10, v + sigma * normal()));
    for (let j = 0; j < memory.length; j++) if (draw() < 0.25) memory[j] = perturb(memory[j]!);
    if (gen >= 6) {
        const k = Math.floor(draw() * kinds.length);
        for (let j = k * 12; j < (k + 1) * 12; j++) if (draw() < 0.4) extra[j] = perturb(extra[j]!);
    }
    return { ...parent, extra, memory };
}
function evaluate(m: Model, gen: number, n: number) {
    let score = 0,
        secured = 0,
        consumed = 0,
        deaths = 0,
        withdrawn = 0;
    for (let j = 0; j < n; j++) {
        const r = episode(
            m,
            seed + gen * 117679 + 3217 * j,
            gen < 10 ? 1600 : gen < 24 ? 2500 : 3500,
            [1, 3, 4, 2, 0, 1, 4, 1][j % 8]!,
            true,
            true,
            { maxLag: 3 },
        );
        score += r.score - (r.hp <= 0 ? 950 : 0);
        secured += r.bank;
        consumed += r.consumed;
        deaths += +(r.hp <= 0);
        withdrawn += r.withdrawn;
    }
    return { score: score / n, secured, consumed, deaths, withdrawn };
}
let parents = [base];
function record(label: string, m: Model, stats: unknown) {
    const events = development(m);
    writeFileSync(out + '/' + label + '.json', JSON.stringify({ model: m, stats, events }));
    console.log(label, JSON.stringify(stats), JSON.stringify(events.slice(0, 6)), JSON.stringify(probes(m)));
}
record('initial', base, null);
for (let gen = 0; gen < 36; gen++) {
    const batch = Array.from({ length: 44 }, (_, i) => {
        const p = parents[i % parents.length]!;
        const m = i < parents.length ? p : mutate(p, gen);
        return { m, ...evaluate(m, gen, 8) };
    }).sort((a, b) => b.score - a.score);
    parents = batch.slice(0, 7).map((v) => v.m);
    if (gen % 3 === 2) {
        const { m, ...stats } = batch[0]!;
        record('gen' + (gen + 1), m, stats);
    }
}
const finalists = parents.map((m) => ({ m, ...evaluate(m, 100, 48) })).sort((a, b) => b.score - a.score);
const { m, ...stats } = finalists[0]!;
record('winner', m, stats);
writeFileSync(out + '/final.json', JSON.stringify(m));
