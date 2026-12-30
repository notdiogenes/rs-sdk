import { expect, test } from 'bun:test';
import { randomStream } from '../tools/lockstep/clock.js';
import {
    castingRival,
    forward,
    backward,
    HIDDEN,
    INPUT,
    HEADS,
    OUTPUT,
    initialize,
    validate
} from '../tools/lockstep/zero-net.js';
import { ZeroActor } from '../tools/lockstep/zero.js';
import { League, prayerTargets } from '../tools/lockstep/zero-train.js';
import type { MobileAction, MobileView } from '../tools/lockstep/tactics.js';

test('whole-fight policy gradient matches finite differences including recurrent weights', () => {
    const w = initialize(27).weights;
    const mask = Array(OUTPUT).fill(true);
    mask[2] = false;
    const pass = () => {
        const first = forward(w, Array(INPUT).fill(0.3), Array(HIDDEN).fill(0), mask, () => 0.73);
        const second = forward(w, Array(INPUT).fill(0.1), first.hidden.slice(0, HIDDEN), mask, () => 0.39);
        first.labels.fill(-1); // Only the second decision has a loss.
        second.labels = HEADS.map(() => 0);
        let loss = 0,
            j = 0;
        for (const n of HEADS) {
            loss += Math.log(second.p[j]);
            j += n;
        }
        return { frames: [first, second], loss };
    };
    const grad = new Float64Array(w.length),
        { frames } = pass();
    backward(w, frames, 1, grad);
    for (const i of [0, INPUT, INPUT + 1, INPUT + HIDDEN, w.length - 1]) {
        const save = w[i],
            eps = 1e-5;
        w[i] = save + eps;
        const plus = pass().loss;
        w[i] = save - eps;
        const minus = pass().loss;
        w[i] = save;
        expect(grad[i]).toBeCloseTo((plus - minus) / (2 * eps), 6);
    }
    expect(frames[1].p[2]).toBe(0);
    expect(() => validate({ ...initialize(1), weights: [NaN] })).toThrow();
});

function observation(): MobileView {
    return {
        dead: false,
        hp: 99,
        maxHp: 99,
        x: 3107,
        z: 3753,
        weapon: 4151,
        food: [0, 1],
        hits: [],
        foe: { index: 2, distance: 3, weapon: 4151, hp: null, maxHp: null },
        foeX: 3110,
        foeZ: 3753,
        slot: 2,
        spare: 4675,
        points: 70,
        active: [],
        worn: [],
        pack: [
            [2, 4675, 1],
            [3, 3387, 1],
            [4, 4093, 1]
        ]
    };
}
test('seeded policies respect supply masks, geometry, food and five user events', () => {
    const run = () => {
        const actor = new ZeroActor(
            initialize(10),
            true,
            30,
            randomStream(8),
            () => false,
            () => false,
            true
        );
        return Array.from({ length: 80 }, (_, i) => {
            const extra: MobileAction[] = [];
            const a = actor.step(i, observation(), x => extra.push(x));
            expect(extra.length).toBeLessThanOrEqual(4);
            expect(a === null || 'attack' in a).toBe(true);
            return [a, ...extra];
        });
    };
    expect(run()).toEqual(run());
});
test('teacher labels include auxiliary equipment and prayer, stop before RL', () => {
    const league = new League({ method: 'imitation', init: 2, population: 1, demonstrations: 8, generation: 16 });
    const { own } = league.start(0);
    expect(league.teacher).toBe(true);
    const actor = new ZeroActor(
        own,
        true,
        30,
        () => 0.5,
        () => true,
        () => true,
        true
    );
    const a = actor.step(
        0,
        observation(),
        () => {
            throw Error('Double action');
        },
        { action: null, extra: [{ equip: 4675, slot: 2 }, { pray: 14 }, { pray: 10 }, { pray: 11 }] }
    );
    expect(a).toBeNull();
    expect(actor.frames[0].labels).toEqual([0, -1, 2, 1, 1, 0, 0]);
    expect(league.start(8).rival).toBeDefined();
    expect(league.teacher).toBe(false);
});

