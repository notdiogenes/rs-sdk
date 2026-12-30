import { expect, test } from 'bun:test';
import { fullCombat, emptyOrders, type CombatConfig, type CombatFrame } from '../tools/lockstep/full-combat.js';
import { supplies } from '../tools/lockstep/combat-loadout.js';
import { spells } from '../tools/lockstep/combat-items.js';
import { combatSession, type Context } from '../tools/lockstep/combat-session.js';
import type { Threat } from '../tools/lockstep/assistant.js';

const inside = (x: number, z: number) => x >= 3333 && x <= 3357 && z >= 3244 && z <= 3258;
const config: CombatConfig = {
    mode: 'escape',
    seat: 0,
    opponent: 23,
    duel: { minZ: 3244, inside },
    map: { walk: () => true, sight: () => true }
};
function frame(delta: Partial<CombatFrame> = {}): CombatFrame {
    const worn = Array(14).fill(-1);
    worn[3] = 1205;
    return {
        x: 3345,
        z: 3250,
        foeX: 3348,
        foeZ: 3250,
        weapon: 1205,
        worn,
        slot: 0,
        spare: 1381,
        pack: [
            [0, 1381, 1],
            [1, 562, 20],
            [2, 379, 1]
        ],
        food: [2],
        points: 70,
        active: [],
        dead: false,
        hp: 99,
        maxHp: 99,
        foe: { index: 23, distance: 3, hp: null, maxHp: null, weapon: 4151 },
        overhead: 0,
        hits: [],
        magic: 99,
        ancient: false,
        allowArea: false,
        prayerLevel: 70,
        rules: {},
        canWear: () => true,
        authorized: true,
        ...delta
    };
}
const bolt = spells.find(s => s.name === 'wind bolt')!.component;

test('Duel Arena floor, air staff rune substitution and slot-specific food', () => {
    const actor = fullCombat(config);
    const v = frame();
    const actions = actor.step(0, v);
    expect(actions.extras).toContainEqual({ equip: 1381, slot: 0 });
    expect(actions.primary).toEqual({ cast: 23, component: bolt });
    expect(supplies(v, v).healing).toBe(12);
    expect(actor.step(1, frame({ hp: 16 })).primary).toEqual({ eat: 2, id: 379 });
});

test('a missing permission, stale observation, departure or opponent change stops the encounter', () => {
    for (const next of [
        { authorized: false },
        { dead: true },
        { hp: 0 },
        { foeX: 3364 },
        { foe: { ...frame().foe, index: 24 } },
        { pack: undefined }
    ]) {
        const actor = fullCombat(config);
        expect(actor.step(0, frame(next))).toEqual(emptyOrders());
        expect(actor.step(1, frame())).toEqual(emptyOrders());
    }
    for (const t of [8, 10]) {
        const actor = fullCombat(config);
        expect(actor.step(8, frame()).primary).not.toBeNull();
        expect(actor.step(t, frame())).toEqual(emptyOrders());
    }
    const actor = fullCombat(config);
    actor.stop();
    expect(actor.step(0, frame())).toEqual(emptyOrders());
});

test('no food, prayer, movement, equipment, spells, special or attacks when rules prohibit them', () => {
    const blocked = frame({
        hp: 10,
        rules: {
            noMagic: true,
            noPrayer: true,
            noMovement: true,
            noMelee: true,
            noEquipment: true,
            noRanged: true,
            noFood: true,
            noSpecial: true
        }
    });
    expect(fullCombat(config).step(0, blocked)).toEqual(emptyOrders());
    for (const change of [
        { rules: { noEquipment: true } },
        { rules: { noMagic: true } },
        { magic: 1 },
        { canWear: () => false },
        { pack: [[0, 1381, 1]] }
    ]) {
        const v = frame(change);
        expect(supplies(v, v).magic).toHaveLength(0);
        expect(fullCombat(config).step(0, v).primary).toEqual({ attack: 23 });
    }
});

test('an observed staff cast consumes the next four ticks, then recheck the rune supply', () => {
    const actor = fullCombat(config);
    const v = frame({ castObserved: true, pack: [[0, 1381, 1]] });
    for (let t = 1; t <= 4; t++) {
        expect(actor.step(t, { ...v, castObserved: t === 1 }).primary).toBeNull();
    }
    expect(actor.step(5, frame({ pack: [[0, 1381, 1]] })).primary).toEqual({ attack: 23 });
});

