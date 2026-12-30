import { expect, test } from 'bun:test';
import { fullCombat, type CombatConfig, type CombatFrame } from '../tools/lockstep/full-combat.js';
import { v15Audit, type V15Audit } from '../tools/lockstep/v15.js';
import { V15_SEQUENCE_SIZE } from '../tools/lockstep/v15-sequence.js';
import { sequenceWeights, sequenceArena } from '../../webclient/src/bot/sequence-candidate.js';
import { studyWeights, studyArena } from '../../webclient/src/bot/four-candidate.js';

const config: CombatConfig = { opponent: 3, mode: 'deathmatch', seat: 0, map: { walk: () => true, sight: () => true }, duel: { minZ: 3244, inside: () => true } };
function frame(): CombatFrame {
    const worn = Array(14).fill(-1);
    worn[3] = 1383;
    return {
        x: 3345,
        z: 3250,
        foeX: 3346,
        foeZ: 3250,
        weapon: 1383,
        worn,
        pack: [
            [0, 4151, 1],
            [1, 561, 3],
            [2, 557, 4]
        ],
        slot: 0,
        spare: 4151,
        food: [],
        hp: 99,
        maxHp: 99,
        points: 70,
        active: [],
        dead: false,
        foe: { index: 3, distance: 1, hp: 99, maxHp: 99, weapon: 4151 },
        overhead: 0,
        hits: [],
        magic: 50,
        ancient: false,
        allowArea: false,
        prayerLevel: 70,
        rules: {},
        canWear: () => true,
        authorized: true
    };
}
function episode(explore?: number) {
    const audit: V15Audit = v15Audit();
    const fighter = fullCombat({ ...config, ...sequenceWeights(), audit, explore });
    const actions = Array.from({ length: 24 }, (_, i) => fighter.step(i, frame()));
    return { audit, actions };
}
test('training samples reproducible sequences, holding each latent choice for six decisions', () => {
    const a = episode(77);
    expect(episode(77)).toEqual(a);
    expect(episode(78).actions).not.toEqual(a.actions);
    const trace = a.audit.trace!;
    for (let i = 0; i < trace.length; i++) {
        const token = trace[i - (i % 6)]![1]!;
        expect(trace[i]![47 + token]).toBe(1);
        if (i % 6) expect(trace[i]![1]).toBe(-1);
        if (i > 0) expect(trace[i]![23 + trace[i - 1]![0]!]).toBe(1);
    }
});
test('arena and browser load one deterministic checkpoint without exploration', () => {
    const audit: V15Audit = v15Audit();
    const fighter = sequenceArena({ ...config, audit, explore: 77 });
    const actions = Array.from({ length: 24 }, (_, i) => fighter.step(i, frame()));
    expect({ actions, audit }).toEqual(episode());
    expect(audit.trace).toBeUndefined();
    expect(audit.adjacentSnare).toBe(24);
});
test('control and restriction masks', () => {
    const audit = v15Audit();
    const zero = fullCombat({ ...config, v15: Array(V15_SEQUENCE_SIZE).fill(0), audit });
    expect(zero.step(0, frame())).toEqual({ primary: null, extras: [] });
    const fighter = fullCombat({ ...config, ...sequenceWeights(), explore: 55 });
    for (let t = 0; t < 20; t++) {
        const order = fighter.step(t, { ...frame(), rules: { noMovement: true } });
        expect(order.primary && 'cast' in order.primary).toBeFalsy();
        expect(order.primary && 'walk' in order.primary).toBeFalsy();
    }
});

test('four-study entry points keep inference seed separate from learned weights', () => {
    expect(() => studyWeights('inference')).toThrow('seed');
    for (const arm of ['contrast', 'curriculum', 'diversity'] as const) {
        expect(studyWeights(arm, 77).explore).toBeUndefined();
    }
    const play = (seed: number) => {
        const audit: V15Audit = v15Audit();
        const fighter = studyArena('inference', { ...config, audit }, seed);
        const actions = Array.from({ length: 48 }, (_, t) => fighter.step(t, frame()));
        expect(audit.trace).toBeUndefined();
        expect(audit.adjacentSnare).toBe(48);
        return actions;
    };
    expect(play(55)).toEqual(play(55));
    const original = [...studyWeights('inference', 0).v15];
    original[original.length - 1] = 0;
    const greedy = fullCombat({ ...config, v15: original });
    expect(Array.from({ length: 24 }, (_, t) => greedy.step(t, frame()))).toEqual(episode().actions);
});

test('trajectory forks preserve the prefix and geography records actual movement', () => {
    const play = (seed: number) => {
        const audit: V15Audit = v15Audit();
        const fighter = fullCombat({
            ...config, mode: 'escape', duel: undefined, ...studyWeights('contrast'),
            audit, explore: 701, fork: { at: 6, seed }
        });
        for (let t = 0; t < 30; t++) {
            fighter.step(t, { ...frame(), x: 3100, z: 3550 - t, foeX: 3101, foeZ: 3550 - t });
        }
        return audit.trace!;
    };
    const x = play(15), y = play(36);
    expect(x).toHaveLength(30);
    expect(x.slice(0, 6)).toEqual(y.slice(0, 6));
    expect(x.slice(6)).not.toEqual(y.slice(6));
    expect(x[0]![52]).toBeCloseTo(30 / 240);
    expect(x[1]![57]).toBe(-0.5);
    expect(x[6]!.slice(51, 59)).toEqual(y[6]!.slice(51, 59));
});

test('recording Sequence at 0.15 leaves the sampled decisions unchanged', () => {
    const run = (record: boolean) => {
        const audit: V15Audit = v15Audit();
        if (record) audit.trace = [];
        const fighter = studyArena('inference', { ...config, audit }, 350);
        const actions = Array.from({ length: 48 }, (_, t) => fighter.step(t, frame()));
        const { trace, ...summary } = audit;
        return { trace, actions, summary };
    };
    const plain = run(false);
    const recorded = run(true);
    expect(plain.trace).toBeUndefined();
    expect(recorded.trace).toHaveLength(48);
    expect(recorded.actions).toEqual(plain.actions);
    expect(recorded.summary).toEqual(plain.summary);
});

test('the learned continuation head can retain or renew a code across multiple periods', () => {
    const run = (bias: number) => {
        const audit: V15Audit = { ...v15Audit(), trace: [] };
        const { v15 } = studyWeights('inference', 52);
        const w = [...v15.slice(0, -1), bias, ...Array<number>(55).fill(0), 0.15];
        const fighter = fullCombat({ ...config, v15: w, explore: 52, audit });
        for (let t = 0; t < 24; t++) fighter.step(t, frame());
        return audit.trace!;
    };
    const keep = run(100);
    const renew = run(-100);
    expect(keep).toHaveLength(24);
    expect(renew.slice(0, 6)).toEqual(keep.slice(0, 6));
    const plan = keep[0]![1]!;
    for (let t = 1; t < keep.length; t++) {
        expect(keep[t]![47 + plan]).toBe(1);
        expect(keep[t]![1]).toBe(t % 6 ? -1 : -2);
        if (t % 6 === 0) expect(renew[t]![1]).toBeGreaterThanOrEqual(0);
        else expect(renew[t]![1]).toBe(-1);
    }
    expect(run(0)).toEqual(run(0));
});
