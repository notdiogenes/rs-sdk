import { expect, test } from 'bun:test';
import { blueTactics } from '../tools/lockstep/blue-tactics.js';
import { redFeint } from '../tools/lockstep/red-feint.js';
import type { MobileView } from '../tools/lockstep/tactics.js';

const weights = { contact: 5, still: 4, under: 6, guard: 5, behind: -2, ahead: 1, reversal: 3 };
const v = {
    x: 3108, z: 3753, hp: 99, food: [1, 2], hits: [], foeZ: 3753,
    foe: { hp: null, distance: 1, weapon: 4151 }
} as unknown as MobileView;

test('damage masks change Blue reserve, a full meal preserves it and visible HP alone does not change it', () => {
    const choose = blueTactics(weights);
    expect(choose(0, v).lead).toBe(0);
    const down = choose(1, { ...v, hp: 75, hits: [{ type: 'damage_taken', damage: 24 }] });
    expect(down).toMatchObject({ lead: -24, guard: 3 });
    const heal = { ...v, hp: 95, food: [2], foe: { ...v.foe, hp: 1 } };
    expect(choose(2, heal).lead).toBe(-24);
    expect(choose(3, { ...heal, hits: [{ type: 'damage_dealt', damage: 18 },
        { type: 'damage_dealt', damage: 20 }] })).toMatchObject({ lead: 14, guard: 6 });
    expect(blueTactics(weights)(0, v).lead).toBe(0);
});

test('a recent reversal changes the contact rule until the target moves south again', () => {
    const choose = blueTactics(weights);
    choose(0, v);
    expect(choose(1, { ...v, foeZ: 3751 }).contact).toBe(5);
    expect(choose(2, v).contact).toBe(2);
    expect(choose(3, { ...v, foeZ: 3751 }).contact).toBe(5);
});

test('Red yields to a meal, reverses, and cancels a second feint on visible freeze', () => {
    const decide = redFeint({ start: 1, tiles: 4, repeat: 4 },
        t => t === 1 ? { eat: 1 } : { attack: 1 }, () => true);
    expect(decide(1, v)).toEqual({ eat: 1 });
    expect(decide(2, v)).toEqual({ walk: [3108,3751] });
    expect(decide(3, { ...v, z: 3749 })).toEqual({ walk: [3108,3751] });
    expect(decide(4, { ...v, z: 3751 })).toEqual({ attack: 1 });
    expect(decide(8, { ...v, caught: true })).toEqual({ attack: 1 });
    expect(decide(9, v)).toEqual({ attack: 1 });
});

test('a stationary overlap gets a walkable exit on the third observation', () => {
    const decide = redFeint({ start: 15, tiles: 4 }, () => null, (_, x, _z, X) => X < x);
    const overlap = { ...v, foe: { ...v.foe, distance: 0 } };
    expect(decide(0, overlap)).toBeNull();
    expect(decide(1, overlap)).toBeNull();
    expect(decide(2, overlap)).toEqual({ walk: [3107,3753] });
});

test('the mirrored retreat fixture breaks repeated east-west overlap', () => {
    const decide = redFeint({ start: 10, tiles: 6, inward: true }, () => null, () => true);
    const a = { ...v, foe: { ...v.foe, distance: 0 } };
    const b = { ...a, x: a.x + 1 };
    expect(decide(0, a)).toBeNull();
    expect(decide(1, a)).toBeNull();
    expect(decide(2, a)).toEqual({ walk: [3109,3753] });
    expect(decide(3, b)).toEqual({ walk: [3108,3753] });
    expect(decide(4, a)).toEqual({ walk: [3109,3753] });
    expect(decide(5, b)).toEqual({ walk: [3109,3752] });
});
