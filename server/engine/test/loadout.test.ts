import { loadoutArena, guidedArena } from '../../webclient/src/bot/guided-candidate.js';
import { test, expect } from 'bun:test';
import { loadoutManager, denied, fits } from '../tools/lockstep/loadout.js';
import { supplies } from '../tools/lockstep/combat-loadout.js';
import { equipment } from '../tools/lockstep/equipment-data.js';
import type { CombatFrame, Orders } from '../tools/lockstep/full-combat.js';

const levels = [99, 99, 99, 99, 99, 70, 99];
const attack: Orders = { primary: { attack: 23 }, extras: [] };
function kit(ids: number[], weapon = 1305): CombatFrame {
    const worn = Array(14).fill(-1);
    worn[3] = weapon;
    return {
        x: 3107,
        z: 3753,
        foeX: 3108,
        foeZ: 3753,
        food: [],
        spare: -1,
        slot: -1,
        points: 0,
        active: [],
        hp: 99,
        maxHp: 99,
        dead: false,
        foe: { index: 23, distance: 1, hp: 99, maxHp: 99, weapon: 4151 },
        hits: [],
        overhead: 0,
        prayerLevel: 70,
        allowArea: false,
        authorized: true,
        worn,
        weapon,
        pack: ids.map((id, s) => [s, id, 1]),
        rules: {},
        canWear: () => true,
        levels,
        quest: () => 99,
        magic: 99,
        ancient: false
    };
}
test('catalog covers each wearable slot and validates both skills and quest flags', () => {
    expect([...new Set(Object.values(equipment).map(row => row[0]))].sort((a, b) => a - b)).toEqual([
        0, 1, 2, 3, 4, 5, 7, 9, 10, 12, 13
    ]);
    expect(denied(2503, {}, [99, 99, 99, 99, 69])).toContain('Ranged 70');
    expect(denied(2503, {}, [99, 39, 99, 99, 70])).toContain('Defence 40');
    expect(denied(1305, {}, levels, () => 5)).toContain('quest');
    expect(denied(1305, {}, levels, k => (k === 147 ? 6 : 0))).toBeUndefined();
    expect(denied(1708, { noEquipment: true }, levels)).toBeTruthy();
});
test('pick the best legal upgrade once, then verify on observation', () => {
    const trace: string[] = [];
    const manager = loadoutManager(s => trace.push(s));
    const v = kit([1725, 1708, 1731]);
    const step = (t: number) => manager.plan(t, manager.observe(t, v), attack, false);
    expect(step(0).extras).toEqual([{ equip: 1708, slot: 1 }]);
    expect(step(1).extras).toEqual([]);
    v.worn![2] = 1708;
    v.pack!.splice(1, 1);
    expect(step(2).extras).toEqual([]);
    expect(trace[2]).toContain('confirmed #1708');
});
test('unconfirmed gear is suppressed and never loops', () => {
    const manager = loadoutManager();
    const v = kit([1019]);
    for (let t = 0; t < 12; t++) {
        const orders = manager.plan(t, manager.observe(t, v), attack, false);
        expect(orders.extras.length).toBe(+(t === 0));
        expect(orders.primary).toEqual(attack.primary);
    }
});
test('full pack protects the shield and a two-handed bow excludes a shield', () => {
    const v = kit([841, 882, ...Array(26).fill(385)]);
    v.worn![5] = 1185;
    const m = loadoutManager();
    const frame = m.observe(0, v);
    expect(supplies(frame, frame).ranged).toEqual([]);
    expect(m.plan(0, frame, { extras: [{ equip: 841, slot: 0 }], primary: attack.primary }, false)).toEqual({
        extras: [],
        primary: null
    });
    v.pack!.pop();
    expect(supplies(frame, frame).ranged).toEqual([841]);
    const bow = kit([1185, 882, 892], 841);
    expect(fits(841, 892)).toBe(false);
    expect(m.plan(1, m.observe(1, bow), attack, false).extras).toEqual([{ equip: 882, slot: 1 }]);
    expect(m.plan(2, m.observe(2, bow), attack, false).primary).toBeNull();
});
test('rank by selected style and observed threat without overriding food or movement', () => {
    const v = kit([1127, 4091, 2503, 1019]);
    function choose(orders: Orders) {
        const m = loadoutManager();
        return m.plan(0, m.observe(0, v), orders, false).extras;
    }
    v.incomingStyle = 'melee';
    expect(choose(attack)[0]).toEqual({ equip: 1127, slot: 0 });
    expect(choose({ extras: [], primary: { cast: 23, component: 1582 } })[0]).toEqual({ equip: 4091, slot: 1 });
    v.incomingStyle = 'magic';
    expect(choose(attack)[0]).toEqual({ equip: 2503, slot: 2 });
    expect(choose({ extras: [], primary: { walk: [3, 4] } })).toEqual([]);
    expect(choose({ extras: [], primary: { eat: 0 } })).toEqual([]);
});
test('a refused weapon prerequisite cancels its dependent cast', () => {
    const v = kit([1383]);
    v.canWear = () => false;
    const m = loadoutManager();
    expect(
        m.plan(0, m.observe(0, v), { extras: [{ equip: 1383, slot: 0 }], primary: { cast: 23, component: 1582 } }, false)
    ).toEqual({ extras: [], primary: null });
});

for (const venue of ['arena', 'duel', 'wilderness']) {
    test(venue + ' · full controller equips legal upgrades across a full inventory and respects two-handed weapons', () => {
        const duel = venue === 'duel';
        const config = {
            mode: 'deathmatch' as const,
            seat: 0 as const,
            opponent: 23,
            safety: 50,
            map: { walk: () => true, sight: () => true },
            duel: duel
                ? { minZ: 3244, inside: (x: number, z: number) => x >= 3333 && x <= 3357 && z >= 3244 && z <= 3258 }
                : undefined
        };
        for (const weapon of [1305, 1319]) {
            const x = duel ? 3345 : 3107,
                z = duel ? 3250 : 3753;
            const v: CombatFrame = {
                ...kit([1185, 1708, 1019, 1725, 4089, ...Array(23).fill(1931)], weapon),
                x,
                z,
                foeX: x + 1,
                foeZ: z,
                allowArea: venue === 'arena',
                levels: [99, 99, 99, 99, 99, 70, 30],
                magic: 30,
                rules: { noPrayer: true }
            };
            const old = guidedArena(config).step(0, v);
            const next = loadoutArena(config).step(0, v);
            const sent = next.extras.flatMap(a => (a && 'equip' in a ? [a.equip] : [])).sort();
            expect(old.extras.some(a => a && 'equip' in a)).toBe(false);
            expect(next.primary).toEqual(old.primary);
            expect(sent).toEqual((weapon === 1305 ? [1019, 1185, 1708] : [1019, 1708]).sort());
        }
    });
}
