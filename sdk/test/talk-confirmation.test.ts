import { expect, test } from 'bun:test';
import { BotActions } from '../actions';
import type { BotWorldState, NearbyNpc } from '../types';

function fixture(mode: string) {
    const npc = { index: 5741, id: 1060, name: 'Denulth', distance: 1 } as NearbyNpc;
    const state = {
        tick: 19048, inGame: true, player: { name: 'Tester', lifeId: 1, isDead: false, x: 1, z: 1 },
        nearbyNpcs: [npc], gameMessages: [], modalInterface: -1,
        dialog: { isOpen: false, isWaiting: false, options: [] },
    } as unknown as BotWorldState;
    const calls: number[] = [];
    const sdk = {
        getState: () => state,
        sendTalkToNpc: async (index: number) => { calls.push(index); return { success: true }; },
        waitForCondition: async (predicate: (s: BotWorldState) => boolean, ms: number) => {
            const end = state.tick + Math.ceil(ms / 400);
            while (state.tick++ < end) {
                if (state.tick === 19060) {
                    if (mode === 'cancel') throw new Error('cancelled');
                    if (mode === 'changed life') state.player!.lifeId++;
                    if (mode === 'changed NPC') npc.id++;
                    if (mode === 'away') npc.distance = 9;
                    if (mode === 'modal') state.modalInterface = 1908;
                    if (mode === 'bank') Object.assign(state, { bank: { isOpen: true } });
                    if (mode !== 'timeout') Object.assign(state.dialog, {
                        isOpen: true, options: [{ text: mode === 'choice' ? 'Accept' : 'Click here to continue' }],
                        allComponents: mode === 'unknown' ? [] : [{
                            id: mode === 'player' ? 970 : 4884,
                            text: mode === 'player' ? 'Tester' : mode === 'unrelated' ? 'Guard' : 'Denulth',
                        }],
                    });
                }
                if (predicate(state)) return state;
            }
            throw new Error('waitForCondition timed out');
        },
    };
    return { bot: new BotActions(sdk as never), npc, state, calls };
}

test.each(['player', 'target'])('confirms a late %s page on the original NPC dispatch', async mode => {
    const f = fixture(mode);
    expect((await f.bot.talkTo(f.npc)).success).toBeTrue();
    expect(f.calls).toEqual([5741]);
    expect(f.state.tick).toBe(19060);
});
test.each(['changed life', 'changed NPC', 'away', 'modal', 'bank', 'choice', 'unknown', 'unrelated', 'timeout'])(
    'refuses late dialogue on %s', async mode => {
        const f = fixture(mode);
        expect((await f.bot.talkTo(f.npc)).success).toBeFalse();
        expect(f.calls).toEqual([5741]);
        expect(f.state.tick).toBeLessThanOrEqual(19063);
    });
test('cancellation is not a retryable dialogue timeout', async () => {
    const f = fixture('cancel');
    await expect(f.bot.talkTo(f.npc)).rejects.toThrow('cancelled');
    expect(f.calls).toEqual([5741]);
});
