import { test, expect } from 'bun:test';
import { Agent, rng } from '../leg2/actor';
import { episode } from '../leg2/fast';
import { Feed, Pending, width } from './pending';
import { audited } from './audit';
import { menu } from './explain';
import original from '../leg2/results/independent.json';

const take = { kind: 'withdraw', amount: 1, id: 385 } as const;
test('batch changes acknowledge requests in order and failures expire', () => {
    const p = new Pending();
    p.observe(0, 0, 100);
    p.sent(take, 0);
    p.sent(take, 1);
    p.sent({ kind: 'deposit', id: 995, amount: -1 }, 1);
    expect(p.observe(2, 0, 100)?.slice(0, 5)).toEqual([0, 1, 0, 0, 2]);
    expect(p.observe(3, 1, 0)?.[4]).toBe(1);
    expect(p.observe(4, 2, 0)).toBeUndefined();
    p.sent({ kind: 'eat' }, 4);
    expect(p.observe(12, 2, 0)?.[5]).toBe(1);
    expect(p.observe(13, 2, 0)).toBeUndefined();
});
test('later snapshots cannot overtake earlier ones', () => {
    const stock = { food: 0, gp: 300, supply: 1000, bank: 0 };
    const seq = [0.99, 0];
    const feed = new Feed(stock, () => seq.shift()!);
    feed.submit(10, { ...stock, food: 1, supply: 999 });
    feed.submit(11, { ...stock, food: 2, supply: 998 });
    expect(feed.read(13)).toEqual(stock);
    expect(feed.read(14).food).toBe(2);
});
test('lag zero matches the old simulator when its aliased movement feature is isolated', () => {
    for (let j = 0; j < 10; j++) {
        const noMotion = { ...original, weights: original.weights.map((x, i) => (i % 25 === 11 ? 0 : x)) };
        const args = [noMotion, 314159 + j, 2100, j % 5, true, true] as const;
        expect(episode(...args, { maxLag: 0 })).toEqual(episode(...args));
    }
});
test('counterfactual neither changes the sampled action nor consumes extra randomness', () => {
    const state = { x: 2619, z: 3332, gp: 0, food: 0, hp: 54, bank: true, stun: false };
    const p = new Pending();
    p.sent(take, 0);
    const s = { ...state, pending: p.observe(1, 0, 0)! };
    const model = { ...original, memory: Array<number>(8 * width).fill(0) };
    const actor = new Agent(model),
        control = new Agent(model),
        draw = rng(545),
        ref = rng(545);
    const opts = menu(0, 0, 32000);
    for (let i = 0; i < 100; i++) {
        const { a, span, hidden } = audited(actor, s, opts, draw);
        expect({ a, span }).toEqual(control.choose(s, opts, ref, 0.1));
        expect(hidden).toEqual(a);
    }
    expect(draw()).toBe(ref());
});
test('zero-delay feed matches direct inventory reads with the complete prior policy', () => {
    for (let j = 0; j < 15; j++) {
        const args = [original, 907531 + j, 2300, j % 5, true, true] as const;
        expect(episode(...args, { maxLag: 0 })).toEqual(episode(...args, { maxLag: null }));
    }
});
