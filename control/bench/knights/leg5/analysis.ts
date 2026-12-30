import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { visit } from './visit';
import { episode } from '../leg2/fast';
import { type Policy, type Option } from '../leg2/actor';
import { development, evaluate, schedule, start, price } from './train';

const dir = process.argv[2]!;
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const published = process.argv.includes('--verify');
const leaders: Record<string, Policy> = published
    ? JSON.parse(gunzipSync(readFileSync(dir + '/leaders.json.gz')).toString())
    : {};
const timeline = published ? read(dir + '/timeline.json') : {};
const all = [];
for (const name of ['initial', ...Array.from({ length: 12 }, (_, i) => 'g' + 3 * (i + 1)), 'winner']) {
    const { m, trace, metrics } = published
        ? { m: leaders[name]!, ...timeline[name] }
        : read(dir + '/' + name + '.json');
    const actual = development(m);
    assert.deepEqual(JSON.parse(JSON.stringify(actual)), trace);
    if (name !== 'initial') {
        const cases = name === 'winner' ? schedule(100, 48) : schedule(Number(name.slice(1)) - 1, 8);
        assert.deepEqual(evaluate(m, cases), metrics);
    }
    all.push({ name, tests: actual.map(({ band, result, switches }) => ({ band, result, switches })) });
}
const winner: Policy = published ? leaders.winner! : read(dir + '/final.json');
const models = {
    pending: read(import.meta.dir + '/../leg3/results/pending.json') as Policy,
    interface: { ...start, history: undefined },
    history: winner,
    hidden: { ...winner, history: undefined },
};
const samples = [],
    visits = [];
for (const [name, m] of Object.entries(models)) {
    for (const lag of [0, 1, 2, 3])
        for (let j = 0; j < 128; j++) {
            const seed = 761250000 + j;
            visits.push({ name, seed, lag, ...visit(m, lag, seed) });
        }
    for (const band of [5, 1])
        for (let j = 0; j < 48; j++) {
            const seed = 752320000 + band * 1000 + j;
            const ticks = 5000 + ((j * 1931) % 7001);
            const r = episode(m, seed, ticks, band, true, true, { progress: true, maxLag: 3, modalLag: 3 });
            const units = r.consumed + (r.initial! - Math.max(0, r.hp)) / 20;
            samples.push({
                seed,
                ticks,
                band,
                name,
                bank: r.bank - r.loot!,
                gross: r.earned,
                units,
                net: r.earned - price * units,
                idle: r.idle!,
                longest: r.longest!,
                death: r.hp <= 0,
            });
        }
}
const stalls = [];
for (const s of samples) {
    if (s.name !== 'history' || s.longest < 600) continue;
    const events: {
        t: number;
        x: number;
        z: number;
        hp: number;
        food: number;
        open: boolean;
        a: Option;
        alt?: Option;
    }[] = [];
    const result = episode(winner, s.seed, s.ticks, s.band, true, true, {
        gapStart: true,
        progress: true,
        maxLag: 3,
        modalLag: 3,
        trace(t, o, a, _span, _pending, _ui, alt) {
            events.push({ t, x: o.x, z: o.z, hp: o.hp, food: o.food, open: o.bank, a, alt });
        },
    });
    assert.equal(result.longest, s.longest);
    assert.equal(result.earned, s.gross);
    const startTick = result.gapStart!;
    const gap = events.filter((e) => e.t >= startTick && e.t < startTick + s.longest);
    const counts: Record<string, number> = {};
    for (const e of gap) counts[e.a.kind] = (counts[e.a.kind] ?? 0) + 1;
    const walks = gap.filter((e) => e.a.kind === 'walk');
    stalls.push({
        seed: s.seed,
        startTick,
        length: s.longest,
        counts,
        open: gap.filter((e) => e.open).length,
        targets: [...new Set(walks.map((e) => [e.a.x, e.a.z].join(',')))],
        changes: gap.filter((e) => e.alt && JSON.stringify(e.a) !== JSON.stringify(e.alt)).length,
        tail: gap.slice(-6),
    });
}
const training = Array.from({ length: 36 }, (_, g) => schedule(g, 8)).flat();
const report = { training, selection: schedule(100, 48), all, samples, visits, stalls };
if (published) {
    assert.deepEqual(
        JSON.parse(JSON.stringify(report)),
        JSON.parse(gunzipSync(readFileSync(dir + '/analysis.json.gz')).toString()),
    );
    console.log('Verified leaders, development traces, selection and stress runs.');
} else writeFileSync(dir + '/analysis.json', JSON.stringify(report));
