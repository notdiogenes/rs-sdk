import { population } from '../tools/lockstep/population.js';
import { intervention } from '../tools/lockstep/intervention.js';
import { attackHold } from '../tools/lockstep/attack-hold.js';
import { rushRead } from '../tools/lockstep/rush-read.js';
import { timing } from '../tools/lockstep/timing.js';
import { castPressure, readRival, secondPhase } from '../tools/lockstep/hybrid.js';
import { offense } from '../tools/lockstep/style-offense.js';
import { selectLead } from '../tools/lockstep/single-strike.js';
import { pressureChoice, shouldPress } from '../tools/lockstep/offensive-release.js';
import { interception, selectIntercept } from '../tools/lockstep/intercept.js';
import { profile, probabilities, opponentForecast } from '../tools/lockstep/opponent.js';
import { response } from '../tools/lockstep/adaptive.js';
import { postFreezeChoice, reaction, walkUnder, stepLog } from '../tools/lockstep/walk-under.js';
import { DEEP, EDGE_Z, mapSquares, southStep } from '../tools/lockstep/arena-map.js';
import { pursuitController, pursuitState } from '../tools/lockstep/pursuit.js';
import { freezeDecision, state } from '../tools/lockstep/freeze.js';
import { fieldController } from '../tools/lockstep/field.js';
import { predictor } from '../tools/lockstep/forecast.js';
import { recorder } from '../tools/lockstep/experiment.js';
import { tactics, result, type MobileView } from '../tools/lockstep/tactics.js';
import { expect, test } from 'bun:test';
import { fighter, type View } from '../tools/lockstep/duel.js';
import { NpcList } from '../src/engine/entity/EntityList.js';
import type Npc from '../src/engine/entity/Npc.js';

const low: View = {
    dead: false,
    hp: 12,
    maxHp: 99,
    weapon: 1333,
    food: [4, 5],
    foe: { index: 2, distance: 1, weapon: 1333, hp: null, maxHp: null },
    hits: []
};

test('normal food: eat, resume, wait, eat again from another slot', () => {
    const play = fighter(50);
    expect(play(0, { ...low, hp: 99 })).toEqual({ attack: 2 });
    expect(play(1, low)).toEqual({ eat: 4 });
    const after = { ...low, food: [5], hp: 32 };
    expect(play(2, after)).toEqual({ attack: 2 });
    expect(play(3, after)).toBeNull();
    expect(play(4, after)).toEqual({ eat: 5 });
    expect(play(5, { ...low, food: [] })).toEqual({ attack: 2 });
    expect(play(8, { ...low, food: [] })).toBeNull();
    expect(low.foe.hp).toBeNull();
});

test('safety is per fighter and positive HP with a death animation ends decisions', () => {
    expect(fighter(0)(0, { ...low, hp: 40 })).toEqual({ attack: 2 });
    expect(fighter(100)(0, { ...low, hp: 40 })).toEqual({ eat: 4 });
    expect(fighter(100)(0, { ...low, hp: 1, dead: true })).toBeNull();
    expect(fighter(100)(0, { ...low, hp: 0 })).toBeNull();
    expect(() => fighter(-1)).toThrow();
    expect(() => fighter(101)).toThrow();
});

test('empty NPC iteration resumes after insert, removal and reset', () => {
    const list = new NpcList(16);
    const npc = {} as Npc;
    expect([...list]).toEqual([]);
    list.set(10, npc);
    expect([...list]).toEqual([npc]);
    list.remove(10);
    expect([...list]).toEqual([]);
    list.reset();
    expect(list.empty).toBe(true);
    list.set(8, npc);
    expect(list.empty).toBe(false);
    expect([...list]).toEqual([npc]);
});

test('learned second threshold uses only visible foe HP at the first meal', () => {
    for (const hp of [null, 45, 46]) {
        const play = fighter(100, [32, 74, 46]);
        expect(play(0, { ...low, hp: 99 })).toEqual({ attack: 2 });
        expect(play(1, { ...low, hp: 32, foe: { ...low.foe, hp } })).toEqual({ eat: 4 });
        const healed = { ...low, hp: 52, food: [5] };
        expect(play(2, healed)).toEqual({ attack: 2 });
        expect(play(3, healed)).toBeNull();
        expect(play(4, healed)).toEqual(hp === 45 ? { eat: 5 } : null);
    }
});

test('mobile retreat commits to the boundary and waits for a confirmed crossing', () => {
    const play = tactics({ eat: 44, finish: 35, advance: false, prayers: [14], flee: 17, close: 6, ahead: [0, 0] }, 0);
    const v = { ...low, x: 3091, z: 3525, food: [], points: 60, active: [14], slot: 0, spare: 1319 };
    expect(play(60, v)).toEqual({ walk: [3091, 3519] });
    expect(play(61, { ...v, z: 3523 })).toBeNull();
    expect(result([v, { ...v, z: 3520 }])).toBeNull();
    expect(result([v, { ...v, z: 3519 }])).toBe('exit');
    expect(
        result([
            { ...v, dead: true },
            { ...v, z: 3519 }
        ])
    ).toBe('ko');
    const other = tactics({ eat: 44, finish: 0, advance: false, prayers: [], flee: 17, ahead: [0, 0] }, 0);
    expect(other(60, { ...v, foe: { ...v.foe, hp: 10 } })).toEqual({ attack: 2 });
    expect(other(61, v)).toBeNull();
});

test('mobile policy observes prayer depletion, switches and uses the moved inventory slot', () => {
    const play = tactics({ eat: 32, finish: 40, prayers: [14], advance: true, flee: 0 }, 1);
    const v: MobileView = {
        ...low,
        hp: 90,
        x: 3093,
        z: 3525,
        slot: 2,
        spare: 1319,
        points: 70,
        active: [],
        foe: { ...low.foe, hp: 36 }
    };
    expect(play(0, v)).toEqual({ walk: [3092, 3525] });
    expect(play(1, v)).toEqual({ pray: 14 });
    expect(play(2, { ...v, active: [14] })).toEqual({ attack: 2 });
    expect(play(3, { ...v, points: 0 })).toEqual({ equip: 1319, slot: 2 });
    expect(play(10, { ...v, points: 0, weapon: 1319, spare: 1333, slot: 0 })).toEqual({ equip: 1333, slot: 0 });
});

test('a two-handed switch restores the actual main weapon and displaced shield', () => {
    const play = tactics({ eat: 32, finish: 40, prayers: [], advance: false, flee: 0 }, 0);
    const v: MobileView = {
        ...low,
        hp: 90,
        weapon: 4151,
        x: 3091,
        z: 3525,
        slot: 2,
        spare: 4153,
        points: 70,
        active: [],
        shield: 1187,
        shieldSlot: -1,
        foe: { ...low.foe, hp: 35 }
    };
    expect(play(0, v)).toEqual({ attack: 2 });
    expect(play(1, v)).toEqual({ equip: 4153, slot: 2 });
    expect(play(8, { ...v, weapon: 4153, spare: 4151, slot: 0, shieldSlot: 1 })).toEqual({ equip: 4151, slot: 0 });
    expect(play(9, { ...v, shieldSlot: 1 })).toEqual({ equip: 1187, slot: 1 });
    expect(play(10, v)).toEqual({ attack: 2 });
});

test('first observed weapon selects one opening without resetting on later switches', () => {
    const normal = { eat: 34, finish: 0, advance: false, prayers: [], flee: 24 };
    const response = { weapon: 4151, plan: { ...normal, eat: 45, flee: 43 } };
    const plan = { ...normal, openingAgainst: response };
    const v = { ...low, hp: 40, x: 3091, z: 3525, points: 60, active: [], slot: 0, spare: 1311 };
    const whip = { ...v, foe: { ...v.foe, weapon: 4151 } };
    const covered = tactics(plan, 0);
    expect(covered(0, whip)).toEqual({ eat: 4 });
    expect(covered(1, { ...v, food: [] })).toEqual({ walk: [3091, 3519] });
    const standard = tactics(plan, 1);
    expect(standard(0, { ...v, foe: { ...v.foe, weapon: null } })).toEqual({ attack: 2 });
    expect(standard(1, whip)).toBeNull();
    expect(() => tactics({ ...normal, openingAgainst: { ...response, weapon: -1 } }, 0)).toThrow();
});

test('an early attack uses one action, then proceeds through the prayer sequence', () => {
    const plan = { eat: 32, finish: 0, advance: false, prayers: [14, 11], flee: 17 };
    const start = { ...low, hp: 99, x: 3091, z: 3525, points: 70, active: [], slot: 0, spare: 4153 };
    const play = tactics({ ...plan, attackFirst: true }, 0);
    expect(play(0, start)).toEqual({ attack: 2 });
    expect(play(1, start)).toEqual({ pray: 14 });
    expect(play(2, { ...start, active: [14] })).toEqual({ pray: 11 });
    expect(tactics(plan, 0)(0, start)).toEqual({ pray: 14 });
    expect(tactics({ ...plan, attackFirst: true }, 0)(0, { ...start, hp: 30 })).toEqual({ eat: 4 });
});

test('a blocked 1 HP shield restore requires death on the next frame', () => {
    const v = {
        ...low,
        hp: 1,
        x: 3091,
        z: 3525,
        points: 0,
        active: [],
        food: [0, 1],
        slot: 2,
        spare: 4153,
        shield: 1187,
        shieldSlot: 3,
        worn: Array(14).fill(-1)
    };
    const restore = { equip: 1187, slot: 3 };
    for (const dead of [true, false]) {
        const record = recorder();
        record.check(189, v, restore, false);
        record.check(190, v, restore, false);
        const check = () => record.check(191, { ...v, dead }, null, dead);
        if (dead) expect(check).not.toThrow();
        else expect(check).toThrow('Unconfirmed equipment change');
    }
    const record = recorder();
    record.check(189, v, restore, false);
    expect(() => record.check(190, v, null, true)).toThrow('Unconfirmed equipment change');
});

