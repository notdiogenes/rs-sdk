import { expect, test } from 'bun:test';
import { BotSDK } from '../../../sdk/index';
import type { BotWorldState } from '../../../sdk/types';
import { talkToSurfaceEdmond } from './plague-city';
import type { QuestContext } from './shared';

for (const inside of [false, true]) {
    test(`Plague City reaches Edmond ${inside ? 'through the house door from the recorded failure tile' : 'in the garden'}`, async () => {
        const sdk = new BotSDK({ botUsername: 'EdmondTest' });
        const state = { player: { worldX: 2572, worldZ: 3336, level: 0 } } as BotWorldState;
        const npc = { id: 714, index: 6064, name: 'Edmond', x: inside ? 2571 : 2565, z: inside ? 3334 : 3330 };
        const success = { success: true, message: 'Observed.' };
        const routes: number[][] = [];
        const talks: number[][] = [];
        const choice = "What's happened to her?";
        let open = false;
        let picked = false;
        Object.assign(sdk, {
            getState: () => state,
            findNearbyNpc(pattern: RegExp) {
                expect(pattern.test(npc.name)).toBe(true);
                return { ...npc, reachable: !inside || state.player!.worldX === 2571 };
            },
            getDialog: () => ({ isOpen: open, options: open ? [{ text: choice }] : [] }),
            async waitForTicks() {},
            async clickDialogByText(pattern: RegExp) {
                expect(pattern.test(choice)).toBe(true);
                open = false;
                picked = true;
                return success;
            },
        });
        const bot = {
            async travelTo({ x, z, level }: { x: number; z: number; level: number }, { tolerance }: { tolerance: number }) {
                expect([level, tolerance]).toEqual([0, 0]);
                const route = await sdk.sendFindPath(x, z);
                expect(route.reachedDestination).toBe(true);
                if (x === 2571) expect(route.doors).toContainEqual(expect.objectContaining({ x: 2570, z: 3333 }));
                routes.push([x, z]);
                Object.assign(state.player!, { worldX: x, worldZ: z });
                return success;
            },
            async talkTo(target: typeof npc & { reachable: boolean }) {
                expect(target).toMatchObject({ ...npc, reachable: true });
                talks.push([state.player!.worldX, state.player!.worldZ]);
                open = true;
                return success;
            },
        };

        await talkToSurfaceEdmond({ bot, sdk } as unknown as QuestContext, [/what.s happened to her/i]);
        expect(routes).toEqual(inside ? [[2568, 3334], [2571, 3333]] : [[2568, 3334]]);
        expect(talks).toEqual([inside ? [2571, 3333] : [2568, 3334]]);
        expect(picked).toBe(true);
    }, 20_000);
}
