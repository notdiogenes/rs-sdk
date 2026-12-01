import { expect, test } from 'bun:test';
import { BotSDK } from '../../../sdk/index';
import type { BotWorldState } from '../../../sdk/types';
import { collectAlrenaGasMask, talkToSurfaceEdmond } from './plague-city';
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

for (const east of [false, true]) {
    test(`Plague City gets the mask from Alrena ${east ? 'across the mapped door from the failure tile' : 'on the first approach'}`, async () => {
        const sdk = new BotSDK({ botUsername: 'AlrenaTest' });
        const state = { player: { worldX: 2572, worldZ: 3332, level: 0 }, inventory: [{ id: 2126 }] } as BotWorldState;
        const npc = { id: 710, index: 6068, name: 'Alrena', x: east ? 2574 : 2573, z: east ? 3332 : 3333 };
        const success = { success: true, message: 'Observed.' };
        const routes: number[][] = [];
        let dialogueOpen = false;
        let rewardTicks = 0;
        let conversations = 0;
        Object.assign(sdk, {
            getState: () => state,
            findNearbyNpc(pattern: RegExp) {
                expect(pattern.test(npc.name)).toBe(true);
                return { ...npc, reachable: state.player!.worldX === (east ? 2575 : 2573) };
            },
            getDialog: () => ({ isOpen: dialogueOpen, options: dialogueOpen ? [{ text: 'Click here to continue' }] : [] }),
            async clickDialogByText(pattern: RegExp) {
                expect(pattern.test('Click here to continue')).toBe(true);
                expect(state.inventory.map(item => item.id)).toEqual([2126]);
                dialogueOpen = false;
                rewardTicks = 4;
                return success;
            },
            async waitForTicks(ticks: number) {
                if (rewardTicks > 0 && (rewardTicks -= ticks) <= 0) state.inventory[0]!.id = 1506;
                return state;
            },
            async waitForCondition(predicate: (next: BotWorldState) => boolean) {
                expect(predicate(state)).toBe(true);
                return state;
            },
        });
        const bot = {
            async travelTo({ x, z, level }: { x: number; z: number; level: number }, { tolerance }: { tolerance: number }) {
                expect([level, tolerance]).toEqual([0, 0]);
                const route = await sdk.sendFindPath(x, z);
                expect(route.reachedDestination).toBe(true);
                if (x === 2575) expect(route.doors).toContainEqual(expect.objectContaining({ x: 2574, z: 3333 }));
                routes.push([x, z]);
                Object.assign(state.player!, { worldX: x, worldZ: z });
                return success;
            },
            async talkTo(target: typeof npc & { reachable: boolean }) {
                expect(target).toMatchObject({ ...npc, reachable: true });
                expect(state.player!.worldX).toBe(east ? 2575 : 2573);
                conversations++;
                dialogueOpen = true;
                return success;
            },
        };

        await collectAlrenaGasMask({ bot, sdk } as unknown as QuestContext);
        expect(routes).toEqual(east ? [[2573, 3333], [2575, 3333]] : [[2573, 3333]]);
        expect(conversations).toBe(1);
        expect(state.inventory.map(item => item.id)).toEqual([1506]);
    }, 20_000);
}