test('tick policy reads visible HP, confirms the bar and waits for the second hit', () => {
    const play = tactics(
        {
            eat: 32,
            finish: 0,
            prayers: [],
            advance: false,
            flee: 0,
            tickRows: [
                [0, 32, 43, 0],
                [0, 32, 43, 0],
                [2, 28, 20, 1],
                [2, 25, 15, 1],
                [1, 20, 6, 1]
            ]
        },
        0
    );
    const v: MobileView = {
        ...low,
        hp: 80,
        x: 3091,
        z: 3525,
        weapon: 4151,
        spare: 1231,
        slot: 2,
        points: 60,
        active: [14, 10, 11],
        energy: 100,
        armed: false
    };
    expect(play(0, v)).toEqual({ attack: 2 });
    expect(play(1, v)).toEqual({ pray: 10 });
    const hurt = { ...v, foe: { ...v.foe, hp: 52 } };
    expect(play(2, hurt)).toEqual({ equip: 1231, slot: 2 });
    const dagger = { ...hurt, weapon: 1231, spare: 4151 };
    expect(play(3, dagger)).toEqual({ special: true });
    expect(play(4, { ...dagger, armed: true })).toEqual({ attack: 2 });
    expect(play(5, { ...dagger, energy: 75 })).toBeNull();
    expect(play(6, { ...dagger, energy: 75 })).toEqual({ special: true });
    expect(play(7, { ...dagger, energy: 75, foe: v.foe })).toEqual({ equip: 4151, slot: 2 });
    expect(play(8, { ...v, hp: 25, food: [] })).toEqual({ walk: [3091, 3519] });
});

test('learned options use prayer history, visible HP and legal supplies', () => {
    const v: MobileView = {
        ...low,
        hp: 80,
        x: 3091,
        z: 3525,
        weapon: 4151,
        spare: 1231,
        slot: 2,
        points: 60,
        active: [14],
        energy: 25,
        armed: false,
        overhead: 0
    };
    const q = [1, 2, 3, 0].map(value => [value, ...Array(28).fill(0)]);
    q[3][16] = 4; // burst at visible HP <= 38
    const read = predictor({ q, forecast: {}, anticipate: { 4860: 2 } });
    const start = read(0, v);
    expect(start.protect).toBe(12);
    expect(start.choose([true, true, true])).toBe(2);
    expect(start.choose([true, true, false])).toBe(1);
    const hurt = { ...v, foe: { ...v.foe, hp: 38 } };
    expect(read(1, hurt).choose([true, true, true])).toBe(3);
    expect(read(2, { ...hurt, energy: 24 }).choose([true, false, false])).toBe(0);
    expect(read(3, hurt).protect).toBe(14);
});

const fieldView: MobileView = {
    ...low,
    hp: 99,
    x: 3107,
    z: 3753,
    foeX: 3110,
    foeZ: 3753,
    foe: { ...low.foe, distance: 3 },
    weapon: 2417,
    overhead: 32,
    active: [],
    pack: [
        [0, 561, 200],
        [1, 555, 250],
        [2, 557, 250],
        [3, 554, 800],
        [4, 565, 400],
        [5, 556, 200]
    ],
    slot: 1,
    spare: 4151,
    points: 70
};

test('Entangle waits for an impact before stepping under and releases on movement', () => {
    const c = fieldController('under');
    c.observe(0, fieldView);
    expect(c.act(0, fieldView)).toEqual({ cast: 2, component: 1592 });
    c.observe(1, fieldView);
    expect(c.act(1, fieldView)).toBeNull();
    const after = { ...fieldView, pack: fieldView.pack!.slice(1) };
    c.observe(2, after);
    expect(c.act(2, after)).toBeUndefined();
    c.observe(3, { ...after, impact: true });
    expect(c.act(3, after)).toEqual({ walk: [3110, 3753] });
    c.observe(4, { ...after, foeX: 3108 });
    expect(c.act(4, after)).toBeUndefined();
});

test('cover, peek, kite and simultaneous roots', () => {
    const cover = fieldController('hug');
    const hit = { ...fieldView, impact: true };
    cover.observe(10, hit);
    expect(cover.act(10, hit)).toEqual({ walk: [3107, 3755] });
    expect(cover.act(13, { ...fieldView, z: 3755 })).toEqual({ walk: [3107, 3753] });
    expect(cover.act(14, fieldView)).toEqual({ cast: 2, component: 1192 });
    const kite = fieldController('kite');
    kite.observe(10, hit);
    expect(kite.act(10, fieldView)).toEqual({ walk: [3108, 3753] });
    const both = fieldController('under');
    expect(both.observe(10, { ...hit, incoming: true })).toBeTrue();
    expect(both.act(10, hit)).toBeUndefined();
});

test('contact draw only applies to open deep rounds and KO takes priority', () => {
    const apart = { ...fieldView, foe: { ...fieldView.foe, distance: 12 } };
    expect(result([apart])).toBeNull();
    expect(result([{ ...apart, breakContact: true }])).toBe('draw');
    expect(result([{ ...apart, breakContact: true, dead: true }])).toBe('ko');
});

test('freeze gate can pass repeatedly, then commit on visible low HP and resume on rune spend', () => {
    const hp = (n: number) => ({ ...fieldView, foe: { ...fieldView.foe, hp: n } });
    const weights = state(hp(50), false).map((_, i) => Number(i === 3));
    const log = { offered: 0 };
    const decide = freezeDecision({ deathmatch: false, weights, margin: 0.5 }, log);
    expect(decide(1, fieldView)).toBeUndefined();
    expect(decide(2, hp(50))).toBeUndefined();
    expect(decide(3, { ...hp(40), armed: true })).toBeUndefined();
    expect(decide(4, { ...hp(40), pack: [] })).toBeUndefined();
    expect(decide(5, hp(40))).toEqual({ cast: 2, component: 1592 });
    expect(decide(6, hp(40))).toBeNull();
    expect(decide(7, { ...hp(40), pack: [[0, 561, 196]] })).toBeUndefined();
    expect(decide(40, hp(40))).toBeUndefined();
    expect(log.offered).toBe(2);
});

test('a tied score maintains pressure and an unconfirmed cast times out', () => {
    const v = { ...fieldView, foe: { ...fieldView.foe, hp: 42 } };
    const weights = state(v, true).map(() => 0);
    const pass = freezeDecision({ weights, margin: 0, deathmatch: true });
    expect(pass(2, v)).toBeUndefined();
    const sample = freezeDecision({ probe: { hp: 45, skip: 1 }, deathmatch: true });
    expect(sample(4, v)).toBeUndefined();
    expect(sample(5, v)).toEqual({ cast: 2, component: 1592 });
    expect(sample(10, v)).toBeNull();
    expect(sample(11, v)).toBeUndefined();
});

test('selective Entangle respects the HP ceiling and equipped weapon', () => {
    const v = { ...fieldView, foe: { ...fieldView.foe, hp: 56 } };
    const weights = state(v, false).map((_, i) => Number(i === 0));
    const decide = freezeDecision({ weights, margin: 0.1, deathmatch: false, ceiling: 55, staff: true });
    expect(decide(1, v)).toBeUndefined();
    const hurt = { ...v, foe: { ...v.foe, hp: 55 } };
    expect(decide(2, { ...hurt, weapon: 4151 })).toBeUndefined();
    expect(decide(3, hurt)).toEqual({ cast: 2, component: 1592 });
});

test('the deep arena starts in level 30 with a continuous route to safety', () => {
    expect(1 + Math.floor((DEEP.z - EDGE_Z) / 8)).toBe(30);
    expect(mapSquares(false)).toEqual([54, 55].map(z => (48 << 8) | z));
    expect(mapSquares(true)).toEqual([54, 55, 56, 57, 58].map(z => (48 << 8) | z));
    for (let start = DEEP.x; start <= DEEP.x + 3; start++) {
        let x = start,
            z = DEEP.z;
        for (let i = 0; z >= EDGE_Z && i < 500; i++) {
            const [a, b] = southStep(x, z);
            expect(Math.max(Math.abs(a - x), Math.abs(b - z))).toBeLessThanOrEqual(24);
            expect(mapSquares(true)).toContain(((a >> 6) << 8) | (b >> 6));
            x += Math.sign(a - x);
            z += Math.sign(b - z);
        }
        expect(z).toBe(EDGE_Z - 1);
    }
});

test('pursuit starts once on visible impact and returns to Q after estimated thaw and chase', () => {
    const c = pursuitController({ probe: 'flames', safety: 50 });
    const fv = { ...fieldView, overhead: 32, energy: 25 };
    const ready = [true, true, true];
    expect(c.observe(0, fv)).toBeFalse();
    expect(c.choose(0, fv, ready)).toBeUndefined();
    expect(c.observe(3, { ...fv, impact: true })).toBeTrue();
    expect(c.choose(4, fv, ready)).toBe(2);
    expect(c.choose(5, fv, [true, true, false])).toBeUndefined();
    const far = { ...fv, foe: { ...fv.foe, distance: 6 } };
    expect(c.choose(6, far, ready)).toBe(3);
    expect(c.choose(7, { ...far, energy: 24 }, ready)).toBe(0);
    expect(c.observe(20, { ...fv, impact: true })).toBeFalse();
    expect(c.choose(21, fv, ready)).toBeUndefined();
});

