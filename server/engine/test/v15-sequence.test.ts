import { expect, test } from 'bun:test';
import { fullCombat, type CombatConfig, type CombatFrame } from '../tools/lockstep/full-combat.js';
import { v15Audit, type V15Audit } from '../tools/lockstep/v15.js';
import { V15_SEQUENCE_SIZE } from '../tools/lockstep/v15-sequence.js';
import { sequenceWeights, sequenceArena } from '../../webclient/src/bot/sequence-candidate.js';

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
