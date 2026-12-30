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

function rollout(m: Policy, seed: number, band: number, ticks: number, initialFood?: number, retain = false) {
    const exits: { tick: number; food: number; bank: number }[] = [];
    let prior = band === 5,
        walk = 0,
        longestWalk = 0,
        openTicks = 0,
        last = 0,
        first: number | null = null;
    const r = episode(m, seed, ticks, band, true, true, {
        initialFood,
        progress: true,
        maxLag: 3,
        modalLag: 3,
        ledger(tick, open, food, _gp, bank, a) {
            if (prior) openTicks += Math.min(tick, ticks) - last;
            if (open && !prior && first === null) first = tick;
            if (!open && prior) exits.push({ tick, food, bank });
            prior = open;
            last = tick;
            walk = a.kind === 'walk' ? walk + 1 : 0;
            longestWalk = Math.max(longestWalk, walk);
        },
    });
    const units = r.consumed + (r.initial! - Math.max(0, r.hp)) / 20;
    return {
        seed,
        band,
        ticks,
        initialFood,
        first,
        openTicks,
        exits: retain ? exits : exits.map((x) => x.food),
        longestWalk,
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
    const tests = actual.map((t) => {
        const old = t.seed === 752325018;
        const result = rollout(m, t.seed, old ? 5 : 1, old ? 11754 : 15000, undefined, true);
        assert.equal(result.gross, t.result.earned);
        assert.equal(result.longestWalk, t.longestWalk);
        return result;
    });
    checkpoints.push({ name, tests });
}
const winner: Policy = published ? read('spatial.json') : read('final.json');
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
    history: { ...start, spatial: undefined, quantity: undefined },
    spatial: winner,
    noMovement: { ...winner, spatial: undefined },
    noQuantity: { ...winner, quantity: undefined },
    neither: { ...winner, quantity: undefined, spatial: undefined },
};
const samples = [];
for (let j = 0; j < 64; j++) {
    const seed = 944860000 + j,
        band = j % 2 ? 5 : 1,
        food = (j * 7) % 13,
        ticks = 18000 + ((j * 1933) % 10001);
    for (const [name, m] of Object.entries(models)) samples.push({ name, ...rollout(m, seed, band, ticks, food) });
}
const training = Array.from({ length: 36 }, (_, g) => schedule(g, 8)).flat();
const report = { training, selection: schedule(100, 48), checkpoints, samples };
if (published) {
    assert.deepEqual(plain(report), unzip('analysis'));
    console.log('Verified checkpoint decisions, all finalist scores, exits and paired long-run samples.');
} else writeFileSync(dir + '/analysis.json', JSON.stringify(report));
