import { expect, test } from 'bun:test';
import { leaveInitialExam, waitForWorkmanSafety } from './the-dig-site';
import type { QuestContext } from './shared';

function examinerFixture(closeSucceeds = true) {
    const events: string[] = [];
    const state = { inventory: [{id: 683}], dialog: {isOpen: true} };
    const ctx = {
        sdk: {
            getDialog: () => state.dialog,
            waitForCondition: async (matches: (s: typeof state) => boolean) => {
                if (!matches(state)) {
                    events.push('letter accepted');
                    state.inventory.length = 0;
                }
                if (!matches(state)) throw new Error('Expected transition did not occur');
                events.push(state.dialog.isOpen ? 'question open' : 'question closed');
                return state;
            },
            sendCloseModal: async () => {
                events.push('close');
                if (closeSucceeds) state.dialog.isOpen = false;
                return { success: closeSucceeds, message: 'Close rejected' };
            },
        },
    } as unknown as QuestContext;
    return { ctx, events, state };
}

test('the examiner takes the stamped letter before the unanswerable dialogue is closed', async () => {
    const { ctx, events } = examinerFixture();
    await leaveInitialExam(ctx);
    expect(events).toEqual(['letter accepted', 'question open', 'close', 'question closed']);
});

test('a rejected exam dismissal cannot start the student errands', async () => {
    const { ctx, state } = examinerFixture(false);
    await expect(leaveInitialExam(ctx)).rejects.toThrow('Close rejected');
    expect(state.dialog.isOpen).toBe(true);
});

test('an exam that is already dismissed does not trigger another close', async () => {
    const { ctx, events, state } = examinerFixture();
    state.dialog.isOpen = false;
    await leaveInitialExam(ctx);
    expect(events).toEqual(['letter accepted', 'question closed']);
});

test.each([false,true])('workman restock waits for safe banking, changed life %s', async changed => {
    const player = {lifeId:7,isDead:false,combat:{inCombat:true}};
    const ctx = {sdk:{
        getState: () => ({player}),
        waitForCondition: async (ready: (s:{player:typeof player})=>boolean) => {
            expect(ready({player})).toBe(false);
            const next = {...player,lifeId:changed ? 8 : 7,combat:{inCombat:false}};
            expect(ready({player:next})).toBe(true);
            return {player:next};
        },
    }} as unknown as QuestContext;
    if (changed) await expect(waitForWorkmanSafety(ctx)).rejects.toThrow('Player changed');
    else await expect(waitForWorkmanSafety(ctx)).resolves.toBeUndefined();
});