test('pursuit keeps the Q policy at a tie and rejects wrong dimensions', () => {
    const fv = { ...fieldView, impact: true };
    const weights = [0, 1, 2].map(() => pursuitState(fv, 50).map(() => 0));
    const c = pursuitController({ weights, margin: 0, safety: 50 });
    expect(c.observe(10, fv)).toBeFalse();
    expect(c.choose(11, fv, [true, true, true])).toBeUndefined();
    expect(() => pursuitController({ weights: [], margin: 0, safety: 50 }).observe(10, fv)).toThrow();
});

const near = { ...fieldView, x: 3109, foe: { ...fieldView.foe, distance: 1 } };
const stacked = { ...near, x: 3110, foe: { ...near.foe, distance: 0 } };

test('walk under during recovery and step out on schedule only after impact', () => {
    for (const probe of ['tight', 'early'] as const) {
        const log = stepLog();
        const c = walkUnder({ probe, safety: 50 }, log);
        c.observe(0, near);
        expect(c.act(0, near)).toBeUndefined();
        c.observe(1, { ...near, impact: true });
        expect(c.act(1, near)).toEqual({ walk: [3110, 3753] });
        const step = probe === 'tight' ? 4 : 3;
        for (let t = 2; t <= step; t++) {
            c.observe(t, stacked);
            expect(c.act(t, stacked)).toEqual(t === step ? { walk: [3109, 3753] } : null);
        }
        c.observe(5, near);
        expect(c.act(5, near)).toEqual({ cast: 2, component: 1192 });
        const cast = { ...near, pack: near.pack!.slice() };
        cast.pack[5] = [5, 556, 199];
        c.observe(6, cast);
        expect(c.act(6, cast)).toEqual({ walk: [3110, 3753] });
        expect(log.peeks).toBe(1);
        expect(log.casts).toBe(1);
        c.observe(7, { ...stacked, caught: true });
        expect(c.act(7, stacked)).toBeUndefined();
    }
    expect(southStep(3110, 3754)).toEqual([3110, 3753]);
});

test('reaction delay restarts after each separation following a freeze', () => {
    for (let d = 0; d <= 3; d++) {
        const log = stepLog();
        const wait = reaction(d, log);
        expect(wait(0, stacked)).toBeFalse();
        expect(wait(1, { ...near, caught: true })).toBeFalse();
        for (const t of [2, 8]) {
            expect(wait(t, stacked)).toBeTrue();
            for (let i = 0; i <= d; i++) expect(wait(t + 1 + i, near)).toBe(i < d);
        }
        expect(log.blocked).toBe(2 * d);
        expect(wait(27, stacked)).toBeFalse();
    }
    expect(() => reaction(4)).toThrow();
});

test('first step-out measures visible responses once and distinguishes a block from damage', () => {
    const weights = Array(22).fill(0);
    weights[13] = 1;
    for (const fast of [true, false]) {
        const read = response({ weights }, 50);
        const v = { ...near, foe: { ...near.foe, hp: 20, weapon: 2417 }, hits: [] };
        expect(read(0, v, false, 20)).toBeUndefined();
        expect(read(1, { ...v, foe: { ...v.foe, hp: 35, weapon: 811 }, overhead: 16 }, true, 19)).toBeUndefined();
        const block: MobileView = { ...v, hits: [{ type: 'damage_taken', damage: 0 }] };
        expect(read(2, fast ? block : v, false, 18)).toBeUndefined();
        expect(read(3, fast ? v : block, false, 17)).toBeUndefined();
        const result = read(4, v, false, 16)!;
        expect(result.features.slice(12)).toEqual([1, +fast, 0, 0, 0, 1, 1, 1, 1, 0]);
        expect(result.release).toBe(fast);
        expect(read(5, v, true, 15)).toBeUndefined();
    }
});

test('returning to pressure is conditional on an observed separation', () => {
    const read = response('release', 0);
    for (let t = 0; t < 12; t++) expect(read(t, stacked, false, 22 - t)).toBeUndefined();
    const bad = response({ weights: [] }, 50);
    bad(0, near, true, 10);
    expect(() => bad(3, near, false, 7)).toThrow();
});

test('opponent profile tracks only prior observations and resets between fights', () => {
    const read = profile();
    const x = read(0, near);
    expect(x).toHaveLength(33);
    const hit = { ...near, hits: [{ type: 'damage_taken' as const, damage: 4 }] };
    expect(read(1, hit)[10]).toBe(0);
    expect(read(2, near)[10]).toBe(1);
    expect(read(3, hit)[11]).toBe(2);
    expect(profile()(0, near)).toEqual(x);
    const split = [
        [0, 10, 1, 2],
        [-1, 0.1, 0.9],
        [-1, 0.8, 0.2]
    ];
    expect(probabilities(split, [10])).toEqual([0.1, 0.9]);
    expect(probabilities(split, [11])).toEqual([0.8, 0.2]);
    expect(() => probabilities(split, [])).toThrow();
});

test('deathmatches disable early retreats even at high forecast risk', () => {
    const yes = [[-1, 0, 1]];
    const forecaster = opponentForecast({
        meal: yes,
        hit: yes,
        special: yes,
        prayer: [[-1, 0, 1, 0, 0]],
        retreat: yes
    });
    expect(forecaster(0, { ...near, breakContact: false }).retreat).toBe(0);
    expect(forecaster(1, { ...near, breakContact: true }).retreat).toBe(1);
    const v = { ...near, foe: { ...near.foe, hp: 40 } };
    const policy = { weights: Array(state(v, false).length).fill(0), margin: 1 };
    expect(freezeDecision({ ...policy, deathmatch: true })(0, v, 0.2)).toBeUndefined();
    expect(freezeDecision({ ...policy, deathmatch: false })(0, v, 0.2)).toEqual({ cast: 2, component: 1592 });
});

test('seed 84100006 delayed death must follow a blocked prayer after split lethal damage', () => {
    const one = { ...fieldView, hp: 1, food: [0, 1] };
    const pray = { pray: 14 };
    for (const dead of [true, false]) {
        const record = recorder();
        record.check(187, { ...one, hp: 3 }, null, false);
        record.check(
            188,
            { ...one, hits: [2, 1].map(damage => ({ type: 'damage_taken' as const, damage })) },
            null,
            false
        );
        record.check(189, one, pray, false);
        record.check(190, one, null, false);
        const finish = () => record.check(191, { ...one, dead }, null, dead);
        if (dead) expect(finish).not.toThrow();
        else expect(finish).toThrow('Unconfirmed prayer');
    }
    const record = recorder();
    record.check(189, one, pray, false);
    expect(() => record.check(190, one, null, false)).toThrow('Unconfirmed prayer');
});

test('interception requires escape mode, observes southward separation and ends on impact', () => {
    const log = stepLog();
    const control = interception({ probe: 'chase' }, log);
    const v = { ...fieldView, foe: { ...fieldView.foe, hp: 52 } };
    expect(control.choose(1, v, 1, 0)).toBe('base');
    const live = { ...v, breakContact: true };
    control.observe(2, live);
    expect(control.choose(2, live, 0, 0)).toBe('base');
    expect(control.choose(3, live, 0.2, 0)).toBe('chase');
    control.observe(4, { ...live, foeZ: v.foeZ! - 1 });
    expect(control.choose(4, live, 0, 0)).toBe('bind');
    control.observe(5, { ...live, impact: true });
    expect(control.choose(5, live, 1, 0)).toBe('base');
    expect(log.intercept?.tick).toBe(3);
});

test('interception keeps adaptive pressure at a tie and checks dimensions', () => {
    const choose = (weights: number[][]) => selectIntercept({ weights, margin: 0 }, [1]);
    expect(choose([[0], [-1]])).toBe('base');
    expect(choose([[1], [2]])).toBe('chase');
    expect(choose([[2], [1]])).toBe('bind');
    expect(() => choose([[1], []])).toThrow();
    expect(() => choose([[1]])).toThrow();
});

test('early bind preserves range, rune, special and single cast checks', () => {
    const v = { ...fieldView, foe: { ...fieldView.foe, hp: 52 } };
    const plan = { weights: state(v, false).map(() => 0), margin: 1, ceiling: 20, deathmatch: false };
    const decide = freezeDecision(plan);
    expect(decide(1, v)).toBeUndefined();
    expect(decide(2, { ...v, pack: [] }, 0, true)).toBeUndefined();
    expect(decide(3, { ...v, armed: true }, 0, true)).toBeUndefined();
    expect(decide(4, { ...v, foe: { ...v.foe, distance: 10 } }, 0, true)).toBeUndefined();
    expect(decide(5, v, 0, true)).toEqual({ cast: 2, component: 1592 });
    expect(decide(12, v, 0, true)).toBeUndefined();
    expect(freezeDecision({ ...plan, deathmatch: true })(1, v, 0, true)).toBeUndefined();
});

test('signal model reserves its decision for a forecast or observed southward step', () => {
    const control = interception({ signal: true, probe: 'bind' });
    const v = { ...fieldView, breakContact: true, foe: { ...fieldView.foe, hp: 25 } };
    control.observe(1, v);
    expect(control.choose(1, v, 0.14, 0)).toBe('base');
    const moving = { ...v, foeZ: v.foeZ! - 2, foe: { ...v.foe, hp: 60 } };
    control.observe(2, moving);
    expect(control.choose(2, moving, 0, 0)).toBe('bind');
    expect(control.choose(3, moving, 0.4, 0)).toBe('base');
    const predicted = interception({ signal: true, probe: 'chase' });
    expect(predicted.choose(1, v, 0.15, 0)).toBe('chase');
    expect(predicted.choose(9, v, 0.15, 0)).toBe('base');
});