test('ranged attacks require compatible ammunition and respect disabled movement', () => {
    const worn = frame().worn!;
    worn[3] = 841;
    const v = frame({ worn, weapon: 841, pack: [], food: [], rules: { noMovement: true } });
    expect(supplies(v, v).ranged).toHaveLength(0);
    worn[13] = 882;
    expect(fullCombat(config).step(0, v).primary).toEqual({ attack: 23 });
    expect(fullCombat(config).step(0, { ...v, foeX: 3354, foe: { ...v.foe, distance: 9 } }).primary).toBeNull();
});
test('offensive specials require energy, a compatible weapon and permission', () => {
    const v = frame({ weapon: 1215, pack: [], food: [], foeX: 3346, foe: { ...frame().foe, distance: 1 }, energy: 100 });
    v.worn![3] = 1215;
    expect(fullCombat(config).step(0, v).extras).toContainEqual({ special: true });
    for (const change of [{ energy: 24 }, { rules: { noSpecial: true } }, { armed: true }]) {
        expect(fullCombat(config).step(0, { ...v, ...change }).extras).not.toContainEqual({ special: true });
    }
});
test('an incoming style change on cooldown can switch protection', () => {
    const actor = fullCombat(config);
    expect(actor.step(0, frame({ incomingStyle: 'ranged' })).extras).toContainEqual({ pray: 13 });
    expect(actor.step(1, frame({ active: [13], castObserved: true, incomingStyle: 'magic' })).extras).toContainEqual({
        pray: 12
    });
});
test('no area permission limits the Ancient book to single-target ice', () => {
    const v = frame({
        ancient: true,
        pack: [
            [0, 555, 6],
            [1, 560, 4],
            [2, 565, 2]
        ],
        food: []
    });
    expect(supplies(v, v).magic[0].spell.component).toBe(12871);
    expect(supplies(v, { ...v, allowArea: true }).magic[0].spell.component).toBe(12891);
    expect(supplies(v, { ...v, magic: 1 }).magic).toHaveLength(0);
});

const foe: Threat = { key: '23/A', distance: 3, weapon: 4675, overhead: 0 };
const sight = (p: Threat = foe, facing = false): Context => ({
    npc: false,
    blocked: false,
    native: true,
    surface: true,
    attack: 99,
    ranged: 99,
    autoSpell: '',
    nearby: [p],
    threats: facing ? [p] : []
});
const start = {
    ...config,
    duel: undefined,
    opponentKey: foe.key,
    escapeModel: {
        byKit: {},
        fallback: { eat: 60, overhead: 'close' as const, boost: false, swap: false },
        rescue: { depleted: { eat: 60, overhead: 'close' as const, boost: false, swap: false, withdraw: 3 } }
    }
};
const contact: CombatFrame['hits'] = [{ type: 'damage_taken', damage: 0 }];
const wild = (v: Partial<CombatFrame> = {}) => frame({ x: 3107, z: 3753, foeX: 3110, foeZ: 3753, ...v });
test('late Blitz needs the confirmed cast, matching freeze, same isolated player and a hit', () => {
    for (const scenario of ['confirmed', 'noHit', 'wrongSpell', 'noFreeze', 'swap', 'crowded', 'unmarked', 'late']) {
        const actor = combatSession(start);
        const caster = { ...foe, castEffect: scenario === 'wrongSpell' ? undefined : 366 };
        const v = wild({ iceCaught: scenario === 'noFreeze' ? undefined : 24 });
        expect(actor.step(0, v, sight(caster, scenario !== 'unmarked'))).toEqual(emptyOrders());
        const next = sight();
        if (scenario === 'swap') next.nearby = [{ ...foe, weapon: 4151 }];
        if (scenario === 'crowded') next.nearby = [foe, { ...foe, key: '24/B' }];
        actor.step(1, wild(), next);
        actor.step(2, wild(), sight());
        actor.step(3, wild({ hits: ['noHit', 'late'].includes(scenario) ? [] : contact }), sight());
        if (scenario === 'late') actor.step(4, wild({ hits: contact }), sight());
        expect(actor.delayed).toBe(scenario === 'confirmed');
        expect(actor.contact).toBe(scenario === 'confirmed' ? 3 : -1);
    }
});

