import { expect, test } from 'bun:test';
import { loadoutManager } from '../../../engine/tools/lockstep/loadout';
import type { CombatFrame } from '../../../engine/tools/lockstep/full-combat';

function scenario(limit = 1, wait = 0) {
    const notes: string[] = [];
    const gear = loadoutManager(s => notes.push(s), true);
    if (limit) gear.setRetries({ limit, wait });
    function step(t: number, held = 1231, eligible = true, slot = 4, id = 4151) {
        const worn = Array(14).fill(-1);
        worn[3] = held;
        const view = gear.observe(t, {
            worn,
            pack: [[slot, id, 1]],
            weapon: held,
            canWear: () => eligible,
            levels: Array(7).fill(99),
            rules: {},
            foe: { distance: 1 }
        } as unknown as CombatFrame);
        const orders = { extras: [{ equip: id, slot }], primary: { attack: 1 } };
        return gear.plan(t, view, orders, false).extras;
    }
    return { step, notes };
}

test('one retry after three ticks, then stop until confirmed', () => {
    const { step, notes } = scenario();
    expect(Array.from({ length: 10 }, (_, t) => step(t).length)).toEqual([1, 0, 0, 1, 0, 0, 0, 0, 0, 0]);
    expect(notes.join(' ')).toContain('retry #4151 1/1');
    step(10, 4151);
    expect(step(11)).toHaveLength(1);
});

test('eligibility, slot and intent are rechecked after a miss', () => {
    const { step } = scenario();
    step(0);
    expect(step(3, 1231, false)).toEqual([]);
    expect(step(4, 1231, true, 9, 1383)).toEqual([{ equip: 1383, slot: 9 }]);
    expect(step(5, 1383, true, 6)).toEqual([{ equip: 4151, slot: 6 }]);
});

test('confirmation cancels retry and field backoff is bounded', () => {
    const { step } = scenario(1, 2);
    expect([0, 1, 2, 3, 4, 5, 8].map(t => step(t).length)).toEqual([1, 0, 0, 0, 0, 1, 0]);
    const late = scenario(1, 2);
    late.step(0);
    late.step(3);
    late.step(4, 4151);
    late.step(5);
    expect(late.notes.join(' ')).not.toContain('retry #');
});

test('legacy exclusion and maximum retry budget', () => {
    const legacy = scenario(0);
    expect([0, 3, 6].map(t => legacy.step(t).length)).toEqual([1, 0, 0]);
    const two = scenario(2);
    expect([0, 3, 6, 9, 12].map(t => two.step(t).length)).toEqual([1, 1, 1, 0, 0]);
    expect(() => scenario(3)).toThrow();
});
