import { expect, test } from 'bun:test';
import { arenaCandidate, crossKitPolicy } from './cross-kit-candidate';
import { supplies } from '../../../engine/tools/lockstep/combat-loadout';
import { fullCombat, type CombatConfig, type CombatFrame } from '../../../engine/tools/lockstep/full-combat';

const settings: CombatConfig = {
    mode: 'escape',
    seat: 0,
    opponent: 23,
    map: { walk: () => true, sight: () => true }
};

function view(ancient: boolean, allowArea: boolean): CombatFrame {
    const worn = Array(14).fill(-1);
    worn[3] = 1205;
    return {
        x: 3100,
        z: 3689,
        foeX: 3105,
        foeZ: 3689,
        weapon: 1205,
        worn,
        slot: 0,
        spare: ancient ? 4675 : 1381,
        pack: ancient
            ? [
                  [0, 4675, 1],
                  [1, 560, 90],
                  [2, 565, 60],
                  [3, 555, 160]
              ]
            : [
                  [0, 1381, 1],
                  [1, 562, 15],
                  [2, 561, 30],
                  [3, 555, 90],
                  [4, 557, 90]
              ],
        food: [],
        points: 70,
        active: [],
        dead: false,
        hp: 99,
        maxHp: 99,
        foe: { index: 23, distance: 5, hp: null, maxHp: null, weapon: 4151 },
        overhead: 0,
        hits: [],
        magic: 99,
        ancient,
        allowArea,
        prayerLevel: 70,
        rules: {},
        canWear: () => true,
        authorized: true
    };
}

test('Cross-Kit keeps legal spellbooks, line of sight and target restrictions in both modes', () => {
    for (const mode of ['deathmatch', 'escape'] as const) {
        for (const ancient of [false, true])
            for (const area of [false, true]) {
                const v = view(ancient, area);
                const launch = () => arenaCandidate({ ...settings, mode });
                const a = launch().step(0, v);
                const spell = a.primary && 'cast' in a.primary ? a.primary.component : undefined;
                console.log(mode, ancient ? 'Ancient' : 'Standard', { area, spell });
                expect(supplies(v, v).magic.map(m => m.spell.component)).toContain(spell!);
                expect(launch().step(0, { ...v, authorized: false })).toEqual({ extras: [], primary: null });
                const restricted = launch().step(0, { ...v, rules: { noMagic: true } });
                expect(restricted.primary && 'cast' in restricted.primary).toBeFalsy();
                const blocked = arenaCandidate({ ...settings, mode, map: { ...settings.map, sight: () => false } }).step(0, v);
                expect(blocked.primary && 'cast' in blocked.primary).toBeFalsy();
            }
    }
});

test('Reject invalid weights at encounter start', () => {
    const params = crossKitPolicy('escape');
    for (const weights of [[], params.weights.map(() => NaN)]) {
        expect(() => fullCombat({ ...settings, ...params, weights })).toThrow('Invalid cross-kit policy');
    }
});