test('a gap, ambiguous attacker, lost authorization, NPC or slot reuse ends a session', () => {
    for (const failure of ['gap', 'other', 'npc', 'changed', 'permission', 'blocked', 'stop']) {
        const actor = combatSession(start);
        actor.step(0, wild({ hits: contact }), sight(foe, true));
        const next = sight(foe, true);
        if (failure === 'changed') next.nearby = [{ ...foe, key: '23/B' }];
        if (failure === 'other') next.threats.push({ ...foe, key: '24/B' });
        if (failure === 'npc') next.npc = true;
        if (failure === 'blocked') next.blocked = true;
        if (failure === 'stop') actor.stop();
        expect(
            actor.step(failure === 'gap' ? 2 : 1, wild({ hits: contact, authorized: failure !== 'permission' }), next)
        ).toEqual(emptyOrders());
        expect(actor.stopped).toBeTrue();
        expect(actor.step(3, wild({ hits: contact }), sight(foe, true))).toEqual(emptyOrders());
    }
});

test('only depleted Escape openings take the mapped fallback and never issue offense', () => {
    const poor = wild({ points: 4, hits: contact });
    const actor = combatSession(start);
    const orders = actor.step(0, poor, sight(foe, true));
    expect(actor.rescue).toBeTrue();
    expect(orders.primary).toBeNull();
    expect(orders.extras.some(a => a && 'walk' in a)).toBeTrue();
    const fed = combatSession(start);
    fed.step(0, wild({ hits: contact }), sight(foe, true));
    fed.step(1, poor, sight(foe, true));
    expect(fed.rescue).toBeFalse();
    const dm = combatSession({ ...start, mode: 'deathmatch' });
    dm.step(0, poor, sight(foe, true));
    expect(dm.rescue).toBeFalse();
});

test('a started ring can confirm its own delayed hit but cannot bypass opponent or food rules', () => {
    const ring = { opponent: foe.key, slot: 23, started: true, noFood: true, noPrayer: true };
    const options = { ...start, duel: config.duel };
    const actor = combatSession(options);
    expect(actor.step(0, frame(), { ...sight(), duel: ring })).toEqual(emptyOrders());
    const response = actor.step(1, frame({ hp: 9, hits: contact }), { ...sight(), duel: ring });
    expect(response.primary).toEqual({ cast: 23, component: bolt });
    expect(response.extras.some(a => a && 'pray' in a)).toBeFalse();
    for (const change of [{ started: false }, { slot: 24 }, { opponent: '23/B' }]) {
        const fresh = combatSession(options);
        expect(fresh.step(0, frame({ hits: contact }), { ...sight(foe, true), duel: { ...ring, ...change } })).toEqual(
            emptyOrders()
        );
        expect(fresh.stopped).toBeTrue();
    }
});
test('approach a distant target only in a permitted mobile magic duel', () => {
    const v = frame({ foeX: 3357, foe: { ...frame().foe, distance: 12 }, rules: { noMelee: true } });
    expect(fullCombat(config).step(0, v).primary).toEqual({ walk: [3349, 3250] });
    expect(fullCombat(config).step(0, { ...v, rules: { noMelee: true, noMovement: true } }).primary).toBeNull();
});

test('only repeated adjacent swings justify a melee guard through a staff switch and a cast overrides it', () => {
    const actor = combatSession({ ...start, mode: 'deathmatch' });
    function step(t: number, cue: Partial<Threat>, active: number) {
        const visible = { ...foe, weapon: 2415, distance: 1, ...cue };
        return actor.step(
            t,
            wild({
                foeX: 3108,
                foe: { ...wild().foe, distance: 1, weapon: visible.weapon },
                active: [active],
                hits: t === 0 ? contact : []
            }),
            sight(visible, true)
        ).extras;
    }
    const swing = { animation: 1658, weapon: 4151 };
    expect(step(0, swing, 12)).toContainEqual({ pray: 14 });
    expect(step(1, {}, 14)).toContainEqual({ pray: 12 });
    step(2, {}, 12);
    step(3, {}, 12);
    expect(step(4, swing, 12)).toContainEqual({ pray: 14 });
    expect(step(5, {}, 12)).toContainEqual({ pray: 14 });
    expect(step(6, { castEffect: 366 }, 14)).toContainEqual({ pray: 12 });
});

