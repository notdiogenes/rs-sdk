import { expect, test } from 'bun:test';
import { reversalWindow, spacingTile } from '../tools/lockstep/reversal.js';
import { pressure, type Pressure } from '../tools/lockstep/saradomin.js';
import type { MobileView } from '../tools/lockstep/tactics.js';
import { EDGE_Z } from '../tools/lockstep/arena-map.js';

test('require two tiles south, a return and continuous sight', () => {
    const see = reversalWindow(3);
    expect([8, 7, 8, 7, 6, 6, 7, 8, 8, 8].map((z,t) => see(t,z)))
        .toEqual([false,false,false,false,false,false,true,true,true,false]);
    expect(see(10,5)).toBeFalse();
    expect(see(12,7)).toBeFalse();
    expect(see(13,5)).toBeFalse();
    expect(see(14,7)).toBeTrue();
    expect(see(15,6)).toBeFalse();
    expect(see(16,6)).toBeFalse();
});

test('a frozen pause preserves recent evidence but an old path expires', () => {
    for (const wait of [32,40,41]) {
        const see = reversalWindow(64);
        see(0,10);
        for (let t = 1; t <= wait; t++) expect(see(t,8)).toBeFalse();
        expect(see(wait+1,9)).toBe(wait<=40);
    }
});

const v = {
    x: 3100, z: 3700, foeX: 3100, foeZ: 3701, hits: [], hp: 99, points: 70,
    active: [14,10,11], weapon: 4151, worn: [], overhead: 8, food: [],
    foe: { index: 2, distance: 1, weapon: 4151 },
    pack: [[1,560,100],[2,555,100],[3,565,100]]
} as unknown as MobileView;

test('space only toward a walkable firing position inside the wilderness', () => {
    expect(spacingTile(v,() => true,() => true)).toEqual([3100,3699]);
    expect(spacingTile(v,() => false,() => true)).toBeUndefined();
    expect(spacingTile(v,() => true,() => false)).toBeUndefined();
    expect(spacingTile({ ...v, z: EDGE_Z, foeZ: EDGE_Z+1 }, () => true, () => true)).toBeUndefined();
});

function engage() {
    const log = { changes: 0, reversals: [] as number[], spacing: [] as number[] };
    const rule: Pressure = {
        cast: 'never', opener: true, display: 3, closeGuard: true, lateIntercept: true,
        ice: { spell: 'barrage', guard: 5, opener: false, range: true, under: false, reserve: true },
        intercept: { lead: 0, prepare: 0, strike: 'never', reserve: false, walkable: () => true },
        sight: () => true, reversal: { duration: 64, response: 'hold', guard: 9 }
    };
    const act = pressure(rule, () => null, [], () => {}, log);
    for (let t = 0; t < 8; t++) act(t, { ...v, foeZ: t < 6 ? 3702 : 3700 });
    return { act, log };
}

test('hold through cooldown and cast on the first ready tick', () => {
    const { act, log } = engage();
    expect(log.reversals).toEqual([]);
    expect(act(8,{ ...v, swing: 4151, iceImpact: 32 })).toEqual({ walk: [3100,3699] });
    const spaced = { ...v, z: 3699, foe: { ...v.foe, distance: 2 } };
    expect(act(9,spaced)).toBeNull();
    expect(act(10,spaced)).toBeNull();
    expect(act(11,spaced)).toEqual({ cast: 2, component: 12891 });
    expect(log.spacing).toEqual([8]);
    expect(log.reversals).toEqual([8,9,10,11]);
});

test('a prayer change suppresses the response and another retreat cancels it', () => {
    const { act, log } = engage();
    act(8, { ...v, overhead: 32 });
    expect(log.reversals).toEqual([]);
    for (let t = 9; t <= 17; t++) act(t, v);
    expect(log.reversals).toEqual([17]);
    act(18, { ...v, foeZ: 3699 });
    act(19, { ...v, foeZ: 3699 });
    expect(log.reversals).toEqual([17]);
});

test('do not try to step out while frozen', () => {
    const { act, log } = engage();
    act(8,{ ...v, caught: true, iceCaught: 32, swing: 4151, iceImpact: 32 });
    expect(log.reversals).toEqual([8]);
    expect(log.spacing).toEqual([]);
});
