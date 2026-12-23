import { expect, test } from 'bun:test';
import { createCombatAudit } from '../combat-audit';
import type { BotWorldState, CombatEvent, GameMessage, NearbyNpc } from '../types';

const npc = { id: 181, index: 41, name: 'Chaos druid', x: 2561, z: 3357, hp: 20 } as NearbyNpc;
const hit: CombatEvent = { tick: 101, observationId: 2, type: 'damage_dealt', damage: 5,
    sourceType: 'player', sourceIndex: -1, targetType: 'npc', targetIndex: npc.index };

function frame(tick: number, changes: Partial<BotWorldState> = {}): BotWorldState {
    return { tick, revision: tick - 99, inGame: true, combatEvents: [], gameMessages: [], nearbyNpcs: [npc],
        nearbyPlayers: [], skills: [], ...changes } as BotWorldState;
}

function fixture() {
    const events: Array<{ name: string; data: object }> = [];
    const observe = createCombatAudit((name, data) => events.push({ name, data }));
    return { events, observe };
}

test('combat audit logs fresh positive hits across publishes, including equal hits in the same tick', () => {
    const { observe, events } = fixture();
    const old = { ...hit, observationId: 1, tick: 100 };
    observe(frame(100, { combatEvents: [old] }));
    const current = frame(101, { combatEvents: [old, hit, { ...hit }, { ...hit, damage: 0 },
        { ...hit, sourceType: 'other_player' }, { ...hit, type: 'damage_taken' }] });
    observe(current);
    observe(frame(102, { combatEvents: current.combatEvents }));
    expect(events).toEqual(Array.from({ length: 2 }, () => ({ name: 'combat-hit-observed', data: {
        targetType: 'npc', targetId: npc.id, targetIndex: npc.index, targetName: npc.name, hp: npc.hp,
        x: npc.x, z: npc.z, level: undefined, tick: 101, damage: 5, observationId: 2, evidence: 'client_combat_event',
    } })));
});

test('observed defeats are counted once per visible life and slot reuse clears the old target', () => {
    const { observe, events } = fixture();
    const dead = { ...npc, hp: 0 };
    observe(frame(100));
    observe(frame(101, { combatEvents: [hit], nearbyNpcs: [dead] }));
    observe(frame(102, { combatEvents: [hit], nearbyNpcs: [dead] }));
    observe(frame(103, { nearbyNpcs: [{ ...npc, id: 2, name: 'Man', hp: 0 }] }));
    observe(frame(104));
    observe(frame(105, { combatEvents: [{ ...hit, tick: 105, observationId: 6 }], nearbyNpcs: [dead] }));
    expect(events.filter(e => e.name === 'combat-defeat-observed').map(e => e.data)).toEqual([
        expect.objectContaining({ targetIndex: 41, tick: 101, evidence: 'zero_hitpoints' }),
        expect.objectContaining({ targetIndex: 41, tick: 105, evidence: 'zero_hitpoints' }),
    ]);
    expect(events.some(e => e.name === 'combat-kill')).toBe(false);
});

test('server credit records NPC and player outcomes once and ignores player chat', () => {
    const { observe, events } = fixture();
    const msg = (fields: unknown[], options: Partial<GameMessage> = {}): GameMessage => ({ type: 0, sender: '',
        fromSelf: false, tick: 101, text: '[rs-sdk-combat-v1]' + JSON.stringify(fields), ...options });
    const npcHit = msg([1, 8300, 'hit', 'npc', 41, 181, 'Chaos druid', 2561, 3357, 0, 8]);
    const pvpKill = msg([2, 8300, 'kill', 'player', 105, null, 'Other player', 3200, 3500, 0, 42]);
    const spoof = msg([3, 8300, 'kill', 'player', 42, null, 'Other player', 3200, 3500, 0, 20], { type: 2, sender: 'Other player' });
    const combatXp = { name: 'Hitpoints', experience: 101, level: 10, baseLevel: 10 };
    observe(frame(100, { skills: [{ ...combatXp, experience: 100 }] }));
    const current = frame(101, { gameMessages: [npcHit, npcHit, pvpKill, spoof], skills: [combatXp] });
    observe(current);
    observe(frame(102, { gameMessages: current.gameMessages, skills: [combatXp] }));
    expect(events).toMatchObject([
        { name: 'combat-hit', data: { targetType: 'npc', targetId: 181, damage: 8, serverTick: 8300, evidence: 'server_credit' } },
        { name: 'combat-kill', data: { targetType: 'player', targetIndex: 105, targetName: 'Other player', damage: 42, evidence: 'server_credit' } },
        { name: 'combat-xp-gained', data: { xpGained: 1, skill: 'Hitpoints' } },
    ]);
});

test('a reset establishes a new baseline and keeps subsequent old-client events', () => {
    const { observe, events } = fixture();
    observe(frame(100));
    observe(frame(101, { combatEvents: [hit] }));
    const oldClientHit = { ...hit, tick: 100, observationId: undefined };
    observe(frame(100, { combatEvents: [oldClientHit] }));
    observe(frame(101, { combatEvents: [oldClientHit, { ...oldClientHit, tick: 101 }] }));
    expect(events.map(e => e.name)).toEqual(['combat-hit-observed', 'combat-hit-observed']);
});

test('unchanged event lists still observe new deaths and expire stale targets', () => {
    for (const delay of [1, 13]) {
        const { observe, events } = fixture();
        observe(frame(100));
        const shared = frame(101, { combatEvents: [hit] });
        observe(shared);
        for (let n = 1; n <= delay; n++) {
            observe({ ...shared, tick: 101 + n, revision: 2 + n,
                nearbyNpcs: n === delay ? [{ ...npc, hp: 0 }] : shared.nearbyNpcs });
        }
        expect(events.map(e => e.name)).toEqual(delay === 1
            ? ['combat-hit-observed', 'combat-defeat-observed'] : ['combat-hit-observed']);
    }
});