test('pure chase suppresses only the automatic bind during the eight-tick chase', () => {
    const v = { ...fieldView, breakContact: true, foe: { ...fieldView.foe, hp: 52, distance: 2 } };
    for (const pure of [true, false]) {
        const log = stepLog();
        const control = interception({ signal: true, probe: 'chase', pure }, log);
        control.observe(3, v);
        expect(control.choose(3, v, 0.2, 0)).toBe('chase');
        control.observe(4, { ...v, foeZ: v.foeZ! - 1 });
        expect(control.choose(4, v, 0, 0)).toBe(pure ? 'chase' : 'bind');
        expect(log.chaseBind).toBe(pure ? undefined : 4);
        expect(control.choose(11, v, 1, 0)).toBe('base');
    }
});

test('reconsideration uses fresh features exactly once at the assigned tick', () => {
    const v = { ...fieldView, breakContact: true, foe: { ...fieldView.foe, hp: 55 } };
    for (const reconsider of [1, 2] as const) {
        const log = stepLog();
        const control = interception({ signal: true, probe: 'bind', reconsider }, log);
        expect(control.choose(3, v, 0.2, 0)).toBe('base');
        if (reconsider === 2) expect(control.choose(4, v, 0.7, 0)).toBe('base');
        expect(control.choose(3 + reconsider, v, 0.8, 0)).toBe('bind');
        expect(log.intercept?.features[6]).toBe(0.2);
        expect(log.intercept?.second?.features[6]).toBe(0.8);
        expect(control.choose(6, v, 0.8, 0)).toBe('base');
    }
});

test('a missed retry, expired signal, ordinary freeze or impact consumes the opportunity', () => {
    const v = { ...fieldView, breakContact: true, foe: { ...fieldView.foe, hp: 55 } };
    for (const cause of ['busy', 'signal', 'freeze', 'impact']) {
        const log = stepLog();
        const control = interception({ signal: true, probe: 'bind', reconsider: 1 }, log);
        expect(control.choose(3, v, 0.3, 0)).toBe('base');
        if (cause === 'impact') control.observe(4, { ...v, impact: true });
        if (cause === 'freeze') control.finish();
        if (cause !== 'busy') expect(control.choose(4, v, cause === 'signal' ? 0 : 1, 0)).toBe('base');
        expect(control.choose(5, v, 1, 0)).toBe('base');
        expect(log.intercept?.second).toBeUndefined();
    }
});

const castView = { ...fieldView, energy: 100, armed: false, active: [14], foe: { ...fieldView.foe, hp: 35 } };
const switched = { ...castView, active: [12] };
const entangle = { cast: 2, component: 1592 };

function casting(queue: 'current' | 'retry' | 'delay') {
    return freezeDecision({ deathmatch: false, queue, probe: { hp: 45, skip: 0 } });
}

test('recovery needs an observed protection switch and can send exactly one extra request', () => {
    for (const queue of ['current', 'retry', 'delay'] as const) {
        const play = casting(queue);
        play.observe!(1, castView);
        expect(play(1, castView)).toEqual(entangle);
        play.observe!(2, { ...castView, active: [14, 10] });
        expect(play(2, castView)).toBeNull();
        play.observe!(3, castView); // priority prayer input
        play.observe!(4, switched);
        expect(play(4, switched)).toEqual(queue === 'retry' ? entangle : null);
        play.observe!(5, castView);
        expect(play(5, castView)).toBeNull();
        expect(play(7, castView)).toBeUndefined();
    }
});

test('recovery respects rune spend even on a splash, impact, range, weapon and HP visibility', () => {
    const spent = { ...switched, pack: [[0, 561, 196], [1, 555, 245], [2, 557, 245]] };
    for (const v of [
        spent,
        { ...switched, impact: true },
        { ...switched, armed: true },
        { ...switched, foe: { ...switched.foe, distance: 10 } },
        { ...switched, foe: { ...switched.foe, hp: null } },
        { ...switched, pack: [[0, 561, 200]] }
    ]) {
        const play = casting('retry');
        play.observe!(1, castView);
        expect(play(1, castView)).toEqual(entangle);
        play.observe!(2, castView);
        play.observe!(3, v);
        expect(play(3, v) == null).toBeTrue();
    }
});

test('delayed first cast and recovery share the same visible Flames estimate and deadline', () => {
    const after = { ...castView, pack: castView.pack!.map(it => (it[1] === 565 ? [it[0], 565, 398] : it)) };
    for (const queue of ['retry', 'delay'] as const) {
        const play = casting(queue);
        play.observe!(0, castView);
        play.observe!(1, after);
        expect(play(1, after)).toEqual(queue === 'retry' ? entangle : null);
        const protection = { ...after, active: [13] };
        play.observe!(2, after);
        for (const tick of [3, 4, 5, 6]) {
            play.observe!(tick, protection);
            expect(play(tick, protection)).toEqual(tick === 5 ? entangle : null);
        }
        expect(play(7, protection)).toBeUndefined();
    }
});

test('eating can exhaust the reservation and a delayed cast never gets an extra retry', () => {
    const play = casting('delay');
    play.observe!(0, castView);
    const used = { ...castView, energy: 75 };
    play.observe!(1, used);
    expect(play(1, used)).toBeNull();
    const fed = { ...used, food: [5] };
    play.observe!(2, fed);
    play.observe!(3, { ...fed, active: [13] });
    expect(play(6, fed)).toBeNull();
    expect(play(7, fed)).toBeUndefined();
});

test('post-freeze ties stay on pressure and malformed returns are rejected', () => {
    const gain = (a: number, b: number, c: number) => ({ weights: [[a], [b], [c]] });
    expect(postFreezeChoice(gain(0, 0, 0), [1])).toBe('pressure');
    expect(postFreezeChoice(gain(1, 0, 0), [1])).toBe('tight');
    expect(postFreezeChoice(gain(-1, 1, -1), [1])).toBe('early');
    expect(postFreezeChoice(gain(-1, -2, 1), [1])).toBe('adaptive');
    expect(() => postFreezeChoice(gain(1, 0, 1), [1, 0])).toThrow();
    expect(() => postFreezeChoice({ weights: [[1]] }, [1])).toThrow();
    expect(() => postFreezeChoice(gain(NaN, 0, 0), [1])).toThrow();
});

test('post-freeze options require an adjacent visible impact and an unrooted actor', () => {
    const plan = { probe: 'tight', differential: 'early', safety: 50 } as const;
    for (const view of [{ ...near, caught: true }, { ...near, foe: { ...near.foe, distance: 2 } }]) {
        const log = stepLog();
        const c = walkUnder(plan, log);
        c.observe(0, { ...view, impact: true });
        expect(log.differential).toBeUndefined();
        expect(c.act(0, view)).toBeUndefined();
    }
    const log = stepLog();
    const c = walkUnder(plan, log);
    c.observe(0, near);
    expect(log.differential).toBeUndefined();
    c.observe(1, { ...near, impact: true });
    expect(log.differential).toEqual({ tick: 1, features: pursuitState(near, 50), option: 'early' });
    c.observe(2, stacked);
    expect(c.act(2, stacked)).toBeNull();
    c.observe(3, stacked);
    expect(c.act(3, stacked)).toEqual({ walk: [3109, 3753] });
});

test('no-bind control consumes intent and leaves normal combat free immediately', () => {
    const log = { offered: 0 };
    const act = freezeDecision({ deathmatch: false, withhold: true, queue: 'retry', probe: { hp: 45, skip: 0 } }, log);
    for (let t = 1; t <= 8; t++) {
        const v = t === 1 ? castView : switched;
        act.observe!(t, v);
        expect(act(t, v)).toBeUndefined();
    }
    expect(log).toMatchObject({ offered: 1, tick: 1 });
});

test('seed 86801945 only accepts blocked movement after lethal damage with confirmed death', () => {
    const one = { ...fieldView, hp: 1, food: [0, 1] };
    const walk = { walk: [3108, 3739] as [number, number] };
    for (const dead of [true, false]) {
        const record = recorder();
        record.check(87, { ...one, hp: 5 }, null, false);
        record.check(88, { ...one, hits: [2, 3].map(damage => ({ type: 'damage_taken' as const, damage })) }, null, false);
        record.check(89, one, walk, false);
        record.check(90, one, null, false);
        const finish = () => record.check(91, { ...one, dead }, null, dead);
        if (dead) expect(finish).not.toThrow();
        else expect(finish).toThrow('No movement');
    }
    const record = recorder();
    record.check(89, one, walk, false);
    expect(() => record.check(90, one, null, false)).toThrow('No movement');
});

test('seed 3903004712 requires both the lethal hit and the death delay at an opposing KO', () => {
    const one = { ...fieldView, hp: 1, food: [0, 1] };
    function check(damage: number, dying: boolean, hp = 1) {
        const record = recorder();
        record.check(87, { ...one, hp: 15 }, null, false);
        record.check(88, { ...one, hits: [{ type: 'damage_taken', damage }] }, { walk: [3108, 3753] }, false);
        record.check(89, { ...one, hp, foe: { ...one.foe, hp: 0 } }, null, true, false, dying);
    }
    expect(() => check(15, true)).not.toThrow();
    expect(() => check(15, false)).toThrow('No movement');
    expect(() => check(14, true)).toThrow('No movement');
    expect(() => check(15, true, 2)).toThrow('No movement');
});

