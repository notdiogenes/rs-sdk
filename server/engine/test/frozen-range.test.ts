import { expect, test } from 'bun:test';
import { frozenRange, type RangePolicy, type RangeLog } from '../tools/lockstep/frozen-range.js';
import { pressure, type Pressure } from '../tools/lockstep/saradomin.js';
import type { MobileView } from '../tools/lockstep/tactics.js';

const table: RangePolicy = {
    staff: { behind: 'base', even: 'patient' },
    melee: { behind: 'wait', even: 'step' }
};
const fighter = {
    x: 3100, z: 3700, foeX: 3100, foeZ: 3701, hits: [], hp: 99, points: 70,
    active: [14,10,11], weapon: 4151, worn: [], overhead: 8, food: [],
    foe: { index: 2, distance: 1, weapon: 4151 },
    pack: [[1,560,100],[2,555,100],[3,565,100]]
} as unknown as MobileView;
const spaced = { ...fighter, z: 3699, foe: { ...fighter.foe, distance: 2 } };

test('select once at the first eligible freeze using visible equipment and estimated reserves', () => {
    const log: RangeLog = {};
    const choose = frozenRange(table,log);
    const staff = { ...fighter, foe: { ...fighter.foe, weapon: 2417 } };
    expect(choose(1,staff,-20,1,0,2,false,false)).toBeUndefined();
    expect(log.rangeChoice).toBeUndefined();
    expect(choose(4,fighter,-10,4,18,2,false,false)).toBeUndefined();
    expect(log.rangeChoice).toEqual([4,1,0,'patient']);
    expect(choose(11,fighter,-11,10,11,2,false,false)).toBe('step');
    expect(choose(12,spaced,-11,11,10,1,false,false)).toBe('wait');
});

test('do not spend a decision on a pursuit, frozen feet, an expiring hold or a ready attack', () => {
    const log: RangeLog = {};
    const choose = frozenRange(table,log);
    expect(choose(1,fighter,0,4,15,2,false,true)).toBeUndefined();
    expect(choose(2,fighter,0,4,15,2,true,false)).toBeUndefined();
    expect(choose(3,fighter,0,4,3,2,false,false)).toBeUndefined();
    expect(choose(4,spaced,0,4,15,0,false,false)).toBeUndefined();
    expect(log.rangeChoice).toBeUndefined();
    expect(choose(5,spaced,-11,4,14,1,false,false)).toBe('wait');
    expect(choose(6,spaced,0,0,13,1,false,false)).toBeUndefined();
    expect(choose(7,spaced,0,4,0,1,false,false)).toBeUndefined();
    expect(choose(8,spaced,0,4,8,1,false,true)).toBeUndefined();
});

function engage(clear: boolean, enabled = true) {
    const log: RangeLog & { changes: number } = { changes: 0 };
    const rule: Pressure = {
        cast: 'never', opener: true, display: 3, closeGuard: true,
        ice: { spell: 'barrage', guard: 5, opener: false, range: true, under: false, reserve: true },
        intercept: { lead: 0, prepare: 0, strike: 'never', reserve: false, walkable: () => true },
        sight: () => clear, frozenRange: enabled ? table : undefined
    };
    const act = pressure(rule, () => null, [], () => {}, log);
    for (let t = 0; t < 3; t++) act(t, fighter);
    return { act, log };
}

test('step out without waiting for a southbound turn and cast at first readiness', () => {
    const { act, log } = engage(true);
    expect(act(3, { ...fighter, swing: 4151, iceImpact: 32 })).toEqual({ walk: [3100,3699] });
    expect(act(4,spaced)).toBeNull();
    expect(act(5,spaced)).toBeNull();
    expect(act(6,spaced)).toEqual({ cast: 2, component: 12891 });
    expect(log.rangeMoves).toEqual([3,4,5]);
});

test('do not step without sight or with the old policy', () => {
    const impact = { ...fighter, swing: 4151, iceImpact: 32 };
    for (const {act,log} of [engage(false),engage(true,false)]) {
        expect(act(3,impact)).toBeNull();
        expect(log.rangeMoves).toBeUndefined();
    }
});
