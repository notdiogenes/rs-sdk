import { expect, test } from 'bun:test';
import { expandNativeTick } from './native-patches.js';
import { applyPatch, StatePublisher } from '../../../../sdk/state-stream.js';
import type { BotWorldState } from '../bot/types.js';

function fixture() {
    return {
        tick: 7,
        nearbyPlayers: [
            { kind: 'player', index: 2, name: 'First', animId: 10, hp: 2, inCombat: true, combatTargetType: 'npc' },
            { kind: 'player', index: 5, name: 'Second', animId: 6, hp: null, inCombat: false, combatTargetType: 'none' }
        ],
        gameMessages: [{ text: 'same', tick: 3 }, { text: 'same', tick: 6 }]
    } as unknown as BotWorldState;
}

test('private deltas restore independent SDK rows, preserve order, and retain repeated chat observations', () => {
    const before = fixture();
    const subscriber = new StatePublisher(true, true);
    subscriber.next(before);
    const next = expandNativeTick(before, { patch: { tick: 8 },
        rows: { nearbyPlayers: [1, [0, { animId: -1, inCombat: false, hp: null, combatTargetType: 'none' }]] },
        chatTail: [1, [{ text: 'same', tick: 8, sender: '', fromSelf: false, type: 0 }]] });
    expect(before).toEqual(fixture());
    expect(next.nearbyPlayers.map(row => row.index)).toEqual([5, 2]);
    expect(next.nearbyPlayers[0]).toBe(before.nearbyPlayers[1]!);
    expect(next.nearbyPlayers[1]).toMatchObject({ name: 'First', animId: -1, hp: null, inCombat: false });
    expect(next.gameMessages.map(row => row.tick)).toEqual([6, 8]);
    const frame = subscriber.next(next);
    expect(frame.rows?.nearbyPlayers).toEqual([1, next.nearbyPlayers[1]!]);
    expect(frame).not.toHaveProperty('chatTail');
    if (frame.type !== 'state_patch') throw Error('Expected patch');
    expect(applyPatch(before, 1, structuredClone(frame))).toEqual(next);
});

test('legacy frames, new identities and skipped subscriber frames use complete data', () => {
    const before = fixture();
    const subscriber = new StatePublisher(true, true);
    subscriber.next(before);
    const replacement = { ...before.nearbyPlayers[1]!, name: 'Another' };
    const middle = expandNativeTick(before, { patch: { tick: 8, gameMessages: [] },
        rows: { nearbyPlayers: [replacement, 0] } });
    const next = expandNativeTick(middle, { patch: { tick: 9 }, rows: { nearbyPlayers: [[0, { animId: 2 }]] } });
    const frame = subscriber.next(next);
    expect(frame.rows).toBeUndefined();
    expect(next.nearbyPlayers[0]).toMatchObject({ name: 'Another', animId: 2 });
    expect(next.gameMessages).toEqual([]);
    expect(before).toEqual(fixture());
});

test('invalid references and attempts to change identity fail without modifying the prior state', () => {
    const before = fixture();
    for (const change of [[3, { animId: 1 }], [0, { name: 'changed' }], [0, { animId: null }],
        [0, { inCombat: 1 }], [1, { hp: 'bad' }], [0, { combatTargetType: 'bad' }], [0, {}],
        [0, { index: 45 }], [0, JSON.parse('{"__proto__":{}}')]]) {
        expect(() => expandNativeTick(before, { patch: {}, rows: { nearbyPlayers: [change] } })).toThrow();
    }
    for (const keep of [-1, 0, 1.5, 3]) expect(() => expandNativeTick(before, { patch: {}, chatTail: [keep, []] })).toThrow();
    expect(() => expandNativeTick(before, { patch: { gameMessages: [] }, chatTail: [1, []] })).toThrow();
    expect(before).toEqual(fixture());
});

test('compact frames need exact baselines, including after skipped chat and player updates', () => {
    const before = fixture();
    const fast = new StatePublisher(true, true, true), slow = new StatePublisher(true, true, true);
    for (const reader of [fast, slow]) reader.next(before);
    const change = (tick: number) => ({ patch: { tick }, rows: { nearbyPlayers: [[0, { animId: tick }], 1] },
        chatTail: [1, [{ text: 'same', tick, sender: '', fromSelf: false, type: 0 }]] as [number, BotWorldState['gameMessages']] });
    const middle = expandNativeTick(before, change(8));
    const next = expandNativeTick(middle, change(9));
    for (const [i, state] of [middle, next].entries()) {
        const frame = fast.next(state);
        if (frame.type !== 'state_patch') throw Error('Expected patch');
        expect(frame.changes).toEqual({ tick: i + 8 });
        expect(frame.chatTail).toEqual(change(i + 8).chatTail);
        expect(frame.rows).toEqual(change(i + 8).rows);
        expect(applyPatch(i ? middle : before, i + 1, structuredClone(frame))).toEqual(state);
    }
    const catchup = slow.next(next);
    expect(catchup.rows).toBeUndefined();
    expect(catchup).not.toHaveProperty('chatTail');
    expect(applyPatch(before, 1, catchup)).toEqual(next);
});
