import { expect, test } from 'bun:test';
import { hunter, leadTile, runner } from '../tools/lockstep/breakaway.js';
import type { MobileView } from '../tools/lockstep/tactics.js';

const v = {
    hp: 99, hits: [], food: [0, 1], points: 70, active: [12], energy: 100, weapon: 2417,
    breakContact: true, x: 3108, z: 3753, foeX: 3108, foeZ: 3751,
    foe: { index: 2, distance: 2 }, pack: [[1, 561, 200], [2, 555, 250], [3, 557, 250]]
} as MobileView;

test('A lead stops at a bend or the Wilderness boundary', () => {
    expect(leadTile(v, 5)).toEqual([3108, 3746]);
    expect(leadTile({ ...v, foeZ: 3741 }, 5)).toEqual([3108, 3739]);
    expect(leadTile({ ...v, foeX: 3107 }, 5)).toBeUndefined();
    expect(leadTile({ ...v, breakContact: false, foeZ: 3522 }, 5)).toEqual([3108, 3520]);
});

test('Each runner orders a walk even when it can eat on its departure tick', () => {
    for (const [name, t] of [['immediate', 1], ['short', 12], ['reactive', 24]] as const) {
        const decide = runner(name);
        expect(decide(t, { ...v, hp: 20 })).toEqual({ walk: [3108, 3739] });
        expect(decide(t + 1, { ...v, hp: 20 })).toEqual({ eat: 0 });
    }
});

test('The control is unchanged, and the challenger needs observed movement', () => {
    const base = () => ({ pray: 12 });
    expect(hunter('frontier', base)).toBe(base);
    const decide = hunter('repeat', base);
    expect(decide(0, v)).toEqual(base());
    expect(decide(1, v)).toEqual(base());
    expect(decide(2, { ...v, foeZ: 3749 } as MobileView)).toEqual({ cast: 2, component: 1592 });
});

test('Reservation waits through five immunity ticks and reacts to either duration', () => {
    for (const duration of [12, 24]) {
        const decide = hunter('reserve', () => null);
        decide(0, { ...v, foeZ: 3753 } as MobileView);
        decide(1, { ...v, impact: true, overhead: duration === 12 ? 32 : 8 } as MobileView);
        for (let t = 1 + duration; t < duration + 6; t++) expect(decide(t, v)).toBeNull();
        expect(decide(duration + 6, v)).toEqual({ cast: 2, component: 1592 });
    }
});

test('Conventional reservation stays in melee through the hold and prepares the staff at thaw', () => {
    const whip = {
        ...v, weapon: 4151, z: 3752, foe: { ...v.foe, distance: 1 },
        pack: [...v.pack!, [4, 2417, 1]]
    } as MobileView;
    for (const duration of [12, 24]) {
        const plain = hunter('repeat', () => null);
        const held = hunter('repeatReserve', () => null);
        for (const decide of [plain, held]) {
            decide(0, { ...whip, foeZ: 3753 } as MobileView);
            for (let t = 1; t <= duration; t++) {
                const frame = { ...whip, impact: t === 1, overhead: duration === 12 ? 32 : 8 };
                expect(decide(t, frame)).toEqual({ attack: 2 });
            }
        }
        const thaw = 1 + duration;
        expect(plain(thaw, whip)).toEqual({ attack: 2 });
        expect(held(thaw, whip)).toEqual({ equip: 2417, slot: 4 });
        for (let t = thaw + 1; t < thaw + 5; t++) expect(held(t, v)).toBeNull();
        expect(held(thaw + 5, v)).toEqual({ cast: 2, component: 1592 });
    }
});

test('Pursuit latches on two tiles of net retreat, with a tick 10 cutoff', () => {
    const base = () => ({ pray: 12 });
    for (const t of [10, 11]) {
        const decide = hunter('selective', base);
        const at = (foeZ: number, impact = false) => ({ ...v, foeZ, impact, overhead: 32 } as MobileView);
        expect(decide(0, at(3753))).toEqual(base());
        expect(decide(1, at(3754))).toEqual(base());
        expect(decide(2, at(3753))).toEqual(base());
        expect(decide(3, at(3752))).toEqual(base());
        expect(decide(t, at(3751, true))).toEqual({ attack: 2 });
        expect(decide(t + 12, at(3750))).toEqual(t === 10 ? null : { attack: 2 });
        expect(decide(t + 17, at(3749))).toEqual({ cast: 2, component: 1592 });
    }
    const edge = hunter('selective', base);
    edge(0, v);
    expect(edge(1, { ...v, breakContact: false, foeZ: 3749 } as MobileView)).toEqual(base());
});

test('Protection switches independently of the first walk order', () => {
    const view = { ...v, active: [], foe: { ...v.foe, weapon: 811 } } as MobileView;
    for (const [prayer, id] of [['magic', 12], ['melee', 14], ['reactive', 13]] as const) {
        const decide = runner('immediate', prayer);
        expect(decide(0, view)).toEqual({ pray: id });
        expect(decide(1, view)).toEqual({ walk: [3108, 3739] });
    }
});