test('confirmed delayed Blitz contact also reaches the depleted Escape policy', () => {
    const actor = combatSession(start);
    const poor = wild({ points: 4, iceCaught: 24 });
    actor.step(0, poor, sight({ ...foe, castEffect: 366 }, true));
    actor.step(1, poor, sight());
    actor.step(2, poor, sight());
    const response = actor.step(3, { ...poor, hits: contact }, sight());
    expect(actor.delayed).toBeTrue();
    expect(actor.rescue).toBeTrue();
    expect(response.primary).toBeNull();
    for (let t = 4; t < 23; t++) {
        const frozen = actor.step(t, { ...poor, iceCaught: 0 }, sight());
        expect(frozen.extras.some(a => a && 'walk' in a)).toBeFalse();
    }
    const thaw = actor.step(23, { ...poor, iceCaught: 0 }, sight());
    expect(thaw.extras.some(a => a && 'walk' in a)).toBeTrue();
});

test('Rapid requires the observed tab and legal ammunition, followed by a fresh attack', () => {
    const opts = { ...config, efficiency: { ranged: { rapid: true } } };
    for (const [weapon, ammo, button] of [
        [841, 882, 1771],
        [811, -1, 4453]
    ]) {
        const v = frame({ weapon, rapid: false, pack: [], food: [] });
        v.worn![3] = weapon;
        v.worn![13] = ammo;
        const first = fullCombat(opts).step(0, v);
        expect(first.extras).toContainEqual({ rapid: button });
        expect(first.primary).toEqual({ attack: 23 });
        for (const change of [{ rapid: undefined }, { rapid: true }, { rules: { noRanged: true } }, { authorized: false }]) {
            expect(fullCombat(opts).step(0, { ...v, ...change }).extras).not.toContainEqual({ rapid: button });
        }
        if (weapon === 841) {
            v.worn![13] = -1;
            expect(fullCombat(opts).step(0, v).extras).not.toContainEqual({ rapid: button });
        }
    }
});

test('cooldown steps stay near first contact, honor freezes and respect movement restrictions', () => {
    const opts = { ...start, mode: 'deathmatch' as const, efficiency: { melee: { step: true } } };
    for (const scenario of ['open', 'frozen', 'restricted', 'outside']) {
        const actor = fullCombat(opts);
        const v = wild({
            weapon: 1333,
            pack: [],
            food: [],
            foeX: 3108,
            foe: { ...frame().foe, distance: 1 },
            rules: { noMovement: scenario === 'restricted' },
            overhead: 8,
            iceCaught: scenario === 'frozen' ? 24 : undefined
        });
        v.worn![3] = 1333;
        actor.step(0, { ...v, usedWeapon: 1333 });
        const pos = scenario === 'outside' ? { x: 3101, foeX: 3102 } : {};
        const next = actor.step(1, { ...v, ...pos });
        expect(!!next.primary && 'walk' in next.primary).toBe(scenario === 'open');
    }
});

test('the first melee cue can cover a later staff display, but a cast cancels the read', () => {
    const actor = fullCombat({ ...start, efficiency: { standard: { guard: true } } });
    const v = wild({ foeX: 3108, foe: { ...frame().foe, distance: 1, weapon: 2415 }, active: [12] });
    actor.step(0, { ...v, incomingStyle: 'melee' });
    expect(actor.step(1, v).extras).toContainEqual({ pray: 14 });
    expect(actor.step(2, { ...v, incomingStyle: 'magic', active: [14] }).extras).toContainEqual({ pray: 12 });
    // No new cast on tick 3. Resume the original controller's prayer choice.
    const baseline = fullCombat(start);
    baseline.step(0, { ...v, incomingStyle: 'melee' });
    baseline.step(1, v);
    baseline.step(2, { ...v, incomingStyle: 'magic', active: [14] });
    expect(actor.step(3, v)).toEqual(baseline.step(3, v));
});

test('finishing a ready hit cannot defer a critical heal or overrule a food restriction', () => {
    const opts = { ...start, efficiency: { standard: { finish: true } } };
    const v = wild({ foeX: 3108, foe: { ...frame().foe, distance: 1 }, hp: 34 });
    expect(fullCombat(opts).step(0, v).primary).toEqual({ eat: 2, id: 379 });
    expect(fullCombat(opts).step(0, { ...v, rules: { noFood: true } }).primary).not.toEqual({ eat: 2, id: 379 });
});
