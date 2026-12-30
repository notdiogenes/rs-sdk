import { test, expect } from 'bun:test';
import { InterfaceRequests, ModalFeed } from './interface';
import { Agent, rng } from '../leg2/actor';
import { audited } from '../leg3/audit';
import { episode } from '../leg2/fast';
import { menu } from '../leg3/explain';
import { start, schedule } from './train';

test('open and close remain visible until confirmation or expiry', () => {
    const q = new InterfaceRequests();
    q.sent({ kind: 'open' }, 0);
    q.sent({ kind: 'open' }, 1);
    expect(q.observe(2, false)).toEqual([2, 0, 0.25, 0]);
    expect(q.observe(3, true)).toBeUndefined();
    q.sent({ kind: 'close' }, 4);
    expect(q.observe(5, true)).toEqual([0, 1, 0, 0.125]);
    expect(q.observe(6, false)).toBeUndefined();
    q.sent({ kind: 'open' }, 7);
    expect(q.observe(16, false)).toBeUndefined();
});
test('interface changes preserve observation order', () => {
    const delays = [0.98, 0];
    const feed = new ModalFeed(false, () => delays.shift()!, 3);
    feed.submit(1, true);
    feed.submit(2, false);
    expect(feed.read(3)).toBe(false);
    expect(feed.queue).toHaveLength(2);
    expect(feed.read(5)).toBe(false);
    expect(feed.queue).toHaveLength(0);
});
test('schedules vary duration and terminate early without observation of a clock', () => {
    const cases = schedule(0, 8);
    expect(cases).toEqual(schedule(0, 8));
    expect(cases.some((c) => c.cutoff < c.horizon)).toBe(true);
    expect(cases.some((c) => c.cutoff === c.horizon)).toBe(true);
    expect(cases.every((c) => c.horizon >= 4000 && c.horizon <= 9600)).toBe(true);
});

test('paired decisions keep each feature group separate and preserve RNG', () => {
    const model = { ...start, ui: start.ui.map((_, i) => (i === 1 ? 100 : 0)) };
    const s = {
        x: 2655,
        z: 3286,
        bank: true,
        hp: 55,
        gp: 0,
        food: 1,
        stun: false,
        ui: [0, 1, 0, 0.125],
        pending: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0.125],
    };
    const opts = menu(0, 1, 10000);
    const actual = new Agent(model),
        plain = new Agent(model);
    const draw = rng(881),
        control = rng(881);
    const a = audited(actual, s, opts, draw);
    expect(a.a).toEqual(plain.choose(s, opts, control, 0.1).a);
    expect(draw()).toBe(control());
    expect(a.a.kind).toBe('wait');
    expect(a.hidden?.kind).toBe('wait');
    expect(a.withoutUI).toEqual(new Agent(model).choose({ ...s, ui: undefined }, opts, rng(881), 0.1).a);
});
test('no extra modal lag retains the parent trajectory, traces never steer', () => {
    for (let j = 0; j < 6; j++) {
        const args = [start, 81808 + j, 2200, j % 5, true, true] as const;
        const { initial, loot, ...rest } = episode(...args, { maxLag: 3, modalLag: 0 });
        expect(initial).toBeGreaterThan(0);
        expect(loot).toBeGreaterThanOrEqual(0);
        expect(rest).toEqual(episode(...args, { maxLag: 3 }));
        expect(episode(...args, { maxLag: 3, modalLag: 3, trace: () => {} })).toEqual(
            episode(...args, { maxLag: 3, modalLag: 3 }),
        );
    }
});
