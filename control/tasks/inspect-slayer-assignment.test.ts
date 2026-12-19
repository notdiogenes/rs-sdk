import { expect, test } from 'bun:test';
import { inspectSlayerAssignment, parseSlayerAssignment } from './inspect-slayer-assignment';

test('parses both an assignment and a completed task', () => {
    expect(parseSlayerAssignment("You're currently assigned to kill cave crawlers; only 42 more to go."))
        .toEqual({ target: 'cave crawlers', remaining: 42 });
    expect(parseSlayerAssignment('You need something new to hunt. Come and see me.'))
        .toEqual({ target: null, remaining: 0 });
    expect(parseSlayerAssignment('How am I doing so far?')).toBeUndefined();
});

test('asks for progress and returns only the observed assignment', async () => {
    let page = 0;
    const actions: string[] = [];
    const sdk = {
        waitForReady: async () => {}, getStateAge: () => 0,
        getState: () => ({ inGame: true, tick: 10, player: { combat: { inCombat: false } }, recentDialogs: [] }),
        findInventoryItem: () => ({ slot: 0 }),
        sendUseItem: async () => { actions.push('use gem'); return { success: true }; },
        waitForTicks: async () => {},
        getDialog: () => page === 0
            ? { isOpen: true, isWaiting: false, options: [{ text: 'Click here to continue' }] }
            : page === 1 ? { isOpen: true, isWaiting: false, options: [{ text: 'How am I doing so far?' }] }
            : page === 2 ? { isOpen: true, isWaiting: false, options: [{ text: 'Click here to continue' }], text: "You're currently assigned to kill bears; only 7 more to go." }
            : page === 3 ? { isOpen: true, isWaiting: false, options: [{ text: "That's all thanks." }] }
            : { isOpen: false, isWaiting: false, options: [] },
        clickDialogByText: async () => { actions.push(['continue', 'ask', 'continue', 'finish'][page] ?? 'unexpected'); page++; return { success: true }; },
        sendClickDialog: async () => { throw new Error('unexpected click'); },
    };
    const bot = { closeInterface: async () => { actions.push('close'); } };
    expect(await inspectSlayerAssignment({ sdk, bot } as never)).toEqual({ target: 'bears', remaining: 7 });
    expect(actions).toEqual(['close', 'use gem', 'continue', 'ask', 'continue', 'finish']);
});

test('refuses to use the gem during combat', async () => {
    const sdk = { waitForReady: async () => {}, getStateAge: () => 0,
        getState: () => ({ inGame: true, tick: 10, player: { combat: { inCombat: true } } }) };
    await expect(inspectSlayerAssignment({ sdk, bot: {} } as never)).rejects.toThrow('during combat');
});
