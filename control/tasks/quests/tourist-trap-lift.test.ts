import { expect, test } from 'bun:test';
import type { QuestContext } from './shared';
import { deliverTouristTrapBarrel } from './tourist-trap';

function liftFixture(handedOver = true) {
    const player = { worldX: 3292, worldZ: 9420, level: 0, lifeId: 1, isDead: false };
    const guards = [{ id: 829, index: 11, x: 3279, z: 9415 }, { id: 829, index: 22, x: 3291, z: 9423 }];
    const calls: number[][] = [];
    const pages = ['Yes please.', 'I said you were very gregarious!'];
    const ctx = {
        bot: { talkTo: async ({index}: {index: number}) => { calls.push([index]); return { success: true }; } },
        sdk: {
            getState: () => ({ player }),
            getInventory: () => pages.length || !handedOver ? [{id: 1842}] : [],
            getNearbyNpcs: () => guards,
            sendWalk: async (x: number, z: number) => {
                calls.push([x, z]);
                Object.assign(player, {worldX: x, worldZ: z});
                return {success: true};
            },
            getDialog: () => ({ isOpen: !!pages.length, options: [{text: pages[0]}] }),
            clickDialogByText: async (choice: RegExp) => {
                expect(pages.shift()).toMatch(choice);
                return {success: true};
            },
            waitForTicks: async () => {},
            waitForCondition: async (done: () => boolean) => {
                if (!done()) throw new Error('Missing effect');
            },
        },
    } as unknown as QuestContext;
    return {ctx, guards, calls};
}

test('the lift guard accepts Ana from the platform, ignoring the cave mercenary', async () => {
    const {ctx, calls} = liftFixture();
    await deliverTouristTrapBarrel(ctx);
    expect(calls).toEqual([[3291, 9424], [22]]);
});

test('refuses to talk to a distant cave mercenary if the platform guard is missing', async () => {
    const {ctx, guards, calls} = liftFixture();
    guards.pop();
    await expect(deliverTouristTrapBarrel(ctx)).rejects.toThrow('guard on the lift platform');
    expect(calls).toEqual([[3291, 9424]]);
});

test('the lift requires Ana to leave the inventory after the conversation', async () => {
    const {ctx} = liftFixture(false);
    await expect(deliverTouristTrapBarrel(ctx)).rejects.toThrow('Missing effect');
});
