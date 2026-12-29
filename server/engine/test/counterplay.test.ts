import { expect, test } from 'bun:test';
import { counterplay, type Method } from '../tools/lockstep/counterplay.js';
import type { MobileAction, MobileView } from '../tools/lockstep/tactics.js';
import { spawn, supplies, type Kit } from '../tools/lockstep/gear.js';

const v = {
    hp: 99,
    maxHp: 99,
    hits: [],
    food: [0, 1],
    points: 70,
    active: [12],
    energy: 100,
    weapon: 4151,
    x: 3108,
    z: 3753,
    foeX: 3108,
    foeZ: 3752,
    overhead: 8,
    worn: [-1, -1, -1, 4151, 2503, 3842, -1, 4087],
    foe: { index: 2, distance: 1, weapon: 4151 },
    pack: [
        [2, 561, 200],
        [3, 556, 200],
        [4, 2417, 1],
        [5, 4091, 1],
        [6, 4093, 1],
        [7, 565, 400],
        [8, 554, 800],
        [9, 1249, 1],
        [10, 555, 250],
        [11, 557, 250]
    ]
} as MobileView;
const idle = () => null;
const cast = { cast: 2, component: 1192 };
function setup(method: Method, base: (t: number) => MobileAction = idle) {
    const queue: MobileAction[] = [];
    const decide = counterplay(method, base, { changes: 0 }, a => queue.push(a));
    return { queue, step: (t: number, data: Partial<MobileView> = {}) => decide(t, { ...v, ...data }) };
}

test('Optional gear and mid-depth spawn stay local to this fixture', () => {
    const kit: Kit = { worn: { 3: 4151 }, spare: 1231, field: true, deep: true };
    expect(supplies(kit).some(s => s.id === 1249)).toBe(false);
    const study = { ...kit, studyLevel: 22 as const };
    expect(supplies(study).at(-1)?.id).toBe(1249);
    expect(spawn(study, 1)).toEqual({ x: 3102, z: 3689 });
    expect(spawn(kit, 1).z).toBe(3753);
});

test('Conceal stages a staff and sends three real gear inputs with the spell', () => {
    const { queue, step } = setup('conceal', t => (t === 0 ? { equip: 2417, slot: 4 } : t === 1 ? cast : null));
    expect(step(0)).toBeNull();
    expect(queue).toHaveLength(0);
    expect(step(1)).toEqual(cast);
    expect(queue).toEqual([
        { equip: 4091, slot: 5 },
        { equip: 4093, slot: 6 },
        { equip: 2417, slot: 4 }
    ]);
    step(2, {
        weapon: 2417,
        pack: [
            [5, 2503, 1],
            [6, 4087, 1],
            [4, 4151, 1]
        ]
    });
    expect(queue.slice(3)).toEqual([
        { equip: 2503, slot: 5 },
        { equip: 4087, slot: 6 },
        { equip: 4151, slot: 4 }
    ]);
});

test('Both timing controls delay the same spell by one decision', () => {
    for (const method of ['earlyKit', 'lateKit'] as const) {
        const { queue, step } = setup(method, () => cast);
        expect(step(1)).toBeNull();
        expect(queue.length).toBe(method === 'earlyKit' ? 3 : 0);
        expect(step(2)).toEqual(cast);
    }
});

test('Step out only during a visible hold, select magic or whip by overhead', () => {
    for (const method of ['peek', 'commit'] as const) {
        const { step } = setup(method);
        expect(step(1)).toBeNull();
        expect(step(2, { impact: true })).toEqual({ equip: 2417, slot: 4 });
        expect(step(3, { weapon: 2417, pack: [...v.pack!, [12, 4151, 1]], overhead: 32 })).toEqual(
            method === 'peek' ? { equip: 4151, slot: 12 } : cast
        );
        expect(step(4, { foeZ: 3751 })).toBeNull();
    }
});

test('Two ignored displays pause feinting and a later response resets the count', () => {
    const { step } = setup('adapt');
    for (const t of [1, 5]) {
        step(t, { swing: 4151 });
        expect(step(t + 2)).toEqual({ equip: 2417, slot: 4 });
        expect(step(t + 3, { weapon: 2417, pack: [...v.pack!, [11, 4151, 1]] })).toEqual({ equip: 4151, slot: 11 });
    }
    step(9, { swing: 4151 });
    expect(step(11)).toEqual({ cast: 2, component: 1189 });
    step(33, { swing: 4151 });
    expect(step(35)).toEqual({ equip: 2417, slot: 4 });
    step(37, { swing: 4151, overhead: 32 });
    expect(step(39)).toEqual({ equip: 2417, slot: 4 });
});

test('Route waits for southward departure and never cuts the lava turn', () => {
    const { step } = setup('route');
    expect(step(1)).toBeNull();
    expect(step(2, { foeZ: 3751 })).toBeNull();
    expect(step(3, { foeZ: 3750 })).toEqual({ cast: 2, component: 1592 });
    step(4, { foeZ: 3739, impact: true });
    expect(step(25, { foeZ: 3739 })).toEqual({ equip: 2417, slot: 4 });
});

test('One offensive spear switch, recovery only after observed displacement', () => {
    const { step } = setup('spear');
    expect(step(6)).toEqual({ equip: 1249, slot: 9 });
    expect(step(7, { weapon: 1249 })).toEqual({ special: true });
    expect(step(8, { weapon: 1249, armed: true })).toEqual({ attack: 2 });
    expect(step(10)).toBeNull();
    const recover = setup('recover').step;
    expect(recover(6)).toBeNull();
    recover(7, { shoved: true });
    expect(recover(11, { foe: { ...v.foe, distance: 2 } })).toEqual({ cast: 2, component: 1592 });
});
