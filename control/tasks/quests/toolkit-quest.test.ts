import { expect, test } from 'bun:test';
import { settleQuestReward } from './toolkit-quest';
import type { QuestContext } from './shared';

function fixture() {
    const state = { player: { lifeId: 5, isDead: false }, inGame: true, modalOpen: true,
        dialog: { isOpen: false, isWaiting: false, options: [] }, questJournal: { 8438: 'complete' } };
    const events: string[] = [];
    const ctx = {
        sdk: {
            getState: () => state, getDialog: () => state.dialog,
            waitForTicks: async () => state,
            sendClickDialog: async () => { events.push('continue'); state.dialog.isOpen = false; },
        },
        bot: { closeInterface: async () => {
            events.push('close');
            state.modalOpen = false;
            state.dialog.isOpen = true;
        } },
    } as unknown as QuestContext;
    return { ctx, state, events };
}

test('Death Plateau closes the reward and a conversation arriving behind it', async () => {
    const { ctx, events } = fixture();
    await settleQuestReward(ctx, 8438);
    expect(events).toEqual(['close', 'continue']);
});

test('an incomplete journal cannot satisfy reward cleanup', async () => {
    const { ctx, state } = fixture();
    state.questJournal[8438] = 'in-progress';
    await expect(settleQuestReward(ctx, 8438)).rejects.toThrow('completion state changed');
});