test('release weights only choose positive predicted gains', () => {
    expect(shouldPress({ weights: [0, 0] }, [1, 1])).toBeFalse();
    expect(shouldPress({ weights: [-1, 2] }, [1, 1])).toBeTrue();
    expect(() => shouldPress({ weights: [1] }, [])).toThrow('feature count');
    expect(() => shouldPress({ weights: [NaN] }, [1])).toThrow('Invalid pressure');
});

test('first-return forecast and visible movement expire after eight pre-impact ticks', () => {
    for (const age of [8, 9]) {
        const f = pressureChoice('press');
        f.observe(0, { ...near, foeZ: 3754 }, 0, false);
        for (let t = 1; t <= age; t++) f.observe(t, near, t === 1 ? 0.2 : 0, false);
        f.observe(age + 1, { ...near, impact: true }, 0, false);
        expect(f.decide(age + 1, near, 24, 4)).toBeUndefined();
        f.observe(age + 2, near, 0, true);
        const d = f.decide(age + 2, near, 23, 3)!;
        expect(d.south).toBe(age === 8);
        expect(d.retreat).toBe(age === 8);
        expect(d.features[5]).toBe(age === 8 ? 0.2 : 0);
        expect(f.decide(age + 3, near, 22, 2)).toBeUndefined();
    }
});

test('release distinguishes low HP, hidden HP and retreat signals', () => {
    for (const hp of [null, 0, 20, 35, 36]) {
        const f = pressureChoice('return');
        const v = { ...near, foe: { ...near.foe, hp } };
        f.observe(0, { ...v, impact: true }, 0.15, false);
        f.observe(4, v, 0, true);
        const d = f.decide(4, v, 10, 3)!;
        expect(d.features).toHaveLength(30);
        expect(d.low).toBe(hp === 20 || hp === 35);
        expect(d.retreat).toBeTrue();
        expect(d.south).toBeFalse();
        expect(d.press).toBeFalse();
    }
});

test('release requires a real step-out and a free return input', () => {
    for (const release of ['press', 'return'] as const) {
        const log = stepLog();
        const c = walkUnder({ safety: 50, probe: 'tight', release }, log);
        c.observe(0, { ...near, impact: true });
        expect(c.act(0, near)).toEqual({ walk: [3110, 3753] });
        c.observe(1, near); // Failed first entry, still not a step-out.
        expect(c.act(1, near)).toEqual({ walk: [3110, 3753] });
        c.observe(2, stacked);
        c.observe(3, stacked);
        expect(c.act(3, stacked)).toEqual({ walk: [3109, 3753] });
        c.observe(4, near);
        expect(c.act(4, near)).toEqual({ cast: 2, component: 1192 });
        const after = { ...near, pack: near.pack!.slice() };
        after.pack[5] = [5, 556, 199];
        c.observe(5, after); // Priority input takes this tick.
        expect(log.release).toBeUndefined();
        c.observe(6, after);
        const expected = release === 'press' ? undefined : { walk: [3110, 3753] };
        expect(c.act(6, after)).toEqual(expected);
        expect(log.release?.tick).toBe(6);
        c.observe(7, after);
        expect(c.act(7, after)).toEqual(expected);
        expect(log.release?.tick).toBe(6);
    }
});

test('single-attack timing chooses the first maximum and rejects ambiguous plans', () => {
    expect(selectLead({ weights: [[1], [1], [0]] }, [1])).toBe(1);
    expect(selectLead({ weights: [[1], [2], [0]] }, [1])).toBe(2);
    expect(selectLead({ weights: [[0], [1], [2]] }, [1])).toBe(0);
    expect(() => selectLead({ weights: [[0], [], [1]] }, [1])).toThrow();
    expect(() => selectLead({ weights: [[0], [NaN], [1]] }, [1])).toThrow();
    expect(() => walkUnder({ safety: 50, probe: 'tight', release: 'press', strike: 0 })).toThrow();
});

function startStrike(lead: 0 | 1 | 2) {
    const log = stepLog();
    const c = walkUnder({ safety: 50, probe: 'tight', strike: lead, adaptive: 'release' }, log);
    c.observe(0, { ...near, impact: true });
    expect(c.act(0, near)).toEqual({ walk: [3110, 3753] });
    expect(log.strike).toBeUndefined();
    return { log, c };
}

test('each lead starts from cover, waits for a launch and returns after a priority input', () => {
    for (const lead of [1, 2, 0] as const) {
        const { log, c } = startStrike(lead);
        const out = 4 - lead;
        for (let t = 1; t <= out; t++) {
            c.observe(t, stacked);
            expect(c.act(t, stacked)).toEqual(t === out ? { walk: [3109, 3753] } : null);
        }
        expect(log.strike?.tick).toBe(1);
        const cast = Math.max(out + 1, 4);
        for (let t = out + 1; t <= cast + 1; t++) {
            c.observe(t, near);
            expect(c.act(t, near)).toEqual(t < cast ? null : { cast: 2, component: 1192 });
        }
        const after = { ...near, pack: near.pack!.slice() };
        after.pack[5] = [5, 556, 199];
        c.observe(cast + 2, after); // No hitmark on a miss. A prayer uses this tick.
        c.observe(cast + 3, after);
        expect(c.act(cast + 3, after)).toEqual({ walk: [3110, 3753] });
        c.observe(cast + 4, { ...stacked, pack: after.pack });
        expect(log.strike?.trips[0]).toEqual({ out, fired: cast + 1, back: cast + 3, covered: cast + 4 });
    }
});

test('equip under cover and return on the first visible automatic staff swing', () => {
    const { log, c } = startStrike(2);
    const swap = { ...stacked, weapon: 4151, pack: [...stacked.pack!, [6, 2417, 1]] };
    c.observe(1, swap);
    expect(c.act(1, swap)).toEqual({ equip: 2417, slot: 6 });
    c.observe(2, stacked);
    expect(c.act(2, stacked)).toEqual({ walk: [3109, 3753] });
    c.observe(3, near);
    expect(c.act(3, near)).toBeNull();
    c.observe(4, { ...near, staffSwing: true });
    expect(c.act(4, near)).toEqual({ walk: [3110, 3753] });
    c.observe(5, stacked);
    expect(c.act(5, stacked)).toEqual({ walk: [3109, 3753] });
    expect(log.strike?.trips).toEqual([{ out: 2, fired: 3, back: 4, covered: 5 }, { out: 5 }]);
    c.observe(6, { ...near, caught: true });
    expect(c.act(6, near)).toBeUndefined();
    expect(log.strike?.stopped).toBe(6);
});

test('one attack returns even after consuming the final air rune', () => {
    const { c } = startStrike(1);
    c.observe(1, stacked);
    c.observe(3, stacked);
    expect(c.act(3, stacked)).toEqual({ walk: [3109, 3753] });
    c.observe(4, near);
    expect(c.act(4, near)).toEqual({ cast: 2, component: 1192 });
    const empty = { ...near, pack: near.pack!.filter(item => item[1] !== 556) };
    c.observe(5, empty);
    expect(c.act(5, empty)).toEqual({ walk: [3110, 3753] });
});

test('last attack may spend the return ticks without changing the reserved schedule', () => {
    for (const cover of ['reserve', 'flames'] as const) {
        const log = stepLog();
        const c = walkUnder({ safety: 50, probe: 'tight', strike: 1, cover }, log);
        c.observe(0, { ...near, impact: true });
        c.observe(1, stacked);
        expect(log.cover?.features).toHaveLength(26);
        c.observe(9, stacked); // 12 ticks of estimated hold, attack at 10.
        expect(c.act(9, stacked)).toEqual(cover === 'reserve' ? null : { walk: [3109, 3753] });
        if (cover === 'reserve') continue;
        c.observe(10, near);
        expect(c.act(10, near)).toEqual({ cast: 2, component: 1192 });
        const empty = { ...near, pack: near.pack!.filter(item => item[1] !== 556) };
        c.observe(11, empty);
        expect(c.act(11, empty)).toBeNull();
        expect(log.strike?.trips).toEqual([{ out: 9, fired: 10, final: true }]);
        expect(c.act(12, empty)).toBeUndefined();
    }
    expect(() => walkUnder({ safety: 50, probe: 'tight', cover: 'whip' })).toThrow();
});

test('matching whip and dart openers differ only after the observed swing', () => {
    for (const cover of ['whip', 'whipOpen', 'darts', 'dartsOpen', 'bait', 'baitOpen'] as const) {
        const log = stepLog();
        const c = walkUnder({ safety: 50, probe: 'tight', strike: 1, cover }, log);
        const weapon = cover.startsWith('darts') ? 811 : 4151;
        const on = { ...stacked, weapon };
        const off = { ...near, weapon };
        c.observe(0, { ...near, impact: true });
        c.observe(1, on);
        c.observe(3, on);
        expect(c.act(3, on)).toEqual({ walk: [3109, 3753] });
        c.observe(4, off);
        expect(c.act(4, off)).toEqual({ attack: 2 });
        c.observe(5, { ...off, swing: weapon });
        expect(c.act(5, off)).toEqual(cover.endsWith('Open') ? null : { walk: [3110, 3753] });
        expect(log.strike?.trips[0].fired).toBe(4);
    }
});

