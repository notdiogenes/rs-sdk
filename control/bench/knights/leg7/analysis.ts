import { probe } from './probe';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { episode } from '../leg2/fast';
import { type Policy } from '../leg2/actor';
import { development, evaluate, schedule, start, price } from './train';

const dir = process.argv[2]!;
const published = process.argv.includes('--verify');
const read = (file: string) => JSON.parse(readFileSync(dir + '/' + file, 'utf8'));
const unzip = (file: string) => JSON.parse(gunzipSync(readFileSync(dir + '/' + file + '.json.gz')).toString());
const plain = (v: unknown) => JSON.parse(JSON.stringify(v));
const leaders: Record<string, Policy> = published ? unzip('leaders') : {};
const timeline = published ? read('timeline.json') : {};

function rollout(m: Policy, seed: number, band: number, ticks: number, initialFood: number) {
    let prior = '',
        run = 0;
    const longest: Record<string, number> = {};
    const r = episode(m, seed, ticks, band, true, true, {
        initialFood,
        district: true,
        progress: true,
        maxLag: 3,
        modalLag: 3,
        ledger(_t, _open, _food, _held, _bank, a) {
            run = a.kind === prior ? run + 1 : 1;
            prior = a.kind;
            longest[prior] = Math.max(longest[prior] ?? 0, run);
        },
    });
    const units = r.consumed + (r.initial! - Math.max(0, r.hp)) / 20;
    return {
        seed,
        band,
        ticks,
        initialFood,
        startingHP: r.initial,
        longestRun: longest,
        gross: r.earned,
        bank: r.bank - r.loot!,
        units,
        net: r.earned - price * units,
        death: r.hp <= 0,
        idle: r.idle,
        longest: r.longest,
    };
}
const checkpoints = [];
for (const name of ['initial', ...Array.from({ length: 12 }, (_, i) => 'g' + 3 * (i + 1)), 'winner']) {
    const { m, metrics, trace } = published ? { m: leaders[name]!, ...timeline[name] } : read(name + '.json');
    const actual = development(m);
    assert.deepEqual(plain(actual), trace);
    if (name !== 'initial')
        assert.deepEqual(
            evaluate(m, name === 'winner' ? schedule(100, 48) : schedule(+name.slice(1) - 1, 8)),
            metrics,
        );

    checkpoints.push({ name, tests: actual.map((t) => ({ seed: t.seed, result: t.result, longest: t.longest })) });
}
const winner: Policy = published ? read('progress.json') : read('final.json');
const finalists: { m: Policy; metrics: ReturnType<typeof evaluate> }[] = published
    ? unzip('finalists')
    : read('finalists.json');
assert.equal(finalists.length, 6);
for (const [i, f] of finalists.entries()) {
    assert.deepEqual(evaluate(f.m, schedule(100, 48)), f.metrics);
    if (i) assert.ok(f.metrics.value <= finalists[i - 1]!.metrics.value);
}
assert.deepEqual(winner, finalists[0]!.m);

const models = {
    spatial: { ...start, clock: undefined, booth: undefined, target: undefined },
    progress: winner,
    noDestinations: { ...winner, booth: undefined, target: undefined },
    noClock: { ...winner, clock: undefined },
    neither: { ...winner, clock: undefined, booth: undefined, target: undefined },
};
const samples = [];
for (let j = 0; j < 64; j++) {
    const seed = 1095600000 + j,
        band = [1, 6, 7, 5][j % 4]!,
        food = (j * 7) % 13,
        ticks = 18000 + ((j * 1933) % 10001);
    for (const [name, m] of Object.entries(models)) samples.push({ name, ...rollout(m, seed, band, ticks, food) });
}
const training = Array.from({ length: 36 }, (_, g) => schedule(g, 8)).flat();
const report = { training, selection: schedule(100, 48), checkpoints, samples };
const scores = probe(winner);
if (published) {
    assert.deepEqual(plain(report), unzip('analysis'));
    assert.deepEqual(plain(scores), read('probe.json'));
    console.log('Verified checkpoint decisions, finalist scores, wait probe and stress samples.');
} else {
    writeFileSync(dir + '/analysis.json', JSON.stringify(report));
    writeFileSync(dir + '/probe.json', JSON.stringify(scores, null, 2) + '\n');
}
