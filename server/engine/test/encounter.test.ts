import { expect, test } from 'bun:test';
import { variant, reactiveMage } from '../tools/lockstep/encounter.js';
import type { MobileView } from '../tools/lockstep/tactics.js';

const v = {
    hp: 99, maxHp: 99, hits: [], food: [0, 1], points: 70, active: [12], energy: 100, weapon: 4151,
    x: 3108, z: 3753, foeX: 3108, foeZ: 3752, overhead: 8,
    foe: { index: 2, distance: 1, weapon: 4151 },
    pack: [[2, 561, 200], [3, 556, 200], [4, 2417, 1]]
} as MobileView;
const idle = () => null;

test('Following has no effect on ordinary duels', () => {
    for (const mode of ['control', 'follow'] as const)
        expect(variant(mode, idle, { changes: 0 })).toBe(idle);
});

test('Staff only appears on the input before the next expected whip swing', () => {
    const act = variant('staff', idle, { changes: 0 });
    expect(act(1, { ...v, swing: 4151 } as MobileView)).toBeNull();
    expect(act(2, v)).toBeNull();
    expect(act(3, v)).toEqual({ equip: 2417, slot: 4 });
    expect(act(4, { ...v, weapon: 2417, pack: [[4, 4151, 1]] } as MobileView)).toEqual({ equip: 4151, slot: 4 });
    expect(act(5, v)).toBeNull();
    expect(reactiveMage()(1, v)).toEqual({ pray: 14 });
});

test('Only a cast triggers restoration, one piece per input', () => {
    const act = variant('restore', idle, { changes: 0 });
    const robe = { ...v, pack: [...v.pack!, [5, 2503, 1], [6, 4087, 1]] } as MobileView;
    expect(act(0, robe)).toBeNull();
    const pack = [[2,561,196], [3,556,200], [5,2503,1], [6,4087,1]];
    expect(act(1, { ...v, pack } as MobileView)).toEqual({ equip: 2503, slot: 5 });
    expect(act(2, { ...v, pack: pack.filter(a => a[1] !== 2503) } as MobileView)).toEqual({ equip: 4087, slot: 6 });
    expect(act(4, { ...v, pack } as MobileView)).toBeNull();
});

test('Late position choices stop when the opponent moves and respect protection', () => {
    for (const [mode, expected] of [['south', {walk:[3108,3747]}], ['direct',{attack:2}], ['under',{walk:[3108,3752]}]] as const) {
        const act = variant(mode, idle, { changes: 0 });
        expect(act(1, { ...v, impact: true, overhead: 32 } as MobileView)).toBeNull();
        expect(act(8, v)).toBeNull();
        expect(act(9, v)).toEqual(expected);
        expect(act(10, { ...v, foeZ: 3750 } as MobileView)).toBeNull();
    }
});

test('A shared tile, one step out, a whip and a return', () => {
    const act = variant('cycle', idle, { changes: 0 });
    const shared = { ...v, z: 3752, foe: { ...v.foe, distance: 0 } };
    expect(act(1, { ...v, impact: true, pack: [[2,561,196]] } as MobileView)).toEqual({ walk: [3108,3752] });
    expect(act(2, shared)).toBeNull();
    expect(act(4, shared)).toEqual({ walk: [3107,3752] });
    expect(act(5, v)).toEqual({ attack: 2 });
    expect(act(6, { ...v, swing: 4151 } as MobileView)).toEqual({ walk: [3108,3752] });
});

test('Superseding an input cannot cancel a meal', () => {
    const eat = () => ({ eat: 0 });
    for (const mode of ['south','direct','under','staff','cycle','restore'] as const) {
        const act = variant(mode, eat, { changes: 0 });
        expect(act(3, { ...v, impact: true } as MobileView)).toEqual(eat());
        expect(act(24, v)).toEqual(eat());
    }
});
