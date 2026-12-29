import { expect, test } from 'bun:test';
import { blueTactics, targetReserve } from '../tools/lockstep/blue-tactics.js';
import { castRecovery } from '../tools/lockstep/cast-recovery.js';
import type { MobileView } from '../tools/lockstep/tactics.js';

const v = {
    x: 3108, z: 3753, hp: 99, food: [1, 2], hits: [], foeX: 3108, foeZ: 3755,
    foe: { hp: null, distance: 2, weapon: 4151 }, pack: [[0, 565, 100]]
} as unknown as MobileView;

test('visible target splats include delayed damage and never double count attributed hits', () => {
    const observe = targetReserve();
    expect(observe(v).reserve).toBe(139);
    expect(observe({ ...v, targetDamage: 25, foe: { ...v.foe, hp: 74 } }).reserve).toBe(114);
    expect(observe({ ...v, targetDamage: 10, foe: { ...v.foe, hp: 64 },
        hits: [{ type: 'damage_dealt', damage: 10 }] })).toEqual({ damage: 10, reserve: 104, meals: 2 });
    expect(observe({ ...v, foe: { ...v.foe, hp: 84 } }).meals).toBe(2);
    expect(observe({ ...v, targetDamage: 0, foe: { ...v.foe, hp: 84 } })).toEqual({ damage: 0, reserve: 104, meals: 1 });
    expect(observe({ ...v, targetDamage: 12, foe: { ...v.foe, hp: 92 } }).meals).toBe(0);
    expect(targetReserve()(v).reserve).toBe(139);
});

test('patient timings require a deficit, a reversal or a prayer switch', () => {
    const choose = blueTactics({ selective: true, contact: 6, still: 4, under: 4, guard: 7, deficit: 15,
        respond: 8, behind: 0, ahead: 0, reversal: 4 });
    expect(choose(0, v)).toMatchObject({ contact: 5, guard: 5 });
    expect(choose(1, { ...v, hp: 70 })).toMatchObject({ contact: 6, guard: 7 });
    choose(2, { ...v, foeZ: 3753, overhead: 8 });
    expect(choose(3, { ...v, overhead: 32 })).toMatchObject({ contact: 2, guard: 8 });
    expect(choose(16, v)).toMatchObject({ contact: 5, guard: 5 });
});

test('blocked casts require repeated attempts without movement or rune use and a reachable firing tile', () => {
    const recover = castRecovery((_, x, z, X, Z) => X === x - 1 && Z === z, (_, x) => x === 3106);
    expect(recover(0, v, false)).toBeUndefined();
    expect(recover(1, v, false)).toBeUndefined();
    const used = { ...v, pack: [[0, 565, 99]] };
    expect(recover(2, used, false)).toBeUndefined();
    expect(recover(3, used, false)).toBeUndefined();
    expect(recover(4, used, true)).toBeUndefined();
    expect(recover(5, used, false)).toEqual([3106, 3753]);
    expect(recover(6, used, false)).toBeUndefined();
    expect(recover(8, used, false)).toBeUndefined();
    expect(recover(9, used, false)).toBeUndefined();
    expect(recover(10, { ...used, foeZ: 3756 }, false)).toBeUndefined();
    for (const move of [castRecovery(() => false, (_, x) => x !== v.x),
        castRecovery(() => true, () => true), castRecovery(() => true, (_, x) => x === v.x + 5)]) {
        for (let t = 0; t < 5; t++) expect(move(t, v, false)).toBeUndefined();
    }
});
