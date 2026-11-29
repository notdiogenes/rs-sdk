import { expect, test } from 'bun:test';
import { continueDialog, type QuestContext } from './shared';

function dialogue(pages: string[]) {
    let clicks = 0;
    const ctx = {
        sdk: {
            getDialog: () => ({ isOpen: clicks < pages.length, options: [{ text: pages[clicks] }] }),
            clickDialogByText: async () => { clicks++; return { success: true }; },
            waitForTicks: async () => {},
        },
    } as unknown as QuestContext;
    return { ctx, clicked: () => clicks };
}

const continuePage = 'Click here to continue';

test('accepts a dialogue that closes after exactly 24 clicks', async () => {
    const { ctx, clicked } = dialogue(Array(24).fill(continuePage));
    await continueDialog(ctx);
    expect(clicked()).toBe(24);
});

test('honors a stop choice revealed by the last allowed click', async () => {
    const { ctx, clicked } = dialogue([continuePage, 'Open the shop']);
    await continueDialog(ctx, [], 1, /^open the shop$/i);
    expect(clicked()).toBe(1);
});

test('still fails an open dialogue at the limit without another click', async () => {
    const { ctx, clicked } = dialogue([continuePage, continuePage]);
    await expect(continueDialog(ctx, [], 1)).rejects.toThrow('Quest dialogue did not finish');
    expect(clicked()).toBe(1);
});