test('dart feint needs a visible adjacent whip swing and does not steal a pending action', () => {
    const c = offense('feint');
    const v: MobileView = { ...near, weapon: 4151, active: [10], pack: [...near.pack!, [6, 811, 80]] };
    c.observe(3, v);
    expect(c.act(3, v, false)).toEqual({ attack: 2 });
    c.observe(4, { ...v, swing: 4151 });
    expect(c.act(4, { ...v, armed: true }, false)).toBeUndefined();
    expect(c.act(4, { ...v, foe: fieldView.foe }, false)).not.toEqual({ equip: 811, slot: 6 });
    expect(c.act(4, v, false)).toEqual({ equip: 811, slot: 6 });
    expect(c.act(5, { ...v, weapon: 811, pack: [[6, 4151, 1]] }, false)).toEqual({ equip: 4151, slot: 6 });
    expect(c.act(6, v, false)).toEqual({ attack: 2 });
});

test('hybrid reads visible style once per fight and keeps the first cue', () => {
    const log = stepLog();
    const plan = { opening: 'kite', signal: 'weapon' } as const;
    const decide = readRival(plan, log);
    const view = (weapon: number | null) => ({ ...fieldView, foe: { ...fieldView.foe, weapon } });
    for (const [tick, weapon] of [null, 4151, 1231].entries()) expect(decide(tick, view(weapon))).toBeFalse();
    expect(decide(3, view(811))).toBeTrue();
    expect(decide(4, view(4151))).toBeTrue();
    expect(decide(5, view(2417))).toBeTrue();
    expect(log.switch).toEqual({ tick: 3, cue: 'weapon' });
    expect(readRival(plan)(0, view(4151))).toBeFalse();
    expect(readRival(plan)(0, { ...view(null), incoming: true })).toBeTrue();
    expect(readRival(plan)(0, { ...view(null), caught: true })).toBeTrue();
    const prayer = readRival({ ...plan, signal: 'either' });
    expect(prayer(0, { ...view(4151), overhead: 8 })).toBeFalse();
    expect(prayer(1, view(4151))).toBeTrue();
});

test('provisional feint ignores a one-tick flash after a protected, stationary opening', () => {
    const log = stepLog();
    const plan = { opening: 'catch', signal: 'probe' } as const;
    const decide = readRival(plan, log);
    const view = (weapon: number) => ({ ...fieldView, overhead: 8, foe: { ...fieldView.foe, weapon } });
    expect(decide(0, view(4151))).toBeFalse();
    expect(decide(1, view(4151))).toBeTrue();
    expect(decide(2, view(811))).toBeTrue();
    for (let t = 3; t <= 5; t++) expect(decide(t, view(4151))).toBeTrue();
    expect(decide(6, view(4151))).toBeFalse();
    expect(log.switch).toEqual({ tick: 1, cue: 'probe', fallback: 6 });
    expect(decide(7, view(2417))).toBeTrue();
    expect(decide(8, view(2417))).toBeTrue();
    expect(decide(16, view(4151))).toBeTrue();
    const rushing = readRival(plan);
    expect(rushing(0, view(4151))).toBeFalse();
    expect(rushing(1, { ...view(4151), foe: { ...view(4151).foe, distance: 2 } })).toBeFalse();
});

test('advance after visible Flames against magic protection, never on Charge or while bound', () => {
    const press = castPressure();
    const view = (blood: number): MobileView => ({ ...fieldView, pack: [[4, 565, blood]] });
    expect(press(0, view(40), true)).toBeFalse();
    expect(press(1, view(37), true)).toBeFalse();
    expect(press(2, { ...view(35), overhead: 8 }, true)).toBeFalse();
    expect(press(3, view(33), true)).toBeTrue();
    expect(press(6, view(33), true)).toBeTrue();
    expect(press(7, view(33), true)).toBeFalse();
    expect(press(8, { ...view(31), caught: true }, true)).toBeFalse();
    expect(press(11, view(29), true)).toBeFalse();
    expect(press(40, view(27), false)).toBeFalse();
    expect(press(45, { ...view(25), armed: true }, true)).toBeFalse();
});

function probeController(log: ReturnType<typeof stepLog>) {
    return tactics({
        eat: 40, finish: 10, prayers: [], advance: false, flee: 0,
        tickRows: Array.from({ length: 5 }, () => [0, 40, 0, 0] as [number, number, number, number]),
        tri: { order: [2, 1, 0], dwell: 10, robes: 1, finish: 30, chase: 1 },
        network: { q: [1, 2, 3, 0].map(n => [n, ...Array(28).fill(0)]), forecast: {} },
        hybrid: { opening: 'catch', signal: 'probe', pressure: 'guard' },
        freeze: { deathmatch: true, queue: 'retry', probe: { hp: 25, skip: 0 } },
        walkUnder: { safety: 50, probe: 'tight' }, offense: 'feint'
    }, 0, undefined, log);
}

function probeView(weapon: number, hp = 99): MobileView {
    return ({
        ...fieldView, hp, worn: [], armed: false, energy: 100, active: [14],
        points: 0, overhead: 8, foe: { ...fieldView.foe, weapon }
    });
}

test('a misleading opener cannot grant a second meal or Charge on fallback', () => {
    const log = stepLog();
    const play = probeController(log);
    const view = probeView;
    expect(play(0, view(4151))).toEqual({ charge: true });
    for (const t of [1, 2, 3, 4]) play(t, view(t === 2 ? 811 : 4151));
    expect(play(5, view(4151, 20))).toEqual({ eat: 4 });
    for (const t of [6, 7]) {
        const request = play(t, { ...view(4151, 39), food: [5] });
        expect(request).not.toEqual({ eat: 5 });
        expect(request).not.toEqual({ charge: true });
    }
    expect(log.switch?.fallback).toBe(6);
    expect(play(8, { ...view(4151, 39), food: [5] })).toEqual({ eat: 5 });
});

test('a false signal cannot interrupt an Entangle retry after a visible prayer switch', () => {
    const log = stepLog();
    const play = probeController(log);
    for (const t of [0, 1, 2, 3, 4]) play(t, probeView(t === 2 ? 811 : 4151));
    const view = probeView(4151);
    view.foe = { ...view.foe, hp: 20 };
    const cast = { cast: 2, component: 1592 };
    expect(play(5, view)).toEqual(cast);
    expect(play(6, { ...view, active: [12] })).toEqual(cast);
    expect(log.switch?.fallback).toBeUndefined();
    const spent = view.pack!.map(q => q[1] === 561 ? [q[0], 561, q[2]-4] : q);
    expect(play(7, { ...view, pack: spent })).not.toEqual(cast);
    expect(log.switch?.fallback).toBe(7);
});

test('Frontier waits for repeated elemental casts and cannot react on the cast tick', () => {
    const clock = timing('clock');
    const whip = { ...fieldView, active: [14], foe: { ...fieldView.foe, weapon: 4151 } };
    const cast = { ...whip, elementalCast: true };
    expect(clock.observe(0, cast)).toBeUndefined();
    expect(clock.observe(4, whip)).toBeUndefined();
    expect(clock.observe(5, cast)).toBeUndefined();
    expect(clock.observe(6, whip)).toBeUndefined();
    expect(clock.observe(7, whip)).toBe(12);
    expect(clock.observe(8, { ...whip, foe: { ...whip.foe, weapon: 1231 } })).toBeUndefined();
    expect(clock.observe(11, whip)).toBe(12);
    expect(clock.observe(12, whip)).toBeUndefined();
    expect(clock.observe(14, cast)).toBeUndefined();
    expect(clock.observe(16, whip)).toBeUndefined();
});

test('Frontier ignores brief dart displays, resetting its count when the whip returns', () => {
    const clock = timing('clock');
    const darts = { ...fieldView, foe: { ...fieldView.foe, weapon: 811 } };
    for (let t = 0; t < 17; t++) expect(clock.observe(t, darts)).toBeUndefined();
    expect(clock.observe(17, { ...darts, foe: { ...darts.foe, weapon: 4151 } })).toBeUndefined();
    for (let t = 18; t < 35; t++) expect(clock.observe(t, darts)).toBeUndefined();
    expect(clock.observe(35, darts)).toBe(13);
});

test('Frontier suppresses duplicate offense during recovery and preserves the next ready tick', () => {
    const clock = timing('clock');
    const cast = { cast: 1, component: 1192 };
    const bind = { cast: 1, component: 1592 };
    const attack = { attack: 1 };
    const whip = { ...near, weapon: 4151 };
    clock.observe(0, { ...fieldView, pack: [[0, 565, 20]] });
    clock.observe(1, { ...fieldView, pack: [[0, 565, 17]] });
    expect(clock.dispatch(1, fieldView, cast)).toBe(cast);
    clock.observe(2, { ...fieldView, pack: [[0, 565, 15]] });
    expect(clock.dispatch(2, fieldView, bind)).toBe(bind);
    expect(clock.dispatch(5, fieldView, cast)).toBeNull();
    expect(clock.dispatch(6, fieldView, cast)).toBe(cast);
    clock.observe(8, { ...whip, swing: 4151 });
    expect(clock.dispatch(10, whip, attack)).toBeNull();
    expect(clock.dispatch(10, { ...fieldView, weapon: 4151 }, attack)).toBe(attack);
    expect(clock.dispatch(11, whip, attack)).toBe(attack);
});

