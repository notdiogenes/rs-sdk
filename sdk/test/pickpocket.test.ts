import { expect, test } from 'bun:test';
import { BotActions } from '../actions';
import type { BotSDK } from '../index';
import type { BotWorldState, GameMessage } from '../types';

const line = (text: string, tick: number, type = 0, sender = ''): GameMessage =>
    ({ text, tick, type, sender, observationId: tick + 100, fromSelf: false });

function fixture(frames: (state: BotWorldState) => void, accepted = true) {
    const state = {
        inGame: true, tick: 7, dialog: { isOpen: false }, player: { x: 5, z: 2, lifeId: 1 },
        nearbyNpcs: [{ id: 21, index: 6, name: 'Hero', optionsWithIndex: [{ text: 'Pickpocket', opIndex: 3 }] }],
        skills: [{ name: 'Thieving', experience: 90 }], opFeedback: { opRejectedCount: 0 },
        gameMessages: [line("You pick the hero's pocket.", 7)],
    } as unknown as BotWorldState;
    const sdk = {
        getState: () => state, getSkill: () => state.skills[0],
        sendInteractNpc: async () => ({ success: accepted }),
        async waitForCondition(test: (s: BotWorldState) => boolean) {
            while (state.tick < 26) {
                state.tick++;
                frames(state);
                if (test(state)) return state;
            }
            throw new Error('No result');
        },
    } as unknown as BotSDK;
    return { state, pick: () => new BotActions(sdk).pickpocketNpc(state.nearbyNpcs[0]!) };
}

test('a map flag on arrival and previous XP do not mask a message-confirmed steal', async () => {
    const { state, pick } = fixture(s => {
        if (s.tick === 8) {
            s.opFeedback!.opRejectedCount++;
            s.skills[0]!.experience++;
            s.gameMessages.push(line("You pick the hero's pocket.", 8, 2, 'Player'));
        }
        if (s.tick === 9) s.gameMessages.push(line("You attempt to pick the hero's pocket.", 9));
        if (s.tick === 10) s.gameMessages.push(line("You pick the hero's pocket.", 10));
    });
    expect(await pick()).toMatchObject({ success: true });
    expect(state.tick).toBe(10);
});

test('keep a moving target outstanding through a late attempt after a map clear', async () => {
    const { state, pick } = fixture(s => {
        if (s.tick === 8) s.opFeedback!.opRejectedCount++;
        if (s.tick === 18) s.gameMessages.push(line("You attempt to pick the hero's pocket.", 18));
        if (s.tick === 19) s.gameMessages.push(line("You pick the hero's pocket.", 19));
    });
    expect((await pick()).success).toBe(true);
    expect(state.tick).toBe(19);
});

test('delayed XP from a win never overrides the next failure', async () => {
    const { pick } = fixture(s => {
        if (s.tick === 8) s.gameMessages.push(line("You attempt to pick the hero's pocket.", 8));
        if (s.tick === 9) {
            s.skills[0]!.experience++;
            s.gameMessages.push(line("You fail to pick the hero's pocket.", 9));
        }
    });
    expect(await pick()).toMatchObject({ success: false, reason: 'stunned', failureTick: 9 });
});

test('a stationary rejection waits for a possible acknowledgement, a lost send stops immediately', async () => {
    const a = fixture(s => { s.opFeedback!.opRejectedCount++; });
    expect((await a.pick()).reason).toBe('rejected');
    expect(a.state.tick).toBe(19);
    const b = fixture(() => {}, false);
    expect((await b.pick()).reason).toBe('dispatch_failed');
    expect(b.state.tick).toBe(7);
    expect((await fixture(() => {}).pick()).reason).toBe('not_started');
});
