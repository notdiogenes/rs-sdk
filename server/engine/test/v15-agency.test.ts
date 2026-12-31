import { expect, test } from 'bun:test';
import bank from '../../../control/bench/pvp/v15-agency/model.json';
import { fullCombat, type CombatConfig, type CombatFrame } from '../tools/lockstep/full-combat.js';
import { v15Audit } from '../tools/lockstep/v15.js';
import { V15_AGENCY_SIZE } from '../tools/lockstep/v15-sequence.js';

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

test('one policy chooses contexts in Wilderness and Deathmatch without changing the map input', () => {
    expect(bank.step8.length).toBe(V15_AGENCY_SIZE);
    for (const mode of ['escape', 'deathmatch'] as const) {
        const audit = { ...v15Audit(), trace: [] as number[][], switches: 0, modes: [] as number[] };
        const policy = fullCombat({ ...config, mode, v15: bank.step8, audit });
        for (let i = 0; i < 120; i++) policy.step(i, frame);
        expect(audit.modes.reduce((a, b) => a + b, 0)).toBe(20);
        expect(audit.switches).toBeGreaterThan(0);
        for (const [i, row] of audit.trace.entries()) {
            expect(row[4]).toBe(mode === 'escape' ? 1 : -1);
            expect(row[59]! + row[67]! + row[75]!).toBe(1);
            for (const j of [59, 67, 75]) expect(row[j]).toBe(audit.trace[i - i % 6]![j]);
        }
        expect(audit.adjacentSnare).toBeGreaterThan(0);
    }
});

test('the autonomous vector rejects an externally assigned pursuit role', () => {
    expect(() => fullCombat({ ...config, pursuit: true, v15: bank.step8 })).toThrow('Invalid pursuit');
});

test('hierarchical policy holds its own goal across four plan intervals on both maps', () => {
    const v15 = [...bank.step8.slice(0, -1), 24, bank.step8.at(-1)!];
    for (const mode of ['escape', 'deathmatch'] as const) {
        const audit = { ...v15Audit(), trace: [] as number[][], switches: 0, modes: [] as number[] };
        const policy = fullCombat({ ...config, mode, v15, audit });
        for (let i = 0; i < 121; i++) policy.step(i, frame);
        expect(audit.modes.reduce((a, b) => a + b, 0)).toBe(6);
        expect(audit.switches).toBeGreaterThan(0);
        for (const [i, row] of audit.trace.entries()) {
            for (const j of [59, 67, 75]) expect(row[j]).toBe(audit.trace[i - i % 24]![j]);
            expect(row[1] === -1).toBe(i % 6 !== 0);
        }
    }
    expect(() => fullCombat({ ...config, pursuit: true, v15 })).toThrow('Invalid pursuit');
    v15[v15.length - 2] = 6;
    expect(() => fullCombat({ ...config, v15 })).toThrow('Invalid goal period');
});
