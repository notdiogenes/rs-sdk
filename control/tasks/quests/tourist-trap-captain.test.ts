import { expect, test } from 'bun:test';
import type { BotWorldState } from '../../../sdk/types';
import { captainDefeatedSince, captainDuelActive } from './tourist-trap-captain';

const duelState = (targetIndex: number, captainInCombat: boolean, hp = 30) => ({
    player: { combat: { inCombat: true, targetType: 'npc', targetIndex } },
    nearbyNpcs: [{ id: 830, index: 18, inCombat: captainInCombat, hp }],
}) as BotWorldState;

test('combat with another NPC does not authorize an attack on the Captain', () => {
    expect(captainDuelActive(duelState(22, true))).toBe(false);
    expect(captainDuelActive(duelState(18, false))).toBe(false);
    expect(captainDuelActive(duelState(18, true, 0))).toBe(false);
    expect(captainDuelActive(duelState(18, true))).toBe(true);
});

test('only recent system confirmation counts as the Captain’s defeat', () => {
    const state = (text: string, tick: number, sender = '', type = 0) => ({
        gameMessages: [{ text, tick, sender, type }],
    }) as BotWorldState;
    const confirmation = 'You kill the captain!';
    expect(captainDefeatedSince(state(confirmation, 11, 'Other player', 2), 10)).toBe(false);
    expect(captainDefeatedSince(state(confirmation, 9), 10)).toBe(false);
    expect(captainDefeatedSince(state('The guards move off leaving you stranded in the desert.', 11), 10)).toBe(false);
    expect(captainDefeatedSince(state(confirmation, 11), 10)).toBe(true);
});
