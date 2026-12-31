import { expect, test } from 'bun:test';
import { fullCombat, type CombatConfig, type CombatFrame } from '../tools/lockstep/full-combat.js';
import { holdDuration } from '../tools/lockstep/ice-effects.js';
import { strideStablePolicy } from '../../webclient/src/bot/stride-stable-candidate.js';
import { unifiedPolicy } from '../../webclient/src/bot/unified-candidate.js';

function setup(wild = false, historical = false) {
    const x = wild ? 3107 : 3345,
        z = wild ? 3660 : 3250;
    const policy = historical ? unifiedPolicy : strideStablePolicy;
    const config: CombatConfig = {
        mode: 'deathmatch',
        seat: 0,
        opponent: 23,
        map: { walk: () => true, sight: () => true },
        duel: wild ? undefined : { minZ: 3244, inside: (a, b) => a >= 3333 && a <= 3357 && b >= 3244 && b <= 3258 },
        ...policy('deathmatch', 50)
    };
    const worn = Array(14).fill(-1);
    worn[3] = 1383;
    const v: CombatFrame = {
        x,
        z,
        foeX: x + 1,
        foeZ: z,
        worn,
        weapon: 1383,
        food: [3],
        spare: 4151,
        slot: 0,
        pack: [
            [0, 4151, 1],
            [1, 561, 3],
            [2, 557, 4],
            [3, 385, 1]
        ],
        hp: 99,
        maxHp: 99,
        points: 70,
        active: [],
        dead: false,
        foe: { index: 23, distance: 1, hp: null, maxHp: null, weapon: 4151 },
        overhead: 8,
        hits: [],
        magic: 50,
        ancient: false,
        allowArea: false,
        prayerLevel: 70,
        rules: {},
        canWear: () => true,
        authorized: true
    };
    return { config, v };
}

function switchPrayer({ config, v }: ReturnType<typeof setup>) {
    const actor = fullCombat(config);
    actor.step(0, { ...v, overhead: 32 });
    const order = actor.step(1, v);
    return { actor, order };
}

for (const wild of [false, true]) {
    test((wild ? 'Wilderness' : 'Duel') + ' · a visible prayer switch permits adjacent Snare and a confirmed hold permits walk-under', () => {
        const pair = setup(wild);
        const { v } = pair;
        const { actor, order } = switchPrayer(pair);
        expect(order.primary).toEqual({ cast: 23, component: 1582 });
        expect(switchPrayer(setup(wild, true)).order.primary).toEqual({ attack: 23 });
        const after = {
            ...v,
            pack: [
                [0, 4151, 1],
                [3, 385, 1]
            ]
        };
        expect(actor.step(2, { ...after, castObserved: true, signals: { castEffect: 180 } }).primary).toEqual({ walk: [v.foeX!, v.z] });
        const overlap = { ...after, x: v.foeX!, foe: { ...v.foe, distance: 0 } };
        expect(actor.step(3, overlap).primary).toBeNull();
        expect(actor.step(4, overlap).primary).toBeNull();
        const exit = actor.step(5, overlap).primary;
        if (!exit || !('walk' in exit)) throw Error('Expected a step out');
        expect(Math.max(Math.abs(exit.walk[0] - v.foeX!), Math.abs(exit.walk[1] - v.z))).toBe(1);
        const miss = switchPrayer(pair).actor;
        expect(miss.step(2, { ...after, castObserved: true }).primary).not.toEqual({ walk: [v.foeX!, v.z] });
    });
}

test('the same timing resolves the legal spell for each kit', () => {
    for (const [ancient, area, id] of [
        [false, false, 1592],
        [true, false, 12871],
        [true, true, 12891]
    ] as const) {
        const { v, config } = setup(true);
        v.ancient = ancient;
        v.magic = 99;
        v.allowArea = area;
        v.pack = ancient
            ? [
                  [0, 4151, 1],
                  [1, 560, 50],
                  [2, 565, 50]
              ]
            : [
                  [0, 4151, 1],
                  [1, 561, 5],
                  [2, 557, 5]
              ];
        expect(switchPrayer({ config, v }).order.primary).toEqual({ cast: 23, component: id });
    }
});
test('the original Arena kit can still cast at one tile', () => {
    const { config, v } = setup(true);
    v.worn = [4089, 2412, 1708, 4151, 2503, 3842, -1, 2497, -1, 778, 3105, -1, -1, -1];
    v.spare = 4675;
    v.weapon = 4151;
    v.ancient = true;
    v.magic = 99;
    v.food = [6, 7];
    v.pack = [4675, 3387, 4093, 560, 555, 565, 385, 385].map((id, i) => [i, id, i >= 3 && i <= 5 ? 50 : 1]);
    for (const allowArea of [true, false]) expect(switchPrayer({ config, v: { ...v, allowArea } }).order.primary).toEqual({ cast: 23, component: allowArea ? 12891 : 12871 });
});

