import { locomotion, movementSize } from '../tools/lockstep/v161.js';
import { tacticalHead, styles, width, type Sample } from '../tools/lockstep/v16.js';
import { loadoutArena, guidedArena, switchArena } from '../../webclient/src/bot/guided-candidate.js';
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

const switchConfig = {
    mode: 'deathmatch' as const,
    seat: 0 as const,
    opponent: 23,
    map: { walk: () => true, sight: () => true }
};
test('v15.3 treats hidden quest state as unverified and stops after a failed attempt', () => {
    const v = kit([1305], 4675);
    v.quest = () => undefined;
    const m = loadoutManager(undefined, true);
    const order = { extras: [{ equip: 1305, slot: 0 }], primary: attack.primary };
    for (let t = 0; t < 6; t++) {
        const observed = m.observe(t, v);
        expect(observed.canWear(1305)).toBe(t < 3);
        const next = m.plan(t, observed, order, false);
        expect(next.extras.length).toBe(+(t === 0));
        expect(next.primary).toBeNull();
    }
    expect(denied(1305, {}, levels, () => 5, true)).toContain('quest');
    expect(denied(1305, { noWeapons: true }, levels, () => undefined, true)).toContain('duel');
});
test('v15.3 scores a staff swing as melee and pre-gears during the held cooldown', () => {
    const v = kit([3140, 1305], 1383);
    v.worn![4] = 4091;
    v.incomingStyle = 'melee';
    const m = loadoutManager(undefined, true);
    expect(m.plan(0, m.observe(0, v), attack, false).extras).toEqual([{ equip: 3140, slot: 0 }]);
    const under = kit([3140, 1305], 1383);
    under.worn![4] = 4091;
    under.foe.distance = 0;
    under.freezeLeft = 12;
    under.quest = () => undefined;
    const gear = loadoutManager(undefined, true);
    const walk = { extras: [], primary: { walk: [3107, 3753] as [number, number] } };
    const result = gear.plan(0, gear.observe(0, under), walk, false, 3);
    expect(result.primary).toEqual(walk.primary);
    expect(result.extras).toEqual([
        { equip: 1305, slot: 1 },
        { equip: 3140, slot: 0 }
    ]);
    expect(gear.plan(1, gear.observe(1, under), walk, false, 2).extras).toHaveLength(0);
    const other = loadoutManager(undefined, true);
    expect(other.plan(0, other.observe(0, under), { extras: [], primary: { eat: 1 } }, false, 3).extras).toEqual([]);
});
test('v15.3 swaps torso and removes casting penalties within space and action limits', () => {
    for (const free of [0, 1, 2]) {
        const v = kit([4091, ...Array(27 - free).fill(1931)], 1383);
        v.worn![4] = 3140;
        v.worn![5] = 1201;
        v.worn![0] = 1163;
        const m = loadoutManager(undefined, true);
        const next = m.plan(0, m.observe(0, v), { primary: { cast: 23, component: 1592 }, extras: [] }, false);
        expect(next.extras).toEqual([
            { equip: 4091, slot: 0 },
            ...[
                { remove: 1201, slot: 5 },
                { remove: 1163, slot: 0 }
            ].slice(0, free)
        ]);
    }
});
test('v15.3 requires a confirmed dragon longsword, energy, adjacency and duel permission before Cleave', () => {
    for (const [weapon, energy, noSpecial, armed, gap, expected] of [
        [1305, 25, false, false, 1, true],
        [1305, 24, false, false, 1, false],
        [1305, 100, true, false, 1, false],
        [1305, 100, false, true, 1, false],
        [1305, 100, false, false, 2, false],
        [1383, 100, false, false, 1, false]
    ] as const) {
        const v = kit(weapon === 1305 ? [] : [1305], weapon);
        v.energy = energy;
        v.armed = armed;
        v.foe.distance = gap;
        v.rules = { noSpecial };
        const orders = switchArena(switchConfig).step(0, v);
        expect(orders.extras.some(a => a && 'special' in a && a.cleave)).toBe(expected);
        if (expected) expect(orders.primary).toEqual(attack.primary);
    }
});
test('v15.3 coalesces cast animation and late rune debit, then accepts a fresh swing', () => {
    const seen: number[] = [];
    const actor = switchArena({ ...switchConfig, traceExecution: event => seen.push(event.readyIn) });
    const v = kit([561, 557], 1383);
    v.pack![0][2] = 20;
    v.pack![1][2] = 40;
    for (let t = 0; t <= 7; t++) {
        if (t === 2) v.pack![0][2] -= 4;
        actor.step(t, {
            ...v,
            signals: { animation: t === 1 ? 710 : undefined },
            usedWeapon: t === 1 ? 4675 : t === 6 ? 1305 : undefined
        });
    }
    expect(seen.slice(1)).toEqual([4, 3, 2, 1, 0, 4, 3]);
});

