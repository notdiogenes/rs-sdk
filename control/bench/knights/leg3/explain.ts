import assert from 'node:assert/strict';
import { episode } from '../leg2/fast';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { Agent, rng, type Policy, type Obs, type Option } from '../leg2/actor';
import { choices } from '../policy';

export function menu(gp: number, food: number, bankGP: number) {
    const item = (id: number, count: number, slot: number) => ({ id, count, slot });
    return choices({
        inventory: [item(995, gp, 0), item(385, food, 1)].filter((i) => i.count > 0),
        bank: { isOpen: true, items: [item(385, 990, 0), item(995, bankGP, 1)].filter((i) => i.count > 0) },
    } as unknown as Parameters<typeof choices>[0]);
}
const label = (a: Option) =>
    a.kind +
    (a.amount === undefined
        ? ''
        : ' ' + (a.amount === -1 ? 'all' : a.amount) + ' ' + (a.id === 995 ? 'GP' : 'shark'));
const prev: Option = { kind: 'withdraw', id: 385, amount: 1 };
export function vote(m: Policy, s: Obs, bankGP: number, previous = prev) {
    const agent = new Agent(m),
        options = menu(s.gp, s.food, bankGP);
    const draw = rng(1298);
    const freq: Record<string, number> = {};
    for (let i = 0; i < 1000; i++) {
        agent.prev = previous;
        agent.last = s;
        const decision = label(agent.choose(s, options, draw, 0.1).a);
        freq[decision] = (freq[decision] ?? 0) + 1;
    }
    return freq;
}
const state: Obs = { x: 2655, z: 3285, hp: 99, food: 0, gp: 5750, bank: true, stun: false };
const outstanding = (n: number, age: number) => [0, 0, 0, 0, n, 0, 0, 0, 0, age / 8];

export function explain(m: Policy) {
    const market = { ...state, x: 2619, z: 3332, gp: 0, hp: 54 };
    return {
        holding: vote(m, state, 0),
        holdingPending: vote(m, { ...state, pending: outstanding(1, 1) }, 0),
        empty: vote(m, market, 32000),
        onePending: vote(m, { ...market, pending: outstanding(1, 1) }, 32000),
        oneOlder: vote(m, { ...market, pending: outstanding(1, 2) }, 32000),
        oneOldest: vote(m, { ...market, pending: outstanding(1, 3) }, 32000),
        twoPending: vote(m, { ...market, pending: outstanding(2, 2) }, 32000),
        oneVisible: vote(m, { ...market, food: 1 }, 32000),
    };
}
// Development-only decisions. Replay the same observation without its pending features.
export function development(model: Policy) {
    const events: unknown[] = [];
    for (let j = 0; j < 5; j++) {
        const trace = (tick: number, s: Obs, a: Option, span: number, hidden?: Option) => {
            if ((s.bank || s.pending) && events.length < 50) {
                events.push({
                    j,
                    tick,
                    hp: s.hp,
                    gp: s.gp,
                    food: s.food,
                    bank: s.bank,
                    pending: s.pending,
                    a,
                    span,
                    hidden,
                });
            }
        };
        episode(model, 101201 + j, 2400, j, true, true, { maxLag: 3, trace });
    }
    return events;
}

if (import.meta.main) {
    const dir = process.argv[2]!;
    const timeline = [];
    for (const key of ['initial', ...Array.from({ length: 12 }, (_, i) => 'gen' + (i + 1) * 3), 'winner']) {
        const file = dir + '/' + key + '.json';
        if (!existsSync(file)) continue;
        const { model, stats, events } = JSON.parse(readFileSync(file, 'utf8'));
        const probes = explain(model);
        const snapshots = development(model);
        assert.deepEqual(
            JSON.parse(JSON.stringify(snapshots, (k, v) => (k === 'hidden' ? undefined : v))),
            JSON.parse(JSON.stringify(events, (k, v) => (k === 'hidden' ? undefined : v))),
        );
        timeline.push({ key, stats, probes, events: snapshots.slice(0, 6) });
        console.log(key, JSON.stringify(probes));
    }
    writeFileSync(dir + '/timeline.json', JSON.stringify(timeline, null, 2) + '\n');
}
