// Replay the selected model, including episodes the aggregate score can hide.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { episode } from '../leg2/fast';
import type { Policy } from '../leg2/actor';
import { schedule } from './train';
const dir = process.argv[2]!,
    verify = process.argv.includes('--verify');
const read = (name: string) => JSON.parse(readFileSync(dir + '/' + name + '.json', 'utf8'));
const m: Policy = read(verify ? 'progress' : 'final');
const rows = [];
for (const group of ['selection', 'stress']) {
    const cases =
        group === 'selection'
            ? schedule(100, 48)
            : Array.from({ length: 64 }, (_, j) => ({
                  seed: 1095600000 + j,
                  band: [1, 6, 7, 5][j % 4]!,
                  food: (j * 7) % 13,
                  cutoff: 18000 + ((j * 1933) % 10001),
              }));
    for (const { seed, band, food, cutoff } of cases) {
        const config = { progress: true, gapStart: true, district: true, maxLag: 3, modalLag: 3, initialFood: food };
        const r = episode(m, seed, cutoff, band, true, true, config);
        const start = r.gapStart!,
            duration = r.longest!;
        if (duration < 600) continue;
        const counts: Record<string, number> = {};
        const tail: unknown[] = [];
        const traced = episode(m, seed, cutoff, band, true, true, {
            ...config,
            trace(t, s, a, span, _inv, _ui, _hist, _walk, _quantity, withoutDestinations, withoutClock) {
                if (t < start || t >= start + duration) return;
                counts[a.kind] = (counts[a.kind] ?? 0) + 1;
                if (tail.length === 4) tail.shift();
                tail.push({
                    t,
                    x: s.x,
                    z: s.z,
                    hp: s.hp,
                    food: s.food,
                    bank: s.bank,
                    a,
                    span,
                    elapsed: s.elapsed,
                    withoutDestinations,
                    withoutClock,
                });
            },
        });

        assert.deepEqual(traced, r);
        rows.push({
            group,
            seed,
            band,
            food,
            cutoff,
            startingHP: r.initial,
            endingHP: r.hp,
            consumed: r.consumed,
            earned: r.earned,
            start,
            duration,
            counts,
            tail,
        });
    }
}
rows.sort((a, b) => b.duration - a.duration);
if (verify) {
    assert.deepEqual(JSON.parse(JSON.stringify(rows)), read('stalls'));
    console.log('Verified all long gaps in the winner selection and stress runs.');
} else writeFileSync(dir + '/stalls.json', JSON.stringify(rows, null, 2) + '\n');
