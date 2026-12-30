import { expect, test } from 'bun:test';
import joint from '../../../control/bench/pvp/v15-joint/model.json';
import original from '../../../control/bench/pvp/v15-four/model.json';
import { jointArena, jointBrowser, jointWeights, type JointStudy } from '../../webclient/src/bot/joint-candidate.js';
import { fullCombat, type CombatConfig, type CombatFrame } from '../tools/lockstep/full-combat.js';
import { v15Audit } from '../tools/lockstep/v15.js';

const studies = Object.keys(joint) as JointStudy[];

test('temperature changes only the last coefficient and requires an independent seed', () => {
    expect(joint.sampling.weights.slice(0, -1)).toEqual(original.curriculum.weights.slice(0, -1));
    for (const seed of [NaN, -1, 1.5, 2 ** 32]) expect(() => jointWeights('sampling', seed)).toThrow('seed');
});

test('each study uses one frozen vector in both modes and supplies a browser factory', () => {
    for (const study of studies) {
        const seed = 424;
        const weights = jointWeights(study, seed);
        expect(weights.v15).toBe(joint[study].weights);
        expect(weights.allowRescue).toBe(false);
        expect(typeof jointBrowser(study, seed)).toBe('function');
        for (const mode of ['escape', 'deathmatch'] as const) {
            const config: CombatConfig = { mode, opponent: 3, seat: 0, map: { walk: () => true, sight: () => true } };
            const direct = fullCombat({ ...config, ...weights });
            const audit = v15Audit();
            const adapter = jointArena(study, { ...config, audit, fork: { at: 0, seed: 123 } }, seed);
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
            for (let t = 0; t < 24; t++) expect(adapter.step(t, frame)).toEqual(direct.step(t, frame));
            expect(audit.adjacentSnare).toBe(24);
        }
    }
});
