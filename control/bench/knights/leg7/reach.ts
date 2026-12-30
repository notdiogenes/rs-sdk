// Secondary diagnostic only. No change to training, ranking, or native movement.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { episode } from '../leg2/fast';
import { type Policy } from '../leg2/actor';
import { price } from './train';
const dir = process.argv[2]!,
    verify = process.argv.includes('--verify');
const m: Policy = JSON.parse(readFileSync(dir + (verify ? '/progress.json' : '/final.json'), 'utf8'));
const rows = [];
for (let j = 0; j < 64; j++) {
    const seed = 1095600000 + j,
        band = [1, 6, 7, 5][j % 4]!,
        food = (j * 7) % 13,
        ticks = 18000 + ((j * 1933) % 10001);
    for (const exactWalk of [false, true]) {
        let walks = 0;
        const r = episode(m, seed, ticks, band, true, true, {
            initialFood: food,
            district: true,
            progress: true,
            maxLag: 3,
            modalLag: 3,
            exactWalk,
            ledger(_t, _o, _f, _g, _b, a) {
                if (a.kind === 'walk') walks++;
            },
        });
        const units = r.consumed + (r.initial! - Math.max(0, r.hp)) / 20;
        rows.push({
            seed,
            band,
            food,
            ticks,
            exactWalk,
            walks,
            longest: r.longest,
            death: r.hp <= 0,
            gross: r.earned,
            net: r.earned - price * units,
        });
    }
}
const path = dir + '/reach.json';
if (verify) assert.deepEqual(rows, JSON.parse(readFileSync(path, 'utf8')));
else writeFileSync(path, JSON.stringify(rows, null, 2) + '\n');