test('Frontier confirms a manual caster from two visible casts and keeps pressing past prayer expiry', () => {
    const watch = timing('punish');
    const route = readRival({ opening: 'catch', pressure: 'guard', signal: 'probe' });
    const whip = { ...fieldView, foe: { ...fieldView.foe, weapon: 4151 }, active: [14] };
    const cast = { ...whip, elementalCast: true };
    expect(watch.observe(0, cast)).toBeUndefined();
    expect(route(0, cast, false, watch.pressure(0, cast))).toBe(false);
    expect(watch.observe(5, cast)).toBeUndefined();
    expect(route(5, cast, false, watch.pressure(5, cast))).toBe(true);
    expect(watch.observe(7, whip)).toBe(12);
    expect(watch.observe(13, whip)).toBeUndefined();
    expect(route(13, whip, false, watch.pressure(13, whip))).toBe(true);
});

test('Rush waits for the entire visible prefix, and commits once per duel', () => {
    const freeze = { deathmatch: false, weights: Array(25).fill(0), margin: 0 };
    const plan = { tick: 1, delay: 2, prefixes: [[3, 0, 1, 0, 0, 2, 0, 1, 0, 0]], freeze };
    const log = stepLog();
    const read = rushRead(plan, log);
    const v = probeView(4151);
    const near = { ...v, foe: { ...v.foe, distance: 2 } };
    expect(read(0, v)).toBeUndefined();
    expect(read(1, near)).toBeUndefined();
    expect(read(2, v)).toBeUndefined();
    expect(read(3, v)).toBe(freeze);
    expect(read(4, probeView(811))).toBe(freeze);
    expect(log.rushTick).toBe(3);
    const other = rushRead(plan);
    other(0, probeView(2417));
    other(1, near);
    expect(other(3, v)).toBeUndefined();
    expect(rushRead(plan)(1, near)).toBeUndefined();
    expect(() => rushRead({ ...plan, prefixes: [[1]] })).toThrow();
});

test('a Rush switch changes Entangle eligibility without replenishing the cast', () => {
    const weights = Array(25).fill(0);
    const hold = { deathmatch: false, weights, margin: 1 };
    const rush = { ...hold, margin: -1 };
    const choose = freezeDecision(hold);
    expect(choose(0, castView)).toBeUndefined();
    expect(choose(1, castView, 0, false, rush)).toEqual(entangle);
    expect(choose(10, castView, 0, false, rush)).toBeUndefined();
    const spent = freezeDecision(rush);
    expect(spent(0, castView)).toEqual(entangle);
    expect(spent(10, castView, 0, false, { ...rush })).toBeUndefined();
});

test('a visible post-Rush cue schedules exactly one return and never re-enters', () => {
    const freeze = { deathmatch: false, weights: Array(25).fill(0), margin: 0 };
    const recheck = { tick: 2, delay: 2, cues: [[3, 2, 1, 0, 0]] };
    const plan = { tick: 0, delay: 0, prefixes: [[3, 0, 1, 0, 0]], freeze, recheck };
    const log = stepLog();
    const read = rushRead(plan, log);
    const whip = probeView(4151), staff = probeView(2417);
    expect(read(0, whip)).toBe(freeze);
    expect(read(1, whip)).toBe(freeze);
    expect(read(2, staff)).toBe(freeze);
    expect(read(3, whip)).toBe(freeze);
    expect(read(4, whip)).toBeUndefined();
    expect(read(5, staff)).toBeUndefined();
    expect(log.rushTick).toBe(0);
    expect(log.backTick).toBe(4);

    const ordinary = rushRead(plan);
    ordinary(0, whip);
    ordinary(1, staff);
    ordinary(2, whip);
    expect(ordinary(4, staff)).toBe(freeze);
    const mismatch = rushRead(plan);
    mismatch(0, staff);
    mismatch(2, staff);
    expect(mismatch(4, whip)).toBeUndefined();
    expect(() => rushRead({ ...plan, recheck: { ...recheck, tick: 0 } })).toThrow();
    expect(() => rushRead({ ...plan, recheck: { ...recheck, cues: [[1]] } })).toThrow();
});

test('the return cannot spend Entangle again or bypass a pending retry', () => {
    const weights = Array(25).fill(0);
    const original = { deathmatch: false, queue: 'retry' as const, weights, margin: -1 };
    const decide = freezeDecision(original);
    const alternate = { ...original, margin: -2 };
    decide.observe?.(0, castView);
    expect(decide(0, castView, 0, false, alternate)).toEqual(entangle);
    expect(decide.reserved(1, castView)).toBeTrue();
    expect(decide(10, castView)).toBeUndefined();
});

test('the short response needs the public cue, expires after six ticks and never abandons Rush', () => {
    const freeze = { deathmatch: false, weights: Array(25).fill(0), margin: 0 };
    const reply = { attack: 'darts', protect: 14 } as const;
    const recheck = { tick: 2, delay: 0, cues: [[3, 2, 1, 0, 0]], reply };
    const plan = { tick: 0, delay: 0, prefixes: [[3, 0, 1, 0, 0]], freeze, recheck };
    const log = stepLog();
    const read = rushRead(plan, log);
    const whip = probeView(4151), staff = probeView(2417);
    const other = rushRead(plan);
    for (let t = 0; t < 12; t++) {
        expect(read(t, t === 2 ? staff : whip)).toBe(freeze);
        expect(read.reply(t)).toBe(t >= 2 && t < 8 ? reply : undefined);
        expect(other(t, t === 3 ? staff : whip)).toBe(freeze);
        expect(other.reply(t)).toBeUndefined();
    }
    expect(log.replyTick).toBe(2);
    expect(log.backTick).toBeUndefined();
    expect(() => rushRead({ ...plan, recheck: { ...recheck, delay: 2 } })).toThrow();
    expect(() => rushRead({ ...plan, recheck: { ...recheck, reply: {} } })).toThrow();
});

test('overriding the next weapon respects armed specials and reuses the feint swing history', () => {
    const attacks = offense('feint');
    const v = { ...near, weapon: 4151, armed: false, pack: [...near.pack!, [6, 811, 80]] };
    attacks.observe(4, { ...v, swing: 4151 });
    expect(attacks.act(4, v, false, 'whip')).not.toEqual({ equip: 811, slot: 6 });
    expect(attacks.act(4, v, false)).toEqual({ equip: 811, slot: 6 });
    expect(attacks.act(5, v, false, 'darts')).toEqual({ equip: 811, slot: 6 });
    expect(attacks.act(5, { ...v, armed: true }, false, 'darts')).toBeUndefined();
});

test('the learned read can change both preferences every tick and does not expire after six ticks', () => {
    const freeze = { deathmatch: false, weights: Array(25).fill(0), margin: 0 };
    const weights = (n: number): number[][] => Array.from({ length: n }, () => Array(18).fill(0));
    const dynamic = { attack: weights(4), protect: weights(3) };
    dynamic.attack[1][2] = 1;
    dynamic.protect[0][2] = 1;
    dynamic.attack[2][1] = 1;
    dynamic.protect[1][1] = 1;
    const recheck = { tick: 2, delay: 0, cues: [[3, 2, 1, 0, 0]], dynamic };
    const plan = { tick: 0, delay: 0, prefixes: [[3, 0, 1, 0, 0]], freeze, recheck };
    const log = stepLog();
    const read = rushRead(plan, log);
    const missed = rushRead(plan);
    for (let t = 0; t < 12; t++) {
        const v = probeView(t < 2 ? 4151 : t % 2 ? 811 : 2417);
        expect(read(t, v)).toBe(freeze);
        if (t < 2) expect(read.reply(t)).toBeUndefined();
        else expect(read.reply(t)).toEqual(t % 2 ? { attack: 'flames', protect: 13 } : { attack: 'darts', protect: 12 });
        missed(t, t === 2 ? probeView(4151) : v);
        expect(missed.reply(t)).toBeUndefined();
    }
    expect(log.tickStats).toEqual({ ticks: 10, attacks: [0, 0, 5, 5, 0], prayers: [0, 5, 5, 0],
        attackChanges: 9, prayerChanges: 9 });
    expect(log.backTick).toBeUndefined();
    expect(() => rushRead({ ...plan, recheck: { ...recheck, reply: { protect: 14 } } })).toThrow();
    dynamic.attack[1][0] = NaN;
    expect(() => rushRead(plan)).toThrow();
});

test('Red can end a temporary attack on a public cue or timeout, without restarting it', () => {
    const log = stepLog();
    const active = secondPhase({ tick: 7, attack: 'counter', duration: 12, reactTo: 'weapon' }, log);
    const darts = probeView(811), whip = probeView(4151);
    expect(active(6, darts)).toBeFalse();
    expect(active(7, darts)).toBeTrue();
    expect(active(8, darts)).toBeTrue();
    expect(active(9, darts)).toBeFalse();
    expect(active(10, whip)).toBeFalse();
    expect([log.secondTick, log.endSecond]).toEqual([7, 9]);
    const spell = secondPhase({ tick: 6, attack: 'wave', duration: 14, reactTo: 'cast' });
    expect(spell(6, whip)).toBeTrue();
    expect(spell(9, { ...whip, incoming: true })).toBeFalse();
    const prayer = secondPhase({ tick: 8, attack: 'flames', duration: 9, reactTo: 'prayer' });
    expect(prayer(10, whip)).toBeFalse();
    const expiry = secondPhase({ tick: 6, attack: 'wave', duration: 3 });
    expect(expiry(8, whip)).toBeTrue();
    expect(expiry(9, whip)).toBeFalse();
    expect(() => secondPhase({ tick: 6, attack: 'weave', duration: 0 })).toThrow();
});