test('v15.3 keeps a lone defensive shield and leaves a one-click whip switch for the strike', () => {
    const v = kit([4151], 1383);
    v.worn![5] = 1185;
    const gear = loadoutManager(undefined, true);
    const cast = { primary: { cast: 23, component: 1582 }, extras: [] };
    expect(gear.plan(0, gear.observe(0, v), cast, false).extras).toEqual([]);
    v.foe.distance = 0;
    v.freezeLeft = 12;
    expect(gear.plan(1, gear.observe(1, v), { primary: null, extras: [] }, false, 3).extras).toEqual([]);
    const swap = { primary: attack.primary, extras: [{ equip: 4151, slot: 0 }] };
    v.foe.distance = 1;
    expect(gear.plan(4, gear.observe(4, v), swap, false)).toEqual(swap);
});

test('v16 scores legal alternatives independently and preserves the assigned target and prayer', () => {
    const v = kit([1383, 561, 557], 1305);
    v.pack![1][2] = 40;
    v.pack![2][2] = 50;
    v.energy = 100;
    v.freezeLeft = -10;
    const weights = Array(width * styles.length).fill(0);
    weights[width * 2] = 5;
    weights[width * 4] = 4;
    const decide = tacticalHead(switchConfig, { weights });
    const base = { primary: attack.primary, extras: [{ pray: 14 }] };
    const cast = decide(v, base);
    expect(cast).toEqual({ primary: { cast: 23, component: 1592 }, extras: [{ pray: 14 }, { equip: 1383, slot: 0 }] });
    expect(decide(v, cast)).toEqual(cast);
    expect(decide({ ...v, freezeLeft: 8 }, base).extras).toEqual([{ pray: 14 }, { special: true, cleave: true }]);
    expect(decide({ ...v, rules: { noSpecial: true, noMagic: true } }, base)).toBe(base);
    expect(decide({ ...v, rules: { noMagic: true } }, base).extras).toEqual([{ pray: 14 }, { special: true, cleave: true }]);
    expect(decide({ ...v, energy: 20, rules: { noMagic: true } }, base)).toBe(base);
    expect(decide({ ...v, armed: true }, base)).toBe(base);
    expect(decide({ ...v, canWear: () => false, energy: 0 }, base)).toBe(base);
    expect(decide({ ...v, pack: [], energy: 0 }, base)).toBe(base);
});

test('v16 rejects malformed checkpoints and leaves recovery movement, eating and idle turns unchanged', () => {
    const v = kit([1383], 1305);
    v.energy = 100;
    expect(() => tacticalHead(switchConfig, { weights: [1] })).toThrow();
    expect(() => tacticalHead(switchConfig, { weights: Array(width * styles.length).fill(NaN) })).toThrow();
    const samples: Sample[] = [];
    const teacher = tacticalHead(switchConfig, { record: s => samples.push(s) });
    for (const primary of [null, { walk: [3108, 3753] as [number, number] }, { eat: 1 }]) {
        const orders = { extras: [], primary };
        expect(teacher(v, orders)).toBe(orders);
    }
    expect(samples).toHaveLength(0);
    expect(teacher(v, attack)).toBe(attack);
    expect(samples[0].action).toBe(0);
    expect(samples[0].x).toHaveLength(width);
    expect(samples[0].mask).toBe(17);
});

test('v16.1 revision respects collision, frozen and restricted movement, special attacks and committed actions', () => {
    const weights = Array(movementSize).fill(0);
    weights[0] = 100;
    const map = {
        ...switchConfig.map,
        walk: (_l: number, _x: number, _z: number, x: number, z: number) => x === 3108 && z === 3753
    };
    const act = locomotion({ ...switchConfig, map }, { weights });
    const v = kit([]);
    const idle: Orders = { primary: null, extras: [] };
    expect(act(v, idle, 3, false).primary).toEqual({ walk: [3108, 3753] });
    expect(act(v, idle, 3, true)).toBe(idle);
    expect(act({ ...v, rules: { noMovement: true } }, idle, 3, false)).toBe(idle);
    expect(act({ ...v, armed: true }, idle, 3, false)).toBe(idle);
    const protectedOrders: Orders[] = [
        attack,
        { primary: { eat: 0 }, extras: [] },
        { primary: { cast: 23, component: 1582 }, extras: [] }
    ];
    for (const order of protectedOrders) expect(act(v, order, 3, false)).toBe(order);
    const blocked = locomotion({ ...switchConfig, map: { ...map, walk: () => false } }, { weights });
    expect(blocked(v, idle, 3, false)).toBe(idle);
});

test('v16.1 validates movement parameters and reproduces independent training streams', () => {
    const weights = Array(movementSize).fill(0);
    expect(() => locomotion(switchConfig, { weights: [] })).toThrow();
    expect(() => locomotion(switchConfig, { weights, temperature: 0 })).toThrow();
    expect(() => locomotion(switchConfig, { weights, temperature: NaN })).toThrow();
    const sample = () => {
        const decisions: boolean[] = [];
        const act = locomotion(switchConfig, {
            weights,
            random: 7,
            record: (changed, gradient) => {
                expect(gradient).toHaveLength(movementSize);
                expect(gradient!.every(Number.isFinite)).toBe(true);
                decisions.push(changed);
            }
        });
        const orders = Array.from({ length: 16 }, () => act(kit([]), { primary: null, extras: [] }, 3, false));
        expect(new Set(decisions).size).toBe(2);
        return orders;
    };
    expect(sample()).toEqual(sample());
});
