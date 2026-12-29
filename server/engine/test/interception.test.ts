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

test('chase magic waits for sustained melee protection and respects Entangle priority', () => {
    const decide = intercept({ ...rush, strike: 'guard', guardTicks: 5 });
    const apply = (t: number, count: number) =>
        decide(t, { ...base, impact: t === 1 }, 0, () => {}, count);
    expect(apply(0, 5)).toEqual({ cast: 2, component: 1592 });
    expect(apply(1, 4)).toEqual({ attack: 2 });
    expect(apply(2, 5)).toEqual({ cast: 2, component: 1192 });
});

test('local step needs a free exit, cooldown, time and a visible impact', () => {
    const decide = intercept({ ...rush, localStep: true, walkable: () => true });
    const tick = (t: number, ready: number) => decide(t, { ...base, impact: t === 1 }, ready, () => {});
    expect(tick(0, 5)).toBeNull();
    expect(tick(1, 5)).toEqual({ walk: [3099, 3689] });
    expect(tick(2, 3)).toEqual({ attack: 2 });
    expect(tick(20, 23)).toEqual({ attack: 2 });
    const blocked = intercept({ ...rush, localStep: true, walkable: () => false });
    expect(blocked(1, { ...base, impact: true }, 5, () => {})).toEqual({ attack: 2 });
});

test('conditional binding resumes after movement', () => {
    const decide = intercept({ ...rush, conditional: true });
    for (let t = 0; t < 4; t++) decide(t, base, 5, () => {});
    expect(decide(4, base, 4, () => {})).toEqual({ attack: 2 });
    expect(decide(5, { ...base, foeZ: 3688 }, 4, () => {})).toEqual({ cast: 2, component: 1592 });
});

test('predicted melee needs a visible whip and closing movement at range', () => {
    const { packets, tick } = play({ ...rule, predictMelee: true });
    const closing = (t: number, distance: number) =>
        tick(t, { ...base, foe: { ...base.foe, distance, weapon: 4151 } });
    closing(0, 3);
    expect(packets).not.toContainEqual({ pray: 14 });
    closing(1, 2);
    expect(packets).toContainEqual({ pray: 14 });
});

const freeze = { guard: 3, range: 10, goal: 20, tail: 4 };
const lead = (amount: number) => ({ lead: amount, under: 4, still: 4 });

test('hold strike uses the reserve swing since impact and leaves the last four ticks to pursuit', () => {
    const requests: number[] = [];
    const decide = intercept({ ...rush, freeze }, t => requests.push(t));
    const tick = (t: number, hp: number, guarded = 3) =>
        decide(t, { ...base, impact: t === 1 }, 0, () => {}, guarded, lead(hp));
    expect(tick(0, 70)).toEqual({ cast: 2, component: 1592 });
    expect(tick(1, -12, 2)).toEqual({ attack: 2 });
    expect(kitAction(tick(2, 7))).toEqual({ cast: 2, component: 1190 });
    expect(tick(8, 8)).toEqual({ attack: 2 });
    expect(tick(19, 5)).toEqual({ cast: 2, component: 1192 });
    expect(tick(20, 5)).toEqual({ attack: 2 });
    expect(tick(29, 5)).toEqual({ cast: 2, component: 1592 });
    expect(requests).toEqual([2, 19]);
});

test('no hold override after movement, in Deathmatch, on magic protection, or without a valid strike', () => {
    for (const change of [{ foeZ: 3688 }, { breakContact: false }, { overhead: 32 }, { pack: [] },
        { foe: { ...base.foe, distance: 10 } }]) {
        const decide = intercept({ ...rush, freeze });
        decide(0, { ...base, impact: true }, 2, () => {}, 3, lead(0));
        expect(decide(2, { ...base, ...change }, 2, () => {}, 3, lead(0))).toEqual({ attack: 2 });
    }
});

test('walk-under and cooldown retain their priority during a freeze', () => {
    const decide = intercept({ ...rush, freeze, localStep: true, walkable: () => true });
    expect(decide(1, { ...base, impact: true }, 5, () => {}, 4, lead(0))).toEqual({ walk: [3099, 3689] });
    expect(decide(2, { ...base, foe: { ...base.foe, distance: 0 } }, 5, () => {}, 4, lead(0))).toBeNull();
});
