import assert from 'node:assert/strict';
import { Agent, type Policy } from '../leg2/actor';
import { episode } from '../leg2/fast';
import { start } from './train';

// Fixed observation taken from the last decision of the original wait loop.
// Same menu, prior observation, command and position history for all comparisons.
export function probe(winner: Policy) {
    const rows: unknown[] = [];
    const r = episode(start, 824112790, 19737, 3, true, true, {
        initialFood: 11,
        maxLag: 3,
        modalLag: 3,
        progress: true,
        inspect(t, agent, s, opts) {
            if (t !== 19732) return;
            assert.deepEqual([s.hp, s.food, s.gp, s.bank, agent.prev?.kind], [1, 2, 0, false, 'wait']);
            assert.ok(opts.some((a) => a.kind === 'eat'));
            for (const [name, m] of Object.entries({ parent: start, winner })) {
                for (const hp of [1, 10, 30, 55, 99]) {
                    for (const elapsed of [0, 20, 120, 600, s.elapsed!]) {
                        const p = new Agent(m);
                        p.past = agent.past.slice();
                        p.prev = agent.prev;
                        p.last = agent.last;
                        const scores: Record<string, number> = {};
                        p.inspect = (a, v) => {
                            scores[a.kind] = Math.max(scores[a.kind] ?? -Infinity, v);
                        };
                        const top = p.choose({ ...s, hp, elapsed }, opts, () => 0.5, 0).a;
                        rows.push({ name, hp, elapsed, top, scores });
                    }
                }
            }
        },
    });
    assert.equal(r.longest, 19581);
    assert.equal(rows.length, 50);
    return rows;
}
