import { expect, test } from 'bun:test';
import { fullCombat, type CombatFrame, type CombatConfig } from '../tools/lockstep/full-combat.js';
import { V15_SIZE, v15Audit } from '../tools/lockstep/v15.js';
import { combatSession } from '../tools/lockstep/combat-session.js';
import checkpoint from '../../../control/bench/pvp/v15/model.json';

const config: CombatConfig = {
    opponent: 23,
    mode: 'deathmatch',
    seat: 0,
    map: { walk: () => true, sight: () => true },
    duel: { minZ: 3244, inside: (x, z) => x >= 3333 && x <= 3357 && z >= 3244 && z <= 3258 }
};
function water(delta: Partial<CombatFrame> = {}): CombatFrame {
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
            [2, 557, 4],
            [3, 385, 1]
        ],
        slot: 0,
        spare: 4151,
        food: [3],
        hp: 99,
        maxHp: 99,
        points: 70,
        active: [],
        dead: false,
        foe: { index: 23, distance: 1, hp: null, maxHp: null, weapon: 4151 },
        overhead: 0,
        hits: [{ type: 'damage_taken', damage: 0 }],
        magic: 50,
        ancient: false,
        allowArea: false,
        prayerLevel: 70,
        rules: {},
        canWear: () => true,
        authorized: true,
        ...delta
    };
}
// Synthetic weights exercise reachability only. They never enter the trainer.
const prefer = (i: number) => Array.from({ length: V15_SIZE }, (_, k) => +(k === i * 20));
test('one tile: independent weights can choose Snare, attack or a move from the same frame', () => {
    const order = (i: number) => fullCombat({ ...config, v15: prefer(i) }).step(0, water()).primary;
    expect(order(4)).toEqual({ cast: 23, component: 1582 });
    expect(order(1)).toEqual({ attack: 23 });
    expect(order(6)).toHaveProperty('walk');
});
test('spell legality, map sight and session authorization are independent of weights', () => {
    for (const delta of [{ rules: { noMovement: true } }, { rules: { noMagic: true } }, { authorized: false }, { pack: [] }, { ancient: true }]) {
        expect(fullCombat({ ...config, v15: prefer(4) }).step(0, water(delta)).primary).toBeNull();
    }
    expect(fullCombat({ ...config, v15: prefer(4) }).step(0, water({ magic: 49 })).primary).toEqual({ cast: 23, component: 1572 });
    const blocked = { ...config, map: { ...config.map, sight: () => false } };
    expect(fullCombat({ ...blocked, v15: prefer(4) }).step(0, water()).primary).toBeNull();
    expect(() => fullCombat({ ...config, v15: [1] })).toThrow();
    expect(() => fullCombat({ ...config, v15: prefer(1), weights: [1] })).toThrow();
});
test('zero parameters never delegate a command to the inherited fighter', () => {
    const audit = v15Audit();
    const actor = fullCombat({ ...config, v15: prefer(-1), audit });
    expect(actor.step(0, water())).toEqual({ primary: null, extras: [] });
    expect(audit.adjacentSnare).toBe(1);
    expect(audit.counts.wait).toBe(1);
    actor.stop();
    expect(actor.step(1, water()).primary).toBeNull();
    expect(audit.steps).toBe(1);
});
test('same authorized observations reach the same trained policy in both paths', () => {
    const foe = { key: '23/foe', distance: 1, weapon: 4151, overhead: 0 };
    const context = { npc: false, blocked: false, native: true, surface: true, attack: 99, ranged: 99, autoSpell: '', nearby: [foe], threats: [foe], duel: { slot: 23, opponent: foe.key, started: true, noFood: false, noPrayer: false } };
    const v15 = checkpoint.weights;
    const a = v15Audit(),
        b = v15Audit();
    const direct = fullCombat({ ...config, v15, audit: a });
    const session = combatSession({ ...config, v15, audit: b, allowRescue: false, opponentKey: foe.key, escapeModel: { byKit: {}, fallback: { eat: 60, overhead: 'close', boost: false, swap: false } } });
    expect(session.step(0, water({ hits: [] }), context)).toEqual({ primary: null, extras: [] });
    expect(b.steps).toBe(0);
    for (let t = 1; t <= 12; t++) {
        const v = water({ hp: 100 - t * 6, incomingStyle: 'melee' });
        expect(session.step(t, v, context)).toEqual(direct.step(t, v));
    }
    expect(a).toEqual(b);
    expect(a.steps).toBe(12);
});
