import { expect, test } from 'bun:test';
import type { BotWorldState } from '../../../sdk/types';
import { campDialogueSafe, captainDefeatedSince, captainDuelActive } from './tourist-trap-captain';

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

test('camp dialogue requires quiet ticks, no live targets and no new hits', () => {
    const s = duelState(-1,false);
    Object.assign(s,{tick:50, combatEvents:[]});
    Object.assign(s.player!.combat,{targetType:'none',lastDamageTick:25});
    expect(campDialogueSafe(s,39)).toBe(false);
    expect(campDialogueSafe(s,38)).toBe(true);
    s.player!.combat.lastDamageTick=39;
    expect(campDialogueSafe(s,38)).toBe(false);
    s.player!.combat.lastDamageTick=25;
    Object.assign(s.nearbyNpcs[0]!,{distance:1,inCombat:true,options:['Attack']});
    expect(campDialogueSafe(s,38)).toBe(false);
    s.nearbyNpcs=[];
    s.player!.combat.targetType='npc';
    expect(campDialogueSafe(s,38)).toBe(false);
});
