import { readFileSync, writeFileSync } from 'node:fs';
import { rng, stride, type Policy } from './actor';
import { episode } from './fast';
const [arm, path, output] = process.argv.slice(2);
if (!arm || !path || !output) throw Error('arm checkpoint output');
const first: Policy = JSON.parse(readFileSync(path, 'utf8'));
const scarce = process.argv[5] === 'scarce';
const seed = scarce ? 67849912 : 31207842,
    draw = rng(seed);
const normal = () => Math.sqrt(-2 * Math.log(1 - draw())) * Math.cos(2 * Math.PI * draw());
const rounds = scarce ? (arm === 'assisted' ? 24 : 16) : arm === 'assisted' ? 36 : 24;
const measure = (model: Policy, gen: number, n: number) => {
    let value = 0,
        consumed = 0,
        deaths = 0,
        secured = 0;
    for (let j = 0; j < n; j++) {
        const stream = arm === 'collective' ? j % 2 : 0;
        const r = episode(
            model,
            seed + gen * 91857 + j * 73381 + stream * 11000000,
            scarce ? (gen < 8 ? 1200 : 3100) : gen < 12 ? 2100 : 3300,
            scarce ? [3, 4, 3, 4, 1, 2][j % 6]! : j % 3,
            true,
            true,
        );
        value += r.score - (scarce && r.hp <= 0 ? 950 : 0);
        consumed += r.consumed;
        deaths += +(r.hp <= 0);
        secured += r.bank;
    }
    return { value: value / n, consumed, deaths, secured };
};
let parents = [first];
const history = [];
for (let gen = 0; gen < rounds; gen++) {
    const batch = Array.from({ length: 60 }, (_, i) => {
        const parent = parents[i % parents.length]!;
        const extra = parent.extra.slice();
        if (i >= parents.length) {
            const scale = 0.35 + draw() * (scarce && gen < 8 ? 7 : 3.5);
            const groups = 1 + Math.floor(draw() * 3);
            for (let j = 0; j < groups; j++) {
                const start = Math.floor(draw() * 8) * stride;
                for (let k = 0; k < stride; k++)
                    if (draw() < 0.65)
                        extra[start + k] = Math.max(-10, Math.min(10, extra[start + k]! + scale * normal()));
            }
        }
        const model = { ...parent, extra };
        return { model, ...measure(model, gen, 6) };
    }).sort((a, b) => b.value - a.value);
    parents = batch.slice(0, 8).map((r) => r.model);
    const { model, ...record } = batch[0]!;
    history.push(record);
    if (gen % 3 === 2) console.log(arm, gen, record);
}
const finalists = parents.map((model) => ({ model, ...measure(model, 100, 30) })).sort((a, b) => b.value - a.value);
writeFileSync(output + '/search.json', JSON.stringify({ seed, history, finalists }));
writeFileSync(output + '/final.json', JSON.stringify(finalists[0]!.model));
