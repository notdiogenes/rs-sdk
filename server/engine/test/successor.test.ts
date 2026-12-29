import { expect, test } from 'bun:test';
import { decisionLog, enabled, stairDecision, state, successor, type Successor } from '../tools/lockstep/successor.js';
import type { MobileAction, MobileView } from '../tools/lockstep/tactics.js';

const model: Successor = {
    step: { key: 'tick', min: 0, below: false },
    stairs: { key: 'reserve', min: 40, below: false },
    delay: true
};
const view = {
    hp: 99,
    maxHp: 99,
    hits: [],
    food: [0, 1],
    points: 70,
    active: [12],
    energy: 100,
    weapon: 4151,
    breakContact: true,
    x: 3108,
    z: 3753,
    foeX: 3108,
    foeZ: 3753,
    overhead: 8,
    worn: [-1, -1, -1, 4151, 2503, 3842, -1, 4087],
    foe: { index: 2, distance: 0, weapon: 4151 },
    pack: [
        [2, 561, 200],
        [3, 556, 200],
        [4, 2417, 1],
        [5, 4091, 1],
        [6, 4093, 1],
        [7, 565, 400],
        [8, 554, 800]
    ]
} as MobileView;
const bind = { cast: 2, component: 1592 };
function make(dm = false, base: (t: number) => MobileAction = () => null) {
    const detail = decisionLog();
    const packets: MobileAction[] = [];
    const decide = successor(model, dm, base, { changes: 0 }, detail, a => packets.push(a));
    return {
        detail,
        packets,
        step: (t: number, additional: Partial<MobileView> = {}) => decide(t, { ...view, ...additional })
    };
}

test('Stairs use the last visible state, counting supplies and checking health again', () => {
    const log = decisionLog();
    const go = stairDecision(model, log);
    expect(go(15, { ...view, hp: 21, food: [1] })).toBe(true);
    expect(go(20, { ...view, hp: 20 })).toBe(false);
    expect(go(25, { ...view, hp: 39, food: [] })).toBe(false);
    expect(go(33, { ...view, hp: 40, food: [] })).toBe(true);
    expect(log.climb?.reserve).toBe(41);
    expect(log.follows).toBe(2);
    expect(enabled(state(4, view), { key: 'tick', min: 4, below: true })).toBe(false);
});

test('One southward tile or an unconfirmed catch never starts step-outs', () => {
    const { step, detail } = make();
    step(0);
    step(1, { foeZ: 3752, impact: true });
    step(2, { foeZ: 3751 });
    expect(detail.hold).toBeUndefined();
    expect(detail.steps).toBe(0);
});

test('Exit a shared tile before a concealed cast and stop on target movement', () => {
    const { step, packets, detail } = make();
    step(0);
    const close = { z: 3751, foeZ: 3751 };
    expect(step(4, { ...close, impact: true })).toEqual({ walk: [3108, 3750] });
    expect(step(5, { foeZ: 3751, z: 3750, foe: { ...view.foe, distance: 1 } })).toEqual({ cast: 2, component: 1192 });
    expect(packets.map(a => (a && 'equip' in a ? a.equip : 0))).toEqual([4091, 4093, 2417]);
    expect(step(6, { z: 3750, foeZ: 3750 })).toBeNull();
    expect(detail.spells).toBe(1);
});

test('Movement never overrides a meal, a rebind or an armed special', () => {
    for (const a of [{ eat: 0 }, bind, { special: true }] as MobileAction[]) {
        const { step } = make(false, () => a);
        step(0);
        expect(step(3, { foeZ: 3751, impact: true })).toEqual(a);
    }
    const { step } = make();
    step(0);
    expect(step(3, { foeZ: 3751, impact: true, armed: true })).toBeNull();
});

test('Leave the last four ticks of a hold to Pursuit', () => {
    const { step } = make();
    step(0);
    const held = { z: 3751, foeZ: 3751, overhead: 32 };
    step(1, { ...held, impact: true });
    expect(step(8, held)).toEqual({ walk: [3108, 3750] });
    expect(step(9, held)).toBeNull();
});

test('The fixed feint stays visible in Deathmatch while the spell kit stays hidden', () => {
    const v = { foe: { ...view.foe, distance: 1 } };
    const dm = make(true, t => (t === 6 ? bind : null));
    const escape = make(false);
    for (const a of [dm, escape]) a.step(1, { ...v, swing: 4151 });
    expect(dm.step(3, v)).toEqual({ equip: 2417, slot: 4 });
    expect(escape.step(3, v)).toBeNull();
    expect(dm.step(6, v)).toBeNull();
    expect(dm.packets).toHaveLength(0);
    expect(dm.step(7, v)).toEqual(bind);
    expect(dm.packets).toHaveLength(3);
});

test('Only a committed Deathmatch follow drops the stale cast and feint', () => {
    for (const dm of [false, true]) {
        const detail = decisionLog();
        const model2 = { ...model, reacquire: true };
        const decide = successor(
            model2,
            dm,
            t => (t === 2 ? bind : null),
            { changes: 0 },
            detail,
            () => {}
        );
        const far = { ...view, foe: { ...view.foe, distance: 3 } };
        expect(decide(2, far)).toEqual(dm ? null : bind);
        const climb = stairDecision(model2, detail);
        expect(climb(2, far)).toBe(true);
        expect(decide(5, far)).toEqual(dm ? { cast: 2, component: 1192 } : null);
        expect(decide(8, view)).toEqual(dm ? { attack: 2 } : null);
    }
});

test('A rejected chase leaves ordinary Deathmatch timing intact', () => {
    const detail = decisionLog();
    const model2 = { ...model, reacquire: true };
    const decide = successor(
        model2,
        true,
        () => bind,
        { changes: 0 },
        detail,
        () => {}
    );
    const low = { ...view, hp: 20, foe: { ...view.foe, distance: 3 } };
    expect(stairDecision(model2, detail)(3, low)).toBe(false);
    expect(decide(6, low)).toBeNull();
    expect(decide(7, low)).toEqual(bind);
});

test('A southbound target gets a bundled first-legal rebind only after a visible catch', () => {
    for (const protectedMagic of [false, true]) {
        for (const mode of ['run', 'turn', 'heal', 'armed', 'noRunes', 'noImpact']) {
            const detail = decisionLog();
            const packets: MobileAction[] = [];
            const decide = successor(
                { ...model, recast: true },
                false,
                t => (t > 4 && mode === 'heal' ? { eat: 0 } : null),
                { changes: 0 },
                detail,
                a => packets.push(a)
            );
            decide(0, view);
            const hold = {
                ...view,
                foeZ: 3751,
                z: 3751,
                impact: mode !== 'noImpact',
                overhead: protectedMagic ? 32 : 8
            };
            decide(4, hold);
            const ready = 4 + (protectedMagic ? 16 : 28);
            const released = {
                ...view,
                foeZ: mode === 'turn' ? 3752 : 3748,
                foe: { ...view.foe, distance: 5 },
                armed: mode === 'armed',
                pack: mode === 'noRunes' ? view.pack : [...view.pack!, [9, 555, 50], [10, 557, 50]]
            };
            const before = decide(ready - 1, released);
            expect(before).not.toEqual(bind);
            packets.length = 0;
            const a = decide(ready, released);
            if (mode === 'run') {
                expect(a).toEqual(bind);
                expect(packets).toHaveLength(3);
            } else {
                expect(a).toEqual(mode === 'heal' ? { eat: 0 } : null);
            }
        }
    }
});
