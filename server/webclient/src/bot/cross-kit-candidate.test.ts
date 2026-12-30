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

import { crossKit, PARAMETERS } from '../../../engine/tools/lockstep/cross-kit';
import { tide, TIDE_PARAMETERS } from '../../../engine/tools/lockstep/tide';

test('Replacement retains compatible special and rapid commands only', () => {
    for (const weapon of [1215, 811]) {
        const v = view(false, false);
        v.worn![3] = v.weapon = weapon;
        v.foe.distance = 1;
        v.foeX = v.x + 1;
        const weights = Array(TIDE_PARAMETERS).fill(0);
        weights[weapon === 811 ? 14 : 0] = 2;
        const command = weapon === 811 ? { rapid: 1771 as const } : { special: true as const };
        const orders = { primary: { attack: 23 }, extras: [command] };
        expect(crossKit(settings, v, orders, weights).extras).toEqual([command]);
        expect(crossKit(settings, v, orders, weights.slice(0, PARAMETERS)).extras).toEqual([]);
        if (weapon === 1215) expect(crossKit(settings, { ...v, rules: { noSpecial: true } }, orders, weights).extras).toEqual([]);
        v.pack!.push([6, weapon, 1]);
        v.weapon = v.worn![3] = 1205;
        expect(crossKit(settings, v, orders, weights).extras).toEqual([{ equip: weapon, slot: 6 }]);
    }
});

test('Learned movement, eating and prayer obey action masks and resource limits', () => {
    const v = view(false, false);
    v.pack!.push([7, 385, 1]);
    v.hp = 70;
    const weights = Array(TIDE_PARAMETERS).fill(0);
    const step = tide(settings, weights);
    const order = () => ({ primary: { attack: 23 }, extras: [{ pray: 12 }] });
    weights[PARAMETERS] = 2;
    expect(step(0, v, order()).primary).toHaveProperty('walk');
    weights[PARAMETERS + 18 * 3] = 2;
    expect(step(1, v, order()).primary).toEqual({ eat: 7, id: 385 });
    expect(step(2, v, order()).primary).toHaveProperty('walk');
    weights[PARAMETERS + 18 * 4] = 2;
    expect(step(5, { ...v, rules: { noMovement: true, noFood: true } }, order())).toEqual({ primary: { attack: 23 }, extras: [] });
});

test('Adaptive preference is a model input and the archived checkpoint is invariant', async () => {
    const { adaptivePolicy, adaptiveArena } = await import('./adaptive-candidate');
    const { tidePolicy } = await import('./tide-candidate');
    const { ADAPTIVE_PARAMETERS } = await import('../../../engine/tools/lockstep/tide');
    const v = view(false, false);
    const weights = Array(ADAPTIVE_PARAMETERS).fill(0);
    // A synthetic probe isolates the signed preference input from the trained coefficients.
    weights[TIDE_PARAMETERS + 3] = 1;
    const step = (safety: number, w: number[]) =>
        tide({ ...settings, safety }, w)(0, v, { primary: null, extras: [] });
    expect(step(0, weights).primary).toBeNull();
    expect(step(100, weights).primary).toHaveProperty('walk');
    const old = tidePolicy('escape').weights;
    expect(step(0, old)).toEqual(step(100, old));
    expect(() => adaptivePolicy('escape', 50, old)).toThrow('Wrong checkpoint');
    for (const mode of ['escape', 'deathmatch'] as const) {
        const policy = adaptivePolicy(mode);
        expect(policy.safety).toBe(50);
        expect(policy.weights.length).toBe(ADAPTIVE_PARAMETERS);
        expect(policy.weights).toBe(adaptivePolicy('escape', 0).weights);
        for (const safety of [0, 25, 50, 75, 100]) {
            const config = { ...settings, mode, safety };
            const frame = view(true, false);
            expect(adaptiveArena(config).step(0, frame)).toEqual(fullCombat({ ...config, ...adaptivePolicy(mode, safety) }).step(0, frame));
            expect(adaptiveArena(config).step(0, { ...frame, authorized: false })).toEqual({ primary: null, extras: [] });
        }
    }
});

test('Unified v14 shares one policy across Arena modes, browser preferences and spellbooks', async () => {
    const { unifiedArena, unifiedPolicy } = await import('./unified-candidate');
    const { UNIFIED_PARAMETERS } = await import('../../../engine/tools/lockstep/tide');
    const { weights } = unifiedPolicy('escape');
    expect(weights).toHaveLength(UNIFIED_PARAMETERS);
    expect(() => unifiedPolicy('escape', 50, weights.slice(0, -7))).toThrow('Wrong checkpoint');
    for (const mode of ['escape', 'deathmatch'] as const) {
        for (const safety of [0, 25, 50, 75, 100]) {
            const config = { ...settings, mode, safety };
            const policy = unifiedPolicy(mode, safety);
            expect(policy.weights).toBe(weights);
            expect(policy.safety).toBe(safety);
            for (const ancient of [false, true]) {
                const frame = view(ancient, false);
                const step = (v: CombatFrame) => unifiedArena(config).step(0, v);
                expect(step(frame)).toEqual(fullCombat({ ...config, ...policy }).step(0, frame));
                expect(step({ ...frame, authorized: false })).toEqual({ primary: null, extras: [] });
                const masked = step({ ...frame, rules: { noPrayer: true, noMovement: true, noMagic: true } });
                expect(masked.primary && ('walk' in masked.primary || 'cast' in masked.primary)).toBeFalsy();
                expect(masked.extras.some(a => a && 'pray' in a)).toBe(false);
            }
        }
    }
});
