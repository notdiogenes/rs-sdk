import { expect, test } from 'bun:test';
import bank from '../../../control/bench/pvp/v15-roles/model.json';
import parallel from '../../../control/bench/pvp/v15-parallel/model.json';
import { fullCombat, type CombatConfig, type CombatFrame } from '../tools/lockstep/full-combat.js';
import { v15Audit } from '../tools/lockstep/v15.js';
import { V15_ROLE_SIZE } from '../tools/lockstep/v15-sequence.js';

const config: CombatConfig = {
    mode: 'deathmatch', seat: 0, opponent: 3, safety: 50, explore: 42,
    map: { walk: () => true, sight: () => true }
};
const worn = Array(14).fill(-1);
worn[3] = 1383;
const frame: CombatFrame = {
    x: 3100, z: 3690, foeX: 3101, foeZ: 3690, weapon: 1383, worn,
    pack: [[0, 4151, 1], [1, 561, 3], [2, 557, 4]],
    slot: 0, spare: 4151, food: [], hp: 99, maxHp: 99, points: 70, active: [], dead: false,
    foe: { index: 3, distance: 1, hp: 99, maxHp: 99, weapon: 4151 },
    overhead: 0, hits: [], magic: 50, ancient: false, allowArea: false, prayerLevel: 70,
    rules: {}, canWear: () => true, authorized: true
};

test('the same starting vector preserves the previous action stream before training', () => {
    for (const mode of ['escape', 'deathmatch'] as const) {
        const old = fullCombat({ ...config, mode, v15: parallel.step18.weights });
        const next = fullCombat({ ...config, mode, v15: bank.step0 });
        for (let t = 0; t < 24; t++) expect(next.step(t, frame)).toEqual(old.step(t, frame));
    }
});

test('only the requested role features are active, including observed opponent motion', () => {
    expect(bank.step8.length).toBe(V15_ROLE_SIZE);
    for (const role of [0, 1, 2]) {
        const audit = { ...v15Audit(), trace: [] as number[][] };
        const policy = fullCombat({ ...config, mode: role === 0 ? 'escape' : 'deathmatch', pursuit: role === 1, v15: bank.step8, audit });
        policy.step(0, frame);
        policy.step(1, { ...frame, foeZ: frame.z - 2, foe: { ...frame.foe, distance: 2 } });
        expect(audit.trace.length).toBe(2);
        for (const i of [0, 1, 2]) {
            expect(audit.trace[0]![59 + 8 * i]).toBe(+(i === role));
            expect(audit.trace[1]![64 + 8 * i]).toBe(i === role ? -1 : 0);
        }
    }
});

test('pursuit cannot be silently applied to a duel, a legacy model or a runner', () => {
    const pursuit = { ...config, pursuit: true, v15: bank.step8 };
    expect(() => fullCombat({ ...pursuit, duel: { minZ: 0, inside: () => true } })).toThrow('Invalid pursuit');
    expect(() => fullCombat({ ...pursuit, v15: parallel.step18.weights })).toThrow('Invalid pursuit');
    expect(() => fullCombat({ ...pursuit, mode: 'escape' })).toThrow('Invalid pursuit');
});