test('hold the dispatched weapon across prayer changes until a matching swing, once', () => {
    const freeze = { deathmatch: false, weights: Array(25).fill(0), margin: 0 };
    const weights = (n: number): number[][] => Array.from({ length: n }, () => Array(18).fill(0));
    const dynamic = { attack: weights(4), protect: weights(3) };
    dynamic.attack[1][2] = dynamic.protect[0][2] = 1;
    dynamic.attack[2][1] = dynamic.protect[1][1] = 1;
    const recheck = { tick: 2, delay: 0, cues: [[3, 2, 1, 0, 0]], dynamic, hold: 'once' as const };
    const plan = { tick: 0, delay: 0, prefixes: [[3, 0, 1, 0, 0]], freeze, recheck };
    const log = stepLog();
    const read = rushRead(plan, log);
    read(0, probeView(4151));
    read(1, probeView(4151));
    read(2, probeView(2417));
    expect(read.reply(2)).toEqual({ attack: 'darts', protect: 12 });
    read.hold!.dispatch({ equip: 811, slot: 6 }, near, true);
    read(3, { ...probeView(811), swing: 4151 });
    expect(read.reply(3)).toEqual({ attack: 'darts', protect: 13 });
    read(4, { ...probeView(811), swing: 811 });
    expect(read.reply(4)).toEqual({ attack: undefined, protect: 13 });
    read.hold!.dispatch({ cast: 2, component: 1192 }, near, true);
    expect(log.holdStats).toEqual({ started: 1, completed: 1, heldTicks: 1 });
    expect(() => rushRead({ ...plan, recheck: { ...recheck, dynamic: undefined } })).toThrow();
});

test('only the two-blood Flames spend releases a spell hold', () => {
    const held = attackHold('repeat');
    const view = (n: number) => ({ ...near, pack: [[3, 565, n]] });
    held.observe(view(20));
    for (const a of [null, { pray: 12 }, { cast: 2, component: 1189 }]) held.dispatch(a, near, true);
    expect(held.current()).toBeUndefined();
    held.dispatch({ cast: 2, component: 1192 }, near, true);
    expect(held.observe(view(17))).toBe('flames');
    expect(held.observe(view(17))).toBe('flames');
    expect(held.observe(view(15))).toBeUndefined();
    held.dispatch({ attack: 2 }, { ...near, weapon: 4151 }, false);
    expect(held.current()).toBe('whip');
});

test('selective hold leaves inherited dart feints free and keeps explicit darts through a chase', () => {
    const held = attackHold('explicit');
    const action = { equip: 811, slot: 6 };
    held.dispatch(action, near, false);
    expect(held.current()).toBeUndefined();
    held.dispatch(action, near, true);
    const v = { ...near, weapon: 811, armed: false, foe: { ...near.foe, distance: 4 } };
    const engine = offense('feint');
    expect(engine.act(4, v, true, 'darts', held.current())).toEqual({ attack: v.foe.index });
    expect(engine.act(4, { ...v, armed: true }, true, 'darts', held.current())).toBeUndefined();
});

test('a late learned intervention waits through ties and returns to Rush after one swing', () => {
    const weights = Array.from({ length: 3 }, () => Array.from({ length: 3 }, () => Array(18).fill(0)));
    weights[0][2][0] = .02;
    weights[1][1][0] = weights[1][2][0] = .03;
    weights[2][0][0] = 1;
    const freeze = { deathmatch: false, weights: Array(25).fill(0), margin: 0 };
    const recheck = { tick: 5, delay: 0, cues: [[3, 2, 1, 0, 0]], intervene: { weights, margin: .02 } };
    const plan = { tick: 0, delay: 0, prefixes: [[3, 0, 1, 0, 0]], freeze, recheck };
    const log = stepLog();
    const read = rushRead(plan, log);
    const missed = rushRead(plan);
    for (let t = 0; t <= 17; t++) {
        const v = probeView(t === 5 ? 2417 : 4151);
        if (t === 14) v.swing = 811;
        expect(read(t, v)).toBe(freeze);
        missed(t, probeView(4151));
        expect(missed.reply(t)).toBeUndefined();
        const expected = t === 12 || t === 13 ? 'darts' : undefined;
        expect(read.reply(t)?.attack).toBe(expected);
        expect(read.reply(t)?.protect).toBeUndefined();
        expect(read.committed()).toBe(expected);
        if (t === 12) read.hold!.dispatch({ equip: 811, slot: 4 }, v, true);
    }
    expect(log.intervention?.choice).toBe('12/darts');
    expect(log.intervention?.frames).toHaveLength(2);
    expect(log.holdStats).toEqual({ started: 1, completed: 1, heldTicks: 1 });
    expect(() => rushRead({ ...plan, recheck: { ...recheck, tick: 6 } })).toThrow();
});

test('the intervention uses only recent visible changes and supports a forced abstention', () => {
    const probe = intervention({ force: 'rush' });
    for (let t = 5; t <= 16; t++) {
        const view = probeView(t < 7 ? 4151 : 811);
        view.elementalCast = t === 5;
        expect(probe.observe(t, view)).toBeUndefined();
    }
    expect(probe.log.choice).toBe('rush');
    expect(probe.log.frames.map(x => x.slice(14, 16))).toEqual([[1, 1], [0, 0], [0, 0]]);
    expect(probe.log.frames.every(x => x.length === 18)).toBe(true);
    const forced = intervention({ force: '16/flames' });
    for (let t = 5; t < 16; t++) expect(forced.observe(t, near)).toBeUndefined();
    expect(forced.observe(16, near)).toBe('flames');
    expect(() => intervention({ force: '12/switch' })).toThrow();
    expect(() => intervention({ weights: [], margin: 0 })).toThrow();
    expect(() => intervention({ weights: [], margin: NaN })).toThrow();
});

function populationWeights() {
    return Array.from({ length: 6 }, () => Array<number>(20).fill(0));
}

test('Red can feint, react to a protection change, and return to the inherited attack', () => {
    const weights = populationWeights();
    weights[4][17] = 2;
    weights[5][15] = 1;
    weights[0][6] = 3;
    const log = stepLog();
    const actor = population({ role: 'red', weights }, log);
    const use = (t: number, v: MobileView) => {
        actor.observe(t, v);
        return actor.decide(t, v);
    };
    const v = { ...near, weapon: 4151, overhead: 8, armed: false, pack: [...near.pack!, [6, 811, 50]] };
    expect(use(0, v)).toBeUndefined();
    expect(use(1, { ...v, swing: 4151 })).toBe('feint');
    expect(use(2, { ...v, overhead: 16 })).toBe('wave');
    expect(use(3, { ...v, overhead: 32 })).toBe('whip');
    expect(use(4, v)).toBe('wave');
    expect(use(7, v)).toBeUndefined();
    expect(log.population).toEqual({ turns: 6, changes: 5, actions: [2, 1, 0, 0, 0, 1, 2] });
    const engine = offense('feint');
    engine.observe(1, { ...v, swing: 4151 });
    expect(engine.act(1, v, false, 'feint')).toEqual({ equip: 811, slot: 6 });
});

test('Blue waits for information, commits once and skips Red-only actions', () => {
    const weights = populationWeights();
    weights[1][14] = 1;
    weights[2][16] = 1;
    weights[0][18] = 2;
    weights[5][0] = 100;
    const log = stepLog();
    const actor = population({ role: 'blue', weights }, log);
    const initial = probeView(4151);
    const view = probeView(811);
    actor.observe(0, initial);
    expect(actor.decide(0, initial)).toBeUndefined();
    actor.observe(1, view);
    // A meal preempts the first offensive input, retaining the pending cue.
    actor.observe(2, view);
    expect(actor.decide(2, view)).toBe('darts');
    actor.dispatch({ equip: 811, slot: 4 }, view);
    actor.observe(3, { ...view, swing: 4151 });
    expect(actor.decide(3, view)).toBe('darts');
    actor.observe(4, { ...view, swing: 811 });
    expect(actor.decide(4, view)).toBeUndefined();
    expect(actor.committed()).toBeUndefined();
    actor.observe(5, { ...view, elementalCast: true });
    expect(actor.decide(5, view)).toBe('flames');
    expect(log.population).toEqual({ turns: 2, changes: 1, actions: [0, 0, 1, 1, 0, 0, 0] });
    const other = population({ role: 'blue', weights });
    other.observe(1, { ...view, hits: [{ type: 'damage_taken', damage: 6 }] });
    expect(other.decide(1, view)).toBe('whip');
    expect(() => population({ role: 'red', weights: weights.slice(1) })).toThrow();
    weights[0][0] = NaN;
    expect(() => population({ role: 'blue', weights })).toThrow();
});

test('seed 1603010015 records only a map-confirmed obstruction on the next cardinal step', () => {
    const v = { ...fieldView, x: 3090, z: 3740, breakContact: true, food: [0, 1] };
    const check = (walkable: boolean, toZ: number, deep = true) => {
        const record = recorder((level, x, z, nextX, nextZ) => {
            expect([level, x, z, nextX, nextZ]).toEqual([0, 3090, 3740, 3091, 3740]);
            return walkable;
        });
        const view = { ...v, breakContact: deep };
        record.check(213, view, { walk: [3108, toZ] }, false);
        record.check(214, view, null, false);
        return record.blockedSteps;
    };
    expect(check(false, 3740)).toEqual([[213, 3090, 3740, 3108, 3740]]);
    expect(() => check(true, 3740)).toThrow('No movement');
    expect(() => check(false, 3741)).toThrow('No movement');
    expect(() => check(false, 3740, false)).toThrow('No movement');
});