test('resuming an imitation league preserves optimizer, archive and random choices', () => {
    const spec = {
        method: 'imitation' as const,
        init: 419,
        population: 1,
        demonstrations: 8,
        generation: 64,
        saveRLState: true,
        saveDemoState: true
    };
    function play(league: League, first: number, count: number) {
        for (let round = first; round < first + count; round++) {
            const { own } = league.start(round);
            const actor = new ZeroActor(
                own,
                true,
                30,
                randomStream(111),
                () => false,
                () => false,
                true
            );
            actor.step(0, observation(), () => {});
            league.finish(round, actor, round % 2 === 0, true, round % 4 === 0, false);
        }
    }
    const original = new League(spec);
    play(original, 0, 72);
    const saved = JSON.parse(JSON.stringify(original.export().rollout));
    const next = { ...spec, demonstrations: 0, saveDemoState: false, resumeRL: saved };
    const resumed = new League(next);
    play(original, 72, 64);
    play(resumed, 0, 64);
    expect(resumed.export().rollout).toEqual(original.export().rollout);
    expect(resumed.start(80).rival).toEqual(original.start(152).rival);
    for (const change of [
        { init: 4 },
        { games: 63 },
        { draws: 0 },
        { hall: [] },
        { baseline: [-1, 0] },
        { optimizer: { ...saved.optimizer, v: [-1] } }
    ]) {
        expect(() => new League({ ...next, resumeRL: { ...saved, ...change } })).toThrow();
    }
    expect(() => new League({ ...next, demonstrations: 8 })).toThrow();
    expect(() => new League(spec).export()).toThrow('Partial generation');
});

test('casting drills alter only a copy of the rival, retaining action masks', () => {
    const archive = initialize(17);
    const boosted = castingRival(archive);
    expect(archive).toEqual(initialize(17));
    const mask = Array(OUTPUT).fill(true);
    const evaluate = (weights: number[]) =>
        forward(weights, Array(INPUT).fill(0), Array(HIDDEN).fill(0), mask, () => 0.4);
    const a = evaluate(archive.weights),
        b = evaluate(boosted.weights);
    expect(Math.log(b.p[2] / b.p[0] / (a.p[2] / a.p[0]))).toBeCloseTo(4, 10);
    expect(a.p.slice(5)).toEqual(b.p.slice(5));
    mask[2] = false;
    expect(evaluate(archive.weights)).toEqual(evaluate(boosted.weights));
});
test('protection labels use incoming rolls on their actual decisions and skip exhausted prayer', () => {
    const w = initialize(1).weights;
    const frames = [1, 0.5, 0.5, 0].map(x =>
        forward(w, Array(INPUT).fill(x), Array(HIDDEN).fill(0), Array(OUTPUT).fill(true), () => 0.3)
    );
    const spell = { tick: 0, style: 'barrage', protected: false };
    const { targets, stats } = prayerTargets({ frames }, [
        spell,
        { tick: 2, style: 'melee', protected: true },
        { ...spell, tick: 3 }
    ]);
    expect(Array.from(targets)).toEqual([1, 0, 2, 0]);
    expect(stats).toEqual({ magic: 2, melee: 1, guardedMagic: 0, guardedMelee: 1, skipped: 1 });
    for (const bad of [[spell, spell], [{ ...spell, tick: 4 }], [{ ...spell, style: 'ranged' }]])
        expect(() => prayerTargets({ frames }, bad)).toThrow('Unexpected Zero attack');
});
test('the auxiliary gradient matches log protection probability and leaves other output heads alone', () => {
    const w = initialize(23).weights;
    const pass = () => {
        const mask = Array(OUTPUT).fill(true),
            input = Array(INPUT).fill(0.4);
        const first = forward(w, input, Array(HIDDEN).fill(0), mask, () => 0.19);
        const last = forward(w, input, first.hidden.slice(0, HIDDEN), mask, () => 0.7);
        return { frames: [first, last], loss: 0.25 * Math.log(last.p[11]) };
    };
    const grad = new Float64Array(w.length),
        { frames } = pass();
    backward(w, frames, 0, grad, Int8Array.of(0, 1));
    const offset = w.length - OUTPUT * (HIDDEN + 1);
    expect(grad.slice(offset, offset + 10 * (HIDDEN + 1)).every(x => x === 0)).toBe(true);
    expect(grad.slice(offset + 13 * (HIDDEN + 1)).every(x => x === 0)).toBe(true);
    for (const i of [0, INPUT, offset + 11 * (HIDDEN + 1) + HIDDEN]) {
        const orig = w[i],
            eps = 1e-5;
        w[i] = orig + eps;
        const plus = pass().loss;
        w[i] = orig - eps;
        const minus = pass().loss;
        w[i] = orig;
        expect(grad[i]).toBeCloseTo((plus - minus) / (2 * eps), 7);
    }
    expect(() => backward(w, frames, 0, grad, Int8Array.of(1))).toThrow('Mismatched');
});
