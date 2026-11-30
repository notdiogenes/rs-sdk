import { expect, test } from 'bun:test';
import { enterGnomeStronghold } from '../gnome-stronghold';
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

test('travel to Gnome Stronghold uses the shared route planner before the exact gate approach', async () => {
    const player = { worldX: 3200, worldZ: 3200, level: 0 };
    const calls: unknown[] = [];
    const success = { success: true, message: 'Observed.' };
    const ctx = {
        bot: {
            async travelTo(tile: { x: number; z: number; level: number }, options: { tolerance: number }) {
                calls.push(['travel', tile, options]);
                Object.assign(player, { worldX: tile.x, worldZ: tile.z - 2, level: tile.level });
                return success;
            },
            async walkTo(x: number, z: number, tolerance: number) {
                calls.push(['walk', x, z, tolerance]);
                Object.assign(player, { worldX: x, worldZ: z });
                return success;
            },
        },
        sdk: {
            getState: () => ({ player }),
            getDialog: () => undefined,
            scanNearbyLocs: async () => [{ id: 190, x: 2459, z: 3383, level: 0 }],
            async sendInteractLoc(x: number, z: number, id: number, option: number) {
                calls.push(['gate', x, z, id, option]);
                player.worldZ = 3385;
                return success;
            },
            async waitForCondition(done: () => boolean) {
                expect(done()).toBe(true);
                return { player };
            },
        },
    } as unknown as QuestContext;

    await enterGnomeStronghold(ctx);
    expect(calls).toEqual([
        ['travel', { x: 2461, z: 3382, level: 0 }, { tolerance: 4 }],
        ['walk', 2461, 3382, 0],
        ['gate', 2459, 3383, 190, 1],
    ]);
});
