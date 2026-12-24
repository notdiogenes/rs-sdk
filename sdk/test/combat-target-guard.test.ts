import { expect, test } from 'bun:test';
import { CombatTargetGuard } from '../combat-target-guard';
import type { BotWorldState, NearbyNpc } from '../types';

function fixture(emptyRounds = 2) {
    const guard = new CombatTargetGuard({ emptyRounds });
    const npc = { id: 117, index: 53, hp: 35 } as NearbyNpc;
    const other = { ...npc, index: npc.index + 1 };
    const state = {
        inGame: true, tick: 100, revision: 500, nearbyNpcs: [npc, other], combatEvents: [],
        skills: [{ name: 'Attack', baseLevel: 99, experience: 15_000_000 }],
        player: { lifeId: 1, level: 0, hp: 99, maxHp: 99, isDead: false,
            combat: { inCombat: false, targetType: 'npc', targetIndex: npc.index } },
    } as unknown as BotWorldState;
    function round(target = npc) {
        guard.begin(state, target);
        state.tick += 2;
        return guard.observe(state);
    }
    return { guard, state, npc, other, round };
}

test('only a repeated empty round defers selection, for exactly eight ticks on one account', () => {
    const { guard, state, npc, other, round } = fixture();
    expect(round()).toBeUndefined();
    expect(guard.observe(state)).toBeUndefined();
    expect(round()).toBe(112);
    expect(guard.blockedUntil(npc, 111)).toBe(112);
    expect(guard.blockedUntil(other, 105)).toBeUndefined();
    expect(new CombatTargetGuard().blockedUntil(npc, 105)).toBeUndefined();
    expect(guard.blockedUntil({ ...npc, id: 118 }, 105)).toBeUndefined();
    expect(guard.blockedUntil(npc, 112)).toBeUndefined();
});

test('switching opponents and a sustained fight break an empty streak', () => {
    const { guard, state, npc, other, round } = fixture();
    round();
    expect(round(other)).toBeUndefined();
    expect(round()).toBeUndefined();
    guard.begin(state, npc);
    state.player!.combat.inCombat = true;
    state.tick += 2;
    guard.observe(state);
    expect(guard.size).toBe(0);
    state.tick += 7;
    state.player!.combat.inCombat = false;
    guard.observe(state);
    expect(round()).toBeUndefined();
});

for (const event of ['xp', 'health', 'hit', 'kill', 'dead', 'missing', 'respawn', 'plane', 'disconnect'] as const) {
    test('a short engagement clears the streak on ' + event, () => {
        const { guard, state, npc, round } = fixture();
        round();
        guard.begin(state, npc);
        state.tick++;
        switch (event) {
            case 'xp': state.skills[0]!.experience++; break;
            case 'health': npc.hp = 25; break;
            case 'hit': case 'kill':
                state.combatEvents.push({ type: event === 'hit' ? 'damage_dealt' : 'kill', targetType: 'npc',
                    targetIndex: npc.index, observationId: 501, tick: state.tick, damage: 1, sourceIndex: 1, sourceType: 'player' });
                state.revision = 501;
                break;
            case 'dead': npc.hp = 0; break;
            case 'missing': state.nearbyNpcs = []; break;
            case 'respawn': state.player!.lifeId++; break;
            case 'plane': state.player!.level++; break;
            case 'disconnect': state.inGame = false; break;
        }
        expect(guard.observe(state)).toBeUndefined();
        expect(guard.size).toBe(0);
        npc.hp = 35;
        state.inGame = true;
        state.nearbyNpcs = [npc];
        expect(round()).toBeUndefined();
    });
}

test('confirmed respawns bypass a cooldown even when the NPC type and slot are reused', () => {
    const { guard, state, npc, round } = fixture(1);
    expect(round()).toBe(110);
    state.tick++;
    state.adjacentNpcAppearances = [{ tick: state.tick, level: 0, id: npc.id, index: npc.index, x: 1, z: 2,
        armedAtAppearance: false, collisionDirty: false, stateDeferred: false }];
    guard.observe(state);
    expect(guard.size).toBe(0);
    expect(round()).toBe(113);
    guard.observe(state);
    expect(guard.size).toBe(1);
    guard.forget(npc.index);
    expect(guard.size).toBe(0);
});

test('explicit failures defer only the failed NPC and expired slots are released', () => {
    const { guard, state, npc, other } = fixture();
    expect(guard.defer(state, npc)).toBe(108);
    expect(guard.blockedUntil(other, state.tick)).toBeUndefined();
    state.tick += 8;
    guard.observe(state);
    expect(guard.size).toBe(0);
    expect(() => new CombatTargetGuard({ emptyRounds: 0 })).toThrow(RangeError);
    expect(() => new CombatTargetGuard({ cooldownTicks: Infinity })).toThrow(RangeError);
});
