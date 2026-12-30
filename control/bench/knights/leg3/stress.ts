// Supplemental paired policy rollouts. No native Referee scores in this file.
import { readFileSync, writeFileSync } from 'node:fs';
import { episode } from '../leg2/fast';
import type { Policy } from '../leg2/actor';
const work = process.argv[2]!;
const before: Policy = JSON.parse(readFileSync(import.meta.dir + '/../leg2/results/independent.json', 'utf8'));
const after: Policy = JSON.parse(readFileSync(work + '/final.json', 'utf8'));
const hidden = { ...after, memory: undefined };
const samples = [];
for (const maxLag of [0, 3, 6]) {
    for (let j = 0; j < 64; j++) {
        const seed = 1389756021 + j;
        for (const [entry, model] of Object.entries({ before, after, hidden })) {
            const r = episode(model, seed, 3500, 1, true, true, { maxLag });
            samples.push({
                seed,
                entry,
                maxLag,
                bank: r.bank,
                earned: r.earned,
                consumed: r.consumed,
                withdrawn: r.withdrawn,
                hp: r.hp,
            });
        }
    }
}
writeFileSync(work + '/stress.json', JSON.stringify(samples) + '\n');
