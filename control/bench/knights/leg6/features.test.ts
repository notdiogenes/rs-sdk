import { expect, test } from 'bun:test';
import { start, schedule } from './train';
import { Agent, rng, type Obs, type Option } from '../leg2/actor';
import { audited } from '../leg3/audit';
import { episode } from '../leg2/fast';
import { menu } from '../leg3/explain';
import { quantityWidth, spatialScore } from './features';

const base: Obs = { x: 2655, z: 3283, hp: 99, food: 0, gp: 0, bank: true, stun: false };
test('zero extensions reproduce parent rollouts including random streams', () => {
    const { spatial, quantity, ...parent } = start;
    for (const { seed, band, food } of schedule(0, 8)) {
        const args = [
            seed,
            1800,
            band,
            true,
            true,
            { maxLag: 3, modalLag: 3, progress: true, initialFood: food },
        ] as const;
        expect(episode(start, ...args)).toEqual(episode(parent, ...args));
    }
});
test('history retains eight observed positions and requested destinations', () => {
    const p = new Agent(start);
    for (let x = 0; x < 12; x++) p.choose({ ...base, x, bank: false }, [{ kind: 'walk', x: x + 4, z: 1 }], rng(1));
    expect(p.past).toHaveLength(8);
    expect(p.past[0]).toEqual({ x: 4, z: 3283, tx: 8, tz: 1 });
    const w = start.spatial.slice();
    w[2] = 4;
    expect(spatialScore(w, p.past, 9, 1, 8, 1)).toBe(1);
    expect(spatialScore(w, p.past, 9, 1, 7, 1)).toBe(0);
});

test('quantity rank can reverse with health under identical menu and weights', () => {
    const quantity = start.quantity.slice();
    quantity[quantityWidth + 1] = 50;
    const m = { ...start, quantity };
    const opts = menu(0, 0, 0).filter((a) => a.kind === 'withdraw' && [1, 5].includes(a.amount!));
    expect(new Agent(m).choose(base, opts, rng(9)).a.amount).toBe(5);
    expect(new Agent(m).choose({ ...base, hp: 10 }, opts, rng(9)).a.amount).toBe(1);
});
test('paired alternatives preserve order, memory and random stream', () => {
    const m = { ...start, spatial: start.spatial.map(() => 2), quantity: start.quantity.map(() => 3) };
    const a = new Agent(m),
        b = new Agent(m),
        draw = rng(123),
        ref = rng(123);
    for (let i = 0; i < 15; i++) {
        const s = { ...base, bank: i % 2 === 0 };
        const opts: Option[] = s.bank
            ? menu(0, 0, 1000)
            : [
                  { kind: 'walk', x: 2655, z: 3283 },
                  { kind: 'walk', x: 2665, z: 3303 },
              ];
        const r = audited(a, s, opts, draw);
        expect(r.a).toEqual(b.choose(s, opts, ref, 0.1).a);
        expect(a.past).toEqual(b.past);
        expect(draw()).toBe(ref());
        expect(Boolean(r.withoutQuantity)).toBe(s.bank);
        expect(Boolean(r.withoutSpatial)).toBe(!s.bank);
    }
});

test('training starts span all pack sizes and the selection set is independent', () => {
    const training = Array.from({ length: 36 }, (_, g) => schedule(g, 8)).flat();
    const selection = schedule(100, 48);
    expect(new Set(training.map((c) => c.food)).size).toBe(13);
    expect(new Set([...training, ...selection].map((c) => c.seed)).size).toBe(336);
    expect(selection.every((c) => c.horizon === c.cutoff && c.cutoff >= 18000)).toBe(true);
});
