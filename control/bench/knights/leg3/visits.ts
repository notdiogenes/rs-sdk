// Post-hoc sensitivity test at the four observed resupplies.
import { vote } from './explain';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const work = process.argv[2]!;
const model = JSON.parse(readFileSync(work + '/final.json', 'utf8'));
const samples = [];
for (const trial of readdirSync(work)
    .filter((name) => /^pending-\d+$/.test(name))
    .sort()) {
    const log = readFileSync(work + '/' + trial + '/orders.jsonl', 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line));
    for (const [index, row] of log.entries()) {
        const [tick, x, z, hp, gp, food, bank, , actual, pending] = row;
        const prev = log[index - 1]?.[8];
        if (
            !bank ||
            food ||
            gp ||
            pending?.[4] !== 1 ||
            prev?.kind !== 'withdraw' ||
            prev.id !== 385 ||
            prev.amount !== 1
        )
            continue;
        const s = { x, z, hp, gp, food, bank, stun: false, pending };
        for (const h of [39, 54, 55]) {
            const state = { ...s, hp: h };
            samples.push({
                trial,
                tick,
                x,
                z,
                observedHP: hp,
                actual,
                hp: h,
                visible: vote(model, state, 32000),
                hidden: vote(model, { ...state, pending: undefined }, 32000),
            });
        }
    }
}
writeFileSync(work + '/visits.json', JSON.stringify(samples, null, 2) + '\n');
