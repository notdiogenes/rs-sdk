import { readFileSync, writeFileSync } from 'node:fs';
import { dimension, rng, type Policy } from './actor';
import { episode } from './fast';

const [arm, out, seedString, resume] = process.argv.slice(2);
if (!out || !arm || !['independent', 'collective', 'assisted'].includes(arm)) throw Error('Expected arm and output');
const seed = Number(seedString),
    draw = rng(seed);
const base = JSON.parse(readFileSync(import.meta.dir + '/../pilot/' + arm + '.json', 'utf8'));
const normal = () => Math.sqrt(-2 * Math.log(1 - draw())) * Math.cos(2 * Math.PI * draw());
let center: Policy = { ...base, extra: Array(dimension).fill(0) };
let parents = [center];
if (resume)
    parents = JSON.parse(readFileSync(resume + '/search.json', 'utf8')).finalists.map(
        (r: { model: Policy }) => r.model,
    );
const history = [];
const iterations = resume ? (arm === 'assisted' ? 36 : 24) : arm === 'assisted' ? 48 : 32;
const evaluate = (model: Policy, start: number, gen: number, n: number) => {
    let score = 0,
        secured = 0,
        earned = 0,
        used = 0,
        complete = 0;
    for (let j = 0; j < n; j++) {
        const band = (gen < 6 ? [0, 0, 1, 2] : [0, 1, 1, 2])[j % 4]!;
        const actor = arm === 'collective' ? Math.floor(j / 4) % 2 : 0;
        const r = episode(
            model,
            start + actor * 17000000 + j * 38171,
            resume ? (gen < 10 ? 1450 : 2450) : gen < 6 ? 160 : gen < 16 ? 360 : 740,
            band,
            !!resume,
        );
        score += r.score;
        secured += r.bank;
        earned += r.earned;
        used += r.consumed;
        if (r.bank > 0 && r.earned > 0) complete++;
    }
    return { score: score / n, secured, earned, used, complete };
};
for (let gen = 0; gen < iterations; gen++) {
    const start = seed + gen * 193697;
    const pool = Array.from({ length: 52 }, (_, i) => {
        const p = parents[i % parents.length]!;
        const sigma =
            i < parents.length ? 0 : gen === 0 && !resume ? 2.2 : (0.25 + 1.3 * draw()) * (gen < 12 ? 1 : 0.6);
        const extra = p.extra.map((v) =>
            Math.max(-9, Math.min(9, v + (draw() < (gen === 0 ? 1 : 0.4) ? sigma * normal() : 0))),
        );
        const model = { ...base, extra };
        return { model, ...evaluate(model, start, gen, 8) };
    }).sort((a, b) => b.score - a.score);
    parents = pool.slice(0, 7).map((r) => r.model);
    const { model, ...stats } = pool[0]!;
    center = model;
    history.push({ gen, ...stats });
    if (gen % 4 === 3) console.log(arm, gen, stats);
}
const finalists = parents
    .map((model) => ({ model, ...evaluate(model, seed + 410000000, iterations, 32) }))
    .sort((a, b) => b.score - a.score);
writeFileSync(out + '/search.json', JSON.stringify({ arm, seed, history, finalists }));
writeFileSync(out + '/start.json', JSON.stringify(finalists[0]!.model));