test('only visible hold impacts count, with protection applied to Standard spells', () => {
    for (const [id, duration] of [
        [181, 8],
        [180, 16],
        [179, 24],
        [361, 8],
        [363, 16],
        [367, 24],
        [369, 32]
    ] as const) {
        expect(holdDuration(id, false)).toBe(duration);
        expect(holdDuration(id, true)).toBe(id < 200 ? duration / 2 : duration);
    }
    for (const id of [undefined, 0, 177, 178, 360, 362, 366, 368]) expect(holdDuration(id, false)).toBe(0);
});
test('no illegal Snare, no forced adjacent opener and no movement when rooted', () => {
    const { v, config } = setup();
    for (const delta of [{ rules: { noMagic: true } }, { rules: { noMovement: true } }, { pack: [] }, { ancient: true }, { authorized: false }]) {
        expect(switchPrayer({ config, v: { ...v, ...delta } }).order.primary).not.toEqual({ cast: 23, component: 1582 });
    }
    const blocked = { ...config, map: { ...config.map, sight: () => false } };
    expect(switchPrayer({ config: blocked, v }).order.primary).not.toEqual({ cast: 23, component: 1582 });
    expect(fullCombat(config).step(0, { ...v, overhead: 0 }).primary).toEqual({ attack: 23 });
    const { actor } = switchPrayer({ config, v });
    for (let t = 2; t < 6; t++) {
        const primary = actor.step(t, { ...v, signals: t === 2 ? { impact: 180, castEffect: 180 } : {}, castObserved: t === 2 }).primary;
        expect(primary && 'walk' in primary).toBeFalsy();
    }
});

test('a confirmed Snare suppresses repeat holds until duration and immunity expire', () => {
    const { config, v } = setup();
    const actor = fullCombat(config);
    const target = { ...v, foeX: v.x + 2, foe: { ...v.foe, distance: 2 } };
    const snare = { cast: 23, component: 1582 };
    expect(actor.step(0, target).primary).toEqual(snare);
    for (let t = 1; t < 22; t++) {
        const frame = t === 1 ? { ...target, signals: { castEffect: 180 }, castObserved: true } : target;
        expect(actor.step(t, frame).primary).not.toEqual(snare);
    }
    expect(actor.step(22, target).primary).toEqual(snare);
});

import { guidedExecution } from '../tools/lockstep/guided-execution.js';

test('v15.1 counts only eligible opportunities and keeps a resolved hold', () => {
    const { config, v } = setup();
    const frame = { ...v, overhead: 0, freezeLeft: -6 };
    const strike = { extras: [], primary: { attack: 23 } };
    const cast = { extras: [], primary: { cast: 23, component: 1582 } };
    const decide = guidedExecution(config, { patience: 1, exit: 1, recovery: true });
    const observe = () => {};
    for (const delta of [{ freezeLeft: -5 }, { rules: { noMagic: true } }, { rules: { noMovement: true } }, { pack: [] }, { overhead: 32 }]) {
        expect(decide({ ...frame, ...delta }, strike, 0, false, observe)).toBe(strike);
    }
    expect(decide(frame, strike, 0, true, observe)).toBe(strike);
    expect(decide(frame, strike, 1, false, observe)).toBe(strike);
    expect(decide(frame, strike, 0, false, observe)).toBe(strike);
    expect(decide(frame, strike, 0, false, observe)).toEqual(cast);
    expect(decide(frame, cast, 0, false, observe)).toBe(cast);
});

test('v15.1 repairs a missing step only with a hold, cooldown and exit', () => {
    const { config, v } = setup();
    const frame = { ...v, freezeLeft: 10 };
    const idle = { extras: [], primary: null };
    const decide = guidedExecution(config, { patience: 1, exit: 1, recovery: true });
    const observe = () => {};
    expect(decide(frame, idle, 4, true, observe)).toBe(idle);
    expect(decide(frame, idle, 1, false, observe)).toBe(idle);
    expect(decide({ ...frame, freezeLeft: 3 }, idle, 4, false, observe)).toBe(idle);
    config.map.walk = () => false;
    expect(decide(frame, idle, 4, false, observe)).toBe(idle);
    config.map.walk = () => true;
    expect(decide(frame, idle, 4, false, observe).primary).toEqual({ walk: [v.foeX, v.foeZ] });
    const overlap = { ...frame, x: v.foeX!, foe: { ...v.foe, distance: 0 } };
    expect(decide(overlap, idle, 2, false, observe).primary).toBeNull();
    expect(decide(overlap, idle, 1, false, observe).primary).toEqual({ walk: [v.x, v.z] });
});
