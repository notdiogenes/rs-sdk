// Standardized market choice. This is a policy probe with a fixed option set,
// not a reconstruction of the client scene or a timing threshold.
import { Agent, rng, type Option, type Policy } from '../leg2/actor';
import { readFileSync, writeFileSync } from 'node:fs';
const dir = process.argv[2]!;
const before: Policy = JSON.parse(readFileSync(import.meta.dir + '/../leg2/results/independent.json', 'utf8'));
const after: Policy = JSON.parse(readFileSync(dir + '/final.json', 'utf8'));
const options: Option[] = [{ kind: 'wait' }, { kind: 'pick', x: 2654, z: 3300, id: 171, op: 3 }];
for (const z of [3283, 3286]) for (const op of [1, 2]) options.push({ kind: 'open', x: 2656, z, id: 2213, op });
for (const x of [2645, 2655, 2665, 2675])
    for (const z of [3283, 3293, 3303, 3313]) options.push({ kind: 'walk', x, z });
for (const [x, z] of [
    [2654, 3300],
    [2656, 3300],
    [2655, 3299],
    [2655, 3301],
] as const)
    options.push({ kind: 'walk', x, z });
const rows = [];
for (const [name, m] of Object.entries({ before, after })) {
    const actor = new Agent(m);
    for (const hp of [97, 78, 62, 40, 20])
        for (const food of [0, 1, 2, 4])
            for (const gp of [1000, 26150, 42000]) {
                const s = { x: 2655, z: 3300, hp, food, gp, bank: false, stun: false };
                const opts: Option[] = food ? [...options, { kind: 'eat', op: 1 }] : options;
                const freq: Record<string, number> = {},
                    draw = rng(822178);
                for (let i = 0; i < 1000; i++) {
                    actor.last = s;
                    actor.prev = options[1]!;
                    const k = actor.choose(s, opts, draw, 0.1).a.kind;
                    freq[k] = (freq[k] ?? 0) + 1;
                }
                rows.push({ name, hp, food, gp, freq });
            }
}
writeFileSync(dir + '/market.json', JSON.stringify(rows, null, 2) + '\n');
