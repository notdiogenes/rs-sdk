import { sinceEarning } from './observations';
import { expect, test } from 'bun:test';
import { Agent, type Obs, type Option, rng } from '../leg2/actor';
import { episode } from '../leg2/fast';
import { audited } from '../leg3/audit';
import { district, VisibleProgress } from './observations';
import { schedule, start } from './train';

test('elapsed time only resets on a new observed wealth high', () => {
    const clock = new VisibleProgress();
    expect(clock.observe(73, 100)).toBe(0);
    expect(clock.observe(84, 0, 100)).toBe(11);
    expect(clock.observe(92, 0)).toBe(19);
    expect(clock.observe(93, 50)).toBe(0);
    expect(clock.observe(105, 150, 0)).toBe(12);
    expect(clock.observe(116, 100)).toBe(23);
    expect(clock.observe(150, 150)).toBe(57);
});
test('each district includes both banks, option pairs and varied coverage', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 80; i++) {
        const d = district(rng(10009 * i));
        expect(d.some((a) => a.z === 3331)).toBe(true);
        expect(d.some((a) => a.x === 2656)).toBe(true);
        expect(d.filter((a) => a.op === 2)).toHaveLength(d.length / 2);
        ids.add(JSON.stringify(d));
    }
    expect(ids.size).toBeGreaterThan(4);
});
test('zero weights keep original trajectories on either menu', () => {
    const { clock, booth, target, ...parent } = start;
    for (const { seed, food, band } of schedule(0, 8)) {
        for (const district of [true, false]) {
            const args = [
                seed,
                850,
                band,
                true,
                true,
                { maxLag: 3, modalLag: 3, district, initialFood: food, progress: true },
            ] as const;
            expect(episode(start, ...args)).toEqual(episode(parent, ...args));
        }
    }
});

const obs: Obs = { x: 2656, z: 3287, hp: 1, gp: 0, food: 2, stun: false, bank: false, elapsed: 600 };
test('both interaction families score remembered destinations, shadow comparisons preserve the main stream', () => {
    for (const kind of ['open', 'pick'] as const) {
        const w = start.booth.slice();
        w[2] = 100;
        const m = { ...start, booth: w, target: w };
        const a = new Agent(m),
            b = new Agent(m);
        const opts: Option[] = [
            { kind, x: 2656, z: 3286 },
            { kind, x: 2615, z: 3331 },
        ];
        const plain = new Agent(start).choose(obs, opts, rng(19), 0.1).a;
        const other = opts.find((o) => o !== plain)!;
        for (const p of [a, b]) p.past = [{ x: 2656, z: 3286, tx: other.x, tz: other.z }];
        const draw = rng(19),
            ref = rng(19);
        const pair = audited(a, obs, opts, draw);
        expect(pair.a).toEqual(other);
        expect(pair.withoutDestinations).toEqual(plain);
        expect(pair.a).toEqual(b.choose(obs, opts, ref, 0.1).a);
        expect(a.past).toEqual(b.past);
        expect(draw()).toBe(ref());
    }
});
test('elapsed score can change the chosen order and is isolated by the audit', () => {
    const opts: Option[] = [{ kind: 'wait' }, { kind: 'eat', op: 1 }];
    const clock = start.clock.slice();
    const choice = new Agent(start).choose(obs, opts, rng(17), 0.1).a;
    clock[choice.kind === 'eat' ? 0 : 12] = 100;
    const pair = audited(new Agent({ ...start, clock }), obs, opts, rng(17));
    expect(pair.a.kind).not.toBe(choice.kind);
    expect(pair.withoutClock).toEqual(choice);
});
test('the optional walk sensitivity check reaches an adjacent tile without changing archived rollouts', () => {
    const extra = start.extra.slice();
    extra[96 + 16] = 1000; // relative (+1, 0) in the fixed test menu
    const xs = (exactWalk: boolean) => {
        const x: number[] = [];
        episode({ ...start, extra }, 13592, 10, 1, true, true, {
            maxLag: 3,
            exactWalk,
            inspect(_t, _agent, s) {
                x.push(s.x);
            },
        });
        return x;
    };
    expect(xs(false).slice(0, 2)).toEqual([2654, 2654]);
    expect(xs(true).slice(0, 2)).toEqual([2654, 2655]);
});
test('native clock resets on the reported gain tick and ignores bank snapshots', () => {
    expect(sinceEarning(19, 5, -1)).toBe(14);
    expect(sinceEarning(35, 5, 32)).toBe(3);
    expect(sinceEarning(38, 5, 38)).toBe(0);
    expect(sinceEarning(40, 5, 38)).toBe(2);
});
