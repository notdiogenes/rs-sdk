import { expect, test } from 'bun:test';
import { fullCombat, emptyOrders, type CombatConfig, type CombatFrame } from '../tools/lockstep/full-combat.js';
import { supplies } from '../tools/lockstep/combat-loadout.js';
import { spells } from '../tools/lockstep/combat-items.js';

const inside = (x: number, z: number) => x >= 3333 && x <= 3357 && z >= 3244 && z <= 3258;
const config: CombatConfig = {
    mode: 'escape',
    seat: 0,
    opponent: 23,
    duel: { minZ: 3244, inside },
    map: { walk: () => true, sight: () => true }
};
function frame(delta: Partial<CombatFrame> = {}): CombatFrame {
    const worn = Array(14).fill(-1);
    worn[3] = 1205;
    return {
        x: 3345,
        z: 3250,
        foeX: 3348,
        foeZ: 3250,
        weapon: 1205,
        worn,
        slot: 0,
        spare: 1381,
        pack: [
            [0, 1381, 1],
            [1, 562, 20],
            [2, 379, 1]
        ],
        food: [2],
        points: 70,
        active: [],
        dead: false,
        hp: 99,
        maxHp: 99,
        foe: { index: 23, distance: 3, hp: null, maxHp: null, weapon: 4151 },
        overhead: 0,
        hits: [],
        magic: 99,
        ancient: false,
        allowArea: false,
        prayerLevel: 70,
        rules: {},
        canWear: () => true,
        authorized: true,
        ...delta
    };
}
const bolt = spells.find(s => s.name === 'wind bolt')!.component;

test('Duel Arena floor, air staff rune substitution and slot-specific food', () => {
    const actor = fullCombat(config);
    const v = frame();
    const actions = actor.step(0, v);
    expect(actions.extras).toContainEqual({ equip: 1381, slot: 0 });
    expect(actions.primary).toEqual({ cast: 23, component: bolt });
    expect(supplies(v, v).healing).toBe(12);
    expect(actor.step(1, frame({ hp: 16 })).primary).toEqual({ eat: 2, id: 379 });
});

test('a missing permission, stale observation, departure or opponent change stops the encounter', () => {
    for (const next of [
        { authorized: false },
        { dead: true },
        { hp: 0 },
        { foeX: 3364 },
        { foe: { ...frame().foe, index: 24 } },
        { pack: undefined }
    ]) {
        const actor = fullCombat(config);
        expect(actor.step(0, frame(next))).toEqual(emptyOrders());
        expect(actor.step(1, frame())).toEqual(emptyOrders());
    }
    for (const t of [8, 10]) {
        const actor = fullCombat(config);
        expect(actor.step(8, frame()).primary).not.toBeNull();
        expect(actor.step(t, frame())).toEqual(emptyOrders());
    }
    const actor = fullCombat(config);
    actor.stop();
    expect(actor.step(0, frame())).toEqual(emptyOrders());
});

test('no food, prayer, movement, equipment, spells, special or attacks when rules prohibit them', () => {
    const blocked = frame({
        hp: 10,
        rules: {
            noMagic: true,
            noPrayer: true,
            noMovement: true,
            noMelee: true,
            noEquipment: true,
            noRanged: true,
            noFood: true,
            noSpecial: true
        }
    });
    expect(fullCombat(config).step(0, blocked)).toEqual(emptyOrders());
    for (const change of [
        { rules: { noEquipment: true } },
        { rules: { noMagic: true } },
        { magic: 1 },
        { canWear: () => false },
        { pack: [[0, 1381, 1]] }
    ]) {
        const v = frame(change);
        expect(supplies(v, v).magic).toHaveLength(0);
        expect(fullCombat(config).step(0, v).primary).toEqual({ attack: 23 });
    }
});

test('an observed staff cast consumes the next four ticks, then recheck the rune supply', () => {
    const actor = fullCombat(config);
    const v = frame({ castObserved: true, pack: [[0, 1381, 1]] });
    for (let t = 1; t <= 4; t++) {
        expect(actor.step(t, { ...v, castObserved: t === 1 }).primary).toBeNull();
    }
    expect(actor.step(5, frame({ pack: [[0, 1381, 1]] })).primary).toEqual({ attack: 23 });
});

test('ranged attacks require compatible ammunition and respect disabled movement', () => {
    const worn = frame().worn!;
    worn[3] = 841;
    const v = frame({ worn, weapon: 841, pack: [], food: [], rules: { noMovement: true } });
    expect(supplies(v, v).ranged).toHaveLength(0);
    worn[13] = 882;
    expect(fullCombat(config).step(0, v).primary).toEqual({ attack: 23 });
    expect(fullCombat(config).step(0, { ...v, foeX: 3354, foe: { ...v.foe, distance: 9 } }).primary).toBeNull();
});
test('offensive specials require energy, a compatible weapon and permission', () => {
    const v = frame({ weapon: 1215, pack: [], food: [], foeX: 3346, foe: { ...frame().foe, distance: 1 }, energy: 100 });
    v.worn![3] = 1215;
    expect(fullCombat(config).step(0, v).extras).toContainEqual({ special: true });
    for (const change of [{ energy: 24 }, { rules: { noSpecial: true } }, { armed: true }]) {
        expect(fullCombat(config).step(0, { ...v, ...change }).extras).not.toContainEqual({ special: true });
    }
});
test('an incoming style change on cooldown can switch protection', () => {
    const actor = fullCombat(config);
    expect(actor.step(0, frame({ incomingStyle: 'ranged' })).extras).toContainEqual({ pray: 13 });
    expect(actor.step(1, frame({ active: [13], castObserved: true, incomingStyle: 'magic' })).extras).toContainEqual({
        pray: 12
    });
});
test('no area permission limits the Ancient book to single-target ice', () => {
    const v = frame({
        ancient: true,
        pack: [
            [0, 555, 6],
            [1, 560, 4],
            [2, 565, 2]
        ],
        food: []
    });
    expect(supplies(v, v).magic[0].spell.component).toBe(12871);
    expect(supplies(v, { ...v, allowArea: true }).magic[0].spell.component).toBe(12891);
    expect(supplies(v, { ...v, magic: 1 }).magic).toHaveLength(0);
});
