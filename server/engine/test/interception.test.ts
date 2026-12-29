import { expect, test } from 'bun:test';
import { intercept, type Intercept } from '../tools/lockstep/sara-chase.js';
import { kitAction, pressure, type Pressure } from '../tools/lockstep/saradomin.js';
import type { MobileAction, MobileView } from '../tools/lockstep/tactics.js';

const rush: Intercept = { lead: 0, prepare: 0, strike: 'never', reserve: false };
const rule: Pressure = { display: 3, cast: 'never', opener: true, closeGuard: true, guardTicks: 5 };
const base = {
    hp: 99,
    z: 3690,
    x: 3099,
    foeZ: 3689,
    foeX: 3099,
    active: [10, 11, 12],
    points: 70,
    overhead: 8,
    breakContact: true,
    foe: { index: 2, distance: 1, weapon: 2417 },
    pack: [
        [2, 2417, 1],
        [3, 4091, 1],
        [4, 4093, 1],
        [5, 556, 80],
        [6, 565, 80],
        [7, 554, 80],
        [8, 561, 80],
        [9, 555, 80],
        [10, 557, 80]
    ]
} as MobileView;

function play(policy = rule, fallback: MobileAction = null) {
    const packets: MobileAction[] = [];
    const tick = pressure(
        policy,
        () => fallback,
        [],
        a => packets.push(kitAction(a)),
        { changes: 0 }
    );
    return { packets, tick: (t: number, v = base) => kitAction(tick(t, v)) };
}

test('a staff display at contact does not draw protection away from melee', () => {
    const { packets, tick } = play();
    expect(tick(0)).toEqual({ attack: 2 });
    expect(packets).toContainEqual({ pray: 14 });
    const legacy = play({ display: 3, cast: 'never', opener: true });
    legacy.tick(0);
    expect(legacy.packets).not.toContainEqual({ pray: 14 });
});

test('a break in protection resets the five consecutive observations', () => {
    const { packets, tick } = play();
    for (let t = 0; t < 9; t++) {
        expect(tick(t, t === 4 ? { ...base, overhead: 32 } : base)).toEqual({ attack: 2 });
    }
    expect(tick(9)).toEqual({ cast: 2, component: 1190 });
    expect(packets.slice(-3)).toEqual([
        { equip: 3387, slot: 3 },
        { equip: 4093, slot: 4 },
        { equip: 2415, slot: 2 }
    ]);
});

test('southbound commitment requires two tiles in Escape and preserves food', () => {
    for (const escape of [false, true]) {
        const { tick } = play({ ...rule, intercept: rush });
        const view = { ...base, breakContact: escape };
        tick(0, view);
        expect(tick(1, { ...view, foeZ: 3688 })).toEqual({ attack: 2 });
        expect(tick(2, { ...view, foeZ: 3687 })).toEqual(escape ? { cast: 2, component: 1592 } : { attack: 2 });
    }
    const { tick } = play({ ...rule, intercept: rush }, { eat: 0 });
    tick(0);
    expect(tick(1, { ...base, foeZ: 3687 })).toEqual({ eat: 0 });
});

test('rush on cooldown, whip during the hold, recast after immunity', () => {
    for (const overhead of [8, 32]) {
        const next = intercept(rush);
        const swap = (_id: number) => {};
        const distant = { ...base, foe: { ...base.foe, distance: 4 }, z: 3693 };
        expect(next(0, distant, 0, swap)).toEqual({ cast: 2, component: 1592 });
        expect(next(1, distant, 5, swap)).toEqual({ walk: [3099, 3687] });
        expect(next(2, { ...distant, impact: true, overhead }, 5, swap)).toEqual({ walk: [3099, 3688] });
        const legal = 2 + (overhead === 32 ? 11 : 23) + 5;
        expect(next(legal - 1, base, 5, swap)).toEqual({ attack: 2 });
        expect(next(legal, base, legal, swap)).toEqual({ cast: 2, component: 1592 });
    }
});

test('avoid casting Entangle without supplies or against an out-of-range runner', () => {
    const next = intercept(rush);
    const swap = (_id: number) => {};
    expect(next(0, { ...base, pack: [] }, 0, swap)).toEqual({ attack: 2 });
    expect(next(1, { ...base, foe: { ...base.foe, distance: 10 } }, 0, swap)).toEqual({ walk: [3099, 3687] });
});
