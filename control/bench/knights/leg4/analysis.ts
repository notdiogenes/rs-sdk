import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { episode } from '../leg2/fast';
import { type Policy, type Option, type Obs } from '../leg2/actor';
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
    const first = actual.firstBank[0];
    all.push({
        name,
        firstBankTick: first?.tick ?? null,
        bank: actual.result.bank,
        earned: actual.result.earned,
        hp: actual.result.hp,
        consumed: actual.result.consumed,
        changes: actual.changed,
    });
}
const winner: Policy = published ? leaders.winner! : read(dir + '/final.json');
const models = {
    old: read(import.meta.dir + '/../leg2/results/independent.json') as Policy,
    pending: start,
    interface: winner,
    hidden: { ...winner, ui: undefined },
};
const samples = [];

for (const lag of [0, 3, 6])
    for (let j = 0; j < 48; j++) {
        const seed = 446720000 + j;
        const ticks = 4000 + ((j * 1931) % 5601);
        for (const [name, m] of Object.entries(models)) {
            let staleTransfers = 0,
                postClose = 0,
                changed = 0;
            const trace = (_tick: number, s: Obs, a: Option, _span: number, _hidden?: Option, withoutUI?: Option) => {
                if (s.ui?.[1]) {
                    postClose++;
                    if (a.kind === 'withdraw' || a.kind === 'deposit') staleTransfers++;
                }
                if (withoutUI && JSON.stringify(withoutUI) !== JSON.stringify(a)) changed++;
            };
            const r = episode(m, seed, ticks, 1, true, true, { maxLag: 3, modalLag: lag, trace });
            const units = r.consumed + (99 - Math.max(0, r.hp)) / 20;
            samples.push({
                seed,
                ticks,
                lag,
                name,
                bank: r.bank,
                gross: r.earned,
                units,
                net: r.earned - price * units,
                postClose,
                staleTransfers,
                changed,
                death: r.hp <= 0,
            });
        }
    }
const training = Array.from({ length: 36 }, (_, g) => schedule(g, 8)).flat();
const report = { training, selection: schedule(100, 48), all, samples };
if (published) {
    assert.deepEqual(report, JSON.parse(gunzipSync(readFileSync(dir + '/analysis.json.gz')).toString()));
    console.log('Verified leaders, development traces, selection and stress runs.');
} else writeFileSync(dir + '/analysis.json', JSON.stringify(report));
