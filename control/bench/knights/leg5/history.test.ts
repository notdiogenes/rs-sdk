import { expect, test } from 'bun:test';
import { History, Progress } from './history';
import { kinds } from '../policy';
import { Agent, rng } from '../leg2/actor';
import { audited } from '../leg3/audit';
import { menu } from '../leg3/explain';
import { start, schedule } from './train';
import { episode } from '../leg2/fast';

test('eight submissions retain observed changes and discard the oldest', () => {
    const h = new History();
    expect(h.observe(0, 50)).toBeUndefined();
    h.sent({ kind: 'withdraw' });
    const first = h.observe(2, 50)!;
    expect(first[kinds.length]).toBe(0.25);
    h.sent({ kind: 'deposit' });
    const next = h.observe(0, 0)!;
    expect(next.slice(kinds.length)).toEqual([0.25, 0.25, 0, 0.25]);
    expect(first[kinds.indexOf('deposit')]).toBe(0);
    for (let i = 0; i < 7; i++) {
        h.sent({ kind: 'wait' });
        h.observe(0, 0);
    }
    expect(h.observe(0, 0)!.slice(kinds.length)).toEqual([0, 0.25, 0, 0.25]);
    h.sent({ kind: 'pick' });
    expect(h.observe(0, 50)!.slice(kinds.length)).toEqual([0, 0, 0.25, 0]);
});
test('long gaps cost time, transfers or recovery of previous wealth do not earn credit', () => {
    const p = new Progress(500);
    p.observe(80, 500);
    p.observe(160, 400);
    p.observe(200, 500);
    p.observe(220, 550);
    p.observe(400, 550);
    expect(p.excess(400)).toBe(160);
    expect(p.longest).toBe(220);
});
test('high HP bank starts are varied and history is neutral at initialization', () => {
    const { history, ...before } = start;
    const seen = new Set<number>();
    for (let i = 0; i < 16; i++) {
        const args = [925084 + i, 500, 5, true, true, { maxLag: 3, modalLag: 3, progress: true }] as const;
        const result = episode(start, ...args);
        seen.add(result.initial!);
        expect(result).toEqual(episode(before, ...args));
        expect(result.initial!).toBeGreaterThanOrEqual(85);
    }
    expect(seen.size).toBeGreaterThan(1);
});
test('only the chosen order consumes randomness, with no intervention from the audit', () => {
    const s = {
        x: 2655,
        z: 3285,
        hp: 99,
        gp: 0,
        food: 1,
        stun: false,
        bank: true,
        history: Array<number>(12).fill(1),
    };
    const opts = menu(0, 1, 21000);
    const model = { ...start, history: start.history.map((_, i) => (i === 0 ? 100 : 0)) };
    const agent = new Agent(model),
        plain = new Agent(model);
    const draw = rng(42454),
        ref = rng(42454);
    const pair = audited(agent, s, opts, draw);
    expect(pair.a).toEqual(plain.choose(s, opts, ref, 0.1).a);
    expect(draw()).toBe(ref());
    expect(pair.a.kind).toBe('wait');
    expect(pair.withoutHistory).toEqual(
        new Agent(model).choose({ ...s, history: undefined }, opts, rng(42454), 0.1).a,
    );
});
test('termination and training draws are repeatable', () => {
    expect(schedule(5, 8)).toEqual(schedule(5, 8));
    expect(schedule(5, 8).filter((r) => r.band === 5)).toHaveLength(2);
});
