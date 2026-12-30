// Reconstruct the five old second-decision states, condition on first submission.
// Count requests up to close. Each request is assumed to succeed in this probe.
import { gunzipSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { Agent, rng, type Obs, type Policy, type Option } from '../leg2/actor';
import { Pending } from './pending';
import { menu } from './explain';
const old = import.meta.dir + '/../leg2/results/';
const rows: Record<string, [number, number, number, number, number, number, boolean, number, Option][]> = JSON.parse(
    gunzipSync(readFileSync(old + 'orders.json.gz')).toString(),
);
const original: Policy = JSON.parse(readFileSync(old + 'independent.json', 'utf8'));
const work = process.argv[2]!;
const trained: Policy = JSON.parse(readFileSync(work + '/final.json', 'utf8'));
const masked = { ...trained, memory: undefined };
const decisions = [];
const menus = Array.from({ length: 10 }, (_, i) => menu(0, i, 32000));
const draws = 1000;
for (const [key, log] of Object.entries(rows)) {
    if (!key.startsWith('independent-')) continue;
    for (const [i, r] of log.entries()) {
        const prev = log[i - 1];
        if (!prev || prev[8].kind !== 'withdraw' || r[8].kind !== 'withdraw') continue;
        assert.deepEqual([prev[8].id, prev[8].amount, r[4], r[5]], [385, 1, 0, 0]);
        const state: Obs = { x: r[1], z: r[2], hp: r[3], gp: 0, food: 0, bank: true, stun: false };
        for (const [entry, model] of Object.entries({ original, trained, masked })) {
            for (let lag = 0; lag <= 3; lag++) {
                const counts: Record<string, number> = {};
                for (let n = 0; n < draws; n++) {
                    const agent = new Agent(model),
                        p = new Pending(),
                        draw = rng(145870 + n * 5521 + r[0]);
                    agent.prev = prev[8];
                    agent.last = { ...state, gp: prev[4] };
                    p.observe(0, 0, prev[4]);
                    p.sent(prev[8], 0);
                    const sent = [0];
                    let tick = 1,
                        outcome = 'timeout';
                    for (let j = 0; j < 8; j++) {
                        const food = sent.filter((t) => tick > t + lag).length;
                        const pending = p.observe(tick, food, 0);
                        const { a, span } = agent.choose({ ...state, food, pending }, menus[food]!, draw, 0.1);
                        if (a.kind === 'close') {
                            outcome = String(sent.length);
                            break;
                        }
                        if (a.kind === 'withdraw' && a.id === 385 && a.amount === 1) {
                            sent.push(tick);
                            p.sent(a, tick);
                        } else if (a.kind !== 'wait') {
                            outcome = [a.kind, a.id, a.amount].join('/');
                            break;
                        }
                        tick += span;
                    }
                    counts[outcome] = (counts[outcome] ?? 0) + 1;
                }
                decisions.push({ key, tick: r[0], entry, lag, counts });
            }
        }
    }
}
assert.equal(decisions.length, 60);
writeFileSync(work + '/replay.json', JSON.stringify({ draws, decisions }, null, 2) + '\n');
