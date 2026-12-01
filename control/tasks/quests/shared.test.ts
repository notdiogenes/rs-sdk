import { expect, test } from 'bun:test';
import { BotActions } from '../../../sdk/actions';
import { BotSDK } from '../../../sdk/index';
import type { BotWorldState } from '../../../sdk/types';
import { returnFromCrandor } from './dragon-slayer-return';
import { collectSnapeGrass, crossBravekDoor, crossElenaCell, leaveRehnisonUpperFloor } from './plague-city';
import { collectSedridorPackage, visitDuke } from './rune-mysteries';
import { enterGnomeStronghold, leaveGnomeStronghold } from '../gnome-stronghold';
import { continueDialog, talkAt, type QuestContext } from './shared';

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
const staleDialog = { success: false, reason: 'stale_dialog', message: 'Dialogue changed before the click; read fresh state and choose again' };

function snapeGrassFixture(magic = 1) {
    const state = { inGame: true, tick: 0, player: { isDead: false, lifeId: 1, worldX: 2656, worldZ: 3283, level: 0 } };
    const inventory: { id: number; count: number }[] = magic >= 33 ? [{ id: 556, count: 1 }, { id: 563, count: 1 }] : [];
    const destinations: number[][] = [];
    const success = { success: true, message: 'Observed.' };
    const ctx = {
        bot: {
            async travelTo({ x, z, level }: { x: number; z: number; level: number }, { tolerance }: { tolerance: number }) {
                destinations.push([x, z, level, tolerance]);
                Object.assign(state.player, { worldX: x, worldZ: z, level });
                return success;
            },
        },
        sdk: {
            getState: () => state,
            getSkill: () => ({ level: magic }),
            getInventory: () => inventory,
            async waitForTicks(ticks: number) {
                expect(ticks).toBeLessThanOrEqual(2);
                state.tick += ticks;
                return state;
            },
        },
    } as unknown as QuestContext;
    return { ctx, inventory, state, destinations, success };
}

test('Plague City keeps searching past 12,000 ticks and retries after a contested pickup', async () => {
    const { ctx, inventory, state, destinations, success } = snapeGrassFixture();
    const pickups: number[][] = [];
    Object.assign(ctx.sdk, {
        async scanGroundItems(radius: number) {
            expect(radius).toBe(4);
            if (state.tick === 12_000) return [{ id: 231, x: 2907, z: 3295, distance: 0 }];
            if (state.tick === 12_030) return [{ id: 231, x: 2906, z: 3297, distance: 2 }];
            if (state.tick > 12_030) throw new Error('The quest missed the test respawn');
            return [];
        },
    });
    Object.assign(ctx.bot, {
        async pickupItem(item: { x: number; z: number }) {
            pickups.push([item.x, item.z]);
            if (pickups.length === 1) {
                return { success: false, reason: 'taken_by_other', message: 'Snape grass was taken by someone else' };
            }
            inventory.push({ id: 231, count: 1 });
            return success;
        },
    });

    await collectSnapeGrass(ctx);
    expect(destinations).toEqual([[2907, 3295, 0, 0]]);
    expect(pickups).toEqual([[2907, 3295], [2906, 3297]]);
    expect(state.tick).toBe(12_030);
});

test('Plague City can telegrab snape grass from the southern spawn after the northern search', async () => {
    const { ctx, inventory, state, destinations, success } = snapeGrassFixture(33);
    const casts: number[][] = [];
    Object.assign(ctx.sdk, {
        async scanGroundItems() {
            return state.player.worldX === 2916 ? [{ id: 231, x: 2917, z: 3274, distance: 1 }] : [];
        },
        async sendSpellOnGroundItem(...args: number[]) {
            casts.push(args);
            return success;
        },
        async waitForCondition(check: () => boolean) {
            inventory.push({ id: 231, count: 1 });
            expect(check()).toBe(true);
            return state;
        },
    });

    await collectSnapeGrass(ctx);
    expect(state.tick).toBe(300);
    expect(destinations).toEqual([[2907, 3295, 0, 0], [2916, 3274, 0, 0]]);
    expect(casts).toEqual([[2917, 3274, 231, 1168]]);
});

test('Plague City returns north when the southern spawn stays empty', async () => {
    const { ctx, inventory, state, destinations, success } = snapeGrassFixture(33);
    Object.assign(ctx.sdk, {
        async scanGroundItems() {
            if (state.tick > 450) throw new Error('The quest missed the northern test respawn');
            return state.tick === 450 && state.player.worldX === 2907
                ? [{ id: 231, x: 2907, z: 3295, distance: 0 }] : [];
        },
    });
    Object.assign(ctx.bot, {
        async pickupItem() {
            inventory.push({ id: 231, count: 1 });
            return success;
        },
    });

    await collectSnapeGrass(ctx);
    expect(destinations).toEqual([[2907, 3295, 0, 0], [2916, 3274, 0, 0], [2907, 3295, 0, 0]]);
    expect(state.tick).toBe(450);
});

test('Plague City stops the snape grass search when the player dies', async () => {
    const { ctx, state } = snapeGrassFixture();
    Object.assign(ctx.sdk, {
        scanGroundItems: async () => [],
        async waitForTicks() {
            state.player.isDead = true;
            return state;
        },
    });

    await expect(collectSnapeGrass(ctx)).rejects.toThrow('Lost the active player while gathering snape grass.');
});

test('Plague City descends the Rehnison stairs from A Nomad’s stuck tile', async () => {
    const sdk = new BotSDK({ botUsername: 'plague-city-stair-test' });
    const bot = new BotActions(sdk);
    const player = { worldX: 2530, worldZ: 3332, level: 1, lifeId: 1, isDead: false };
    const state = { inGame: true, tick: 1, player } as BotWorldState;
    const success = { success: true, message: 'Observed.' };
    Object.assign(sdk, {
        getState: () => state,
        scanNearbyLocs: async () => [{ id: 2540, x: 2527, z: 3332, level: 1, reachable: true,
            optionsWithIndex: [{ text: 'Climb-down', opIndex: 1 }] }],
        async sendInteractLoc(x: number, z: number, id: number, op: number) {
            expect([x, z, id, op]).toEqual([2527, 3332, 2540, 1]);
            expect(player).toMatchObject({ worldX: 2527, worldZ: 3331, level: 1 });
            Object.assign(player, { worldX: 2527, worldZ: 3331, level: 0 });
            return success;
        },
        async waitForCondition(check: (value: BotWorldState) => boolean) {
            expect(check(state)).toBe(true);
            return state;
        },
    });
    Object.assign(bot, {
        async _walkToRoute(worldX: number, worldZ: number, tolerance: number, level: number) {
            expect([worldX, worldZ, tolerance, level]).toEqual([2527, 3331, 0, player.level]);
            Object.assign(player, { worldX, worldZ });
            return success;
        },
    });

    await leaveRehnisonUpperFloor({ bot, sdk });
    expect(player).toMatchObject({ worldX: 2527, worldZ: 3331, level: 0 });
}, 20_000);

test.each([true, false])('Bravek’s door crosses a temporary opening (entering: %s)', async entering => {
    const startX = entering ? 2529 : 2530;
    const endX = entering ? 2530 : 2529;
    const player = { worldX: startX, worldZ: 3314, level: 0, isDead: false };
    const success = { success: true, message: 'Observed.' };
    let scans = 0;
    const walks: number[] = [];
    const ctx = {
        bot: {
            async walkTo(x: number, z: number, tolerance: number) {
                expect([z, tolerance]).toEqual([3314, 0]);
                walks.push(x);
                player.worldX = x;
                return success;
            },
            async interactLoc() {
                throw new Error('The open door has no interaction option');
            },
        },
        sdk: {
            getState: () => ({ player }),
            scanNearbyLocs: async () => ++scans === 1 ? [] : [{ id: 2529, x: 2529, z: 3314, level: 0 }],
            waitForTicks: async () => {},
        },
    } as unknown as QuestContext;

    expect(await crossBravekDoor(ctx, entering)).toBe(true);
    expect(walks).toEqual([startX, endX]);
    expect(scans).toBe(2);
});

test('Bravek’s closed door waits for the server’s crossing before returning', async () => {
    const player = { worldX: 2529, worldZ: 3314, level: 0, isDead: false };
    const door = { id: 2528, x: 2530, z: 3314, level: 0 };
    const success = { success: true, message: 'Observed.' };
    const ctx = {
        bot: {
            walkTo: async () => success,
            async interactLoc(target: typeof door, option: RegExp) {
                expect(target).toBe(door);
                expect(option.test('Open')).toBe(true);
                expect(player.worldX).toBe(2529);
                return success;
            },
        },
        sdk: {
            getState: () => ({ player }),
            getDialog: () => undefined,
            scanNearbyLocs: async () => [door],
            async waitForCondition(check: () => boolean) {
                expect(check()).toBe(false);
                player.worldX = 2530;
                expect(check()).toBe(true);
                return { player };
            },
        },
    } as unknown as QuestContext;

    expect(await crossBravekDoor(ctx, true)).toBe(true);
});

test.each([
    { entering: true, open: false, from: 2539, stand: 2539, to: 2540, crossing: ['key', 7, 2539, 9672, 2526] },
    { entering: false, open: false, from: 2541, stand: 2540, to: 2539, crossing: ['open', 2539, 9672, 2526, 1] },
    { entering: true, open: true, from: 2539, stand: 2539, to: 2540, crossing: ['walk', 2540, 9672, false] },
])('Elena’s gate crosses from the local stand (entering: $entering, open: $open)', async ({ entering, open, from, stand, to, crossing }) => {
    const player = { worldX: from, worldZ: 9671, level: 0, isDead: false };
    const success = { success: true, message: 'Observed.' };
    const actions: unknown[][] = [];
    let scans = 0;
    const ctx = {
        bot: {
            async walkTo() { throw new Error('Generic walking can try to open the gate while approaching it'); },
        },
        sdk: {
            getState: () => ({ player }),
            findInventoryItem: () => ({ slot: 7 }),
            async scanNearbyLocs() {
                if (++scans === 1) return [];
                return [{ id: open ? 2527 : 2526, x: open ? 2540 : 2539, z: 9672, level: 0 }];
            },
            async sendWalk(x: number, z: number, running: boolean) {
                actions.push(['walk', x, z, running]);
                Object.assign(player, { worldX: x, worldZ: z });
                return success;
            },
            async sendUseItemOnLoc(slot: number, x: number, z: number, id: number) {
                expect([player.worldX, player.worldZ]).toEqual([stand, z]);
                actions.push(['key', slot, x, z, id]);
                player.worldX = to;
                return success;
            },
            async sendInteractLoc(x: number, z: number, id: number, op: number) {
                expect([player.worldX, player.worldZ]).toEqual([stand, z]);
                actions.push(['open', x, z, id, op]);
                player.worldX = to;
                return success;
            },
            async waitForCondition(check: () => boolean) {
                expect(check()).toBe(true);
                return { player };
            },
            waitForTicks: async () => {},
        },
    } as unknown as QuestContext;

    await crossElenaCell(ctx, entering);
    expect(actions).toEqual([['walk', stand, 9672, false], crossing]);
    expect(player).toMatchObject({ worldX: to, worldZ: 9672, level: 0 });
});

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

test('reselects the fresh dialogue option after a stale click without using up a page', async () => {
    const pages = [[continuePage], [], ["No, I'm busy.", 'Yes, certainly.'], null];
    let page = 0;
    const clicks: string[] = [];
    const waits: number[] = [];
    const ctx = { sdk: {
        getDialog: () => ({ isOpen: pages[page] !== null, pageId: String(page),
            isWaiting: page === 1, options: (pages[page] ?? []).map(text => ({ text })) }),
        async clickDialogByText(pattern: RegExp) {
            const option = pages[page]?.find(text => pattern.test(text));
            expect(option).toBeDefined();
            clicks.push(option!);
            return page === 0 ? staleDialog : { success: true };
        },
        async sendClickDialog() { throw new Error('Stale recovery sent an unguarded click'); },
        async waitForTicks(ticks: number) { waits.push(ticks); page = Math.min(page + 1, pages.length - 1); },
    } } as unknown as QuestContext;

    await continueDialog(ctx, [/^yes, certainly\.$/i], 1);
    expect(clicks).toEqual([continuePage, 'Yes, certainly.']);
    expect(waits).toEqual([1, 1, 2, 2]);
});

test('reports a dialogue that still rejects clicks after the stale retry budget', async () => {
    const { ctx } = dialogue([continuePage]);
    let attempts = 0;
    Object.assign(ctx.sdk, { async clickDialogByText() { attempts++; return staleDialog; } });

    await expect(continueDialog(ctx, [], 1)).rejects.toThrow(staleDialog.message);
    expect(attempts).toBe(4);
});

for (const deliversPackage of [true, false]) {
    test(`Rune Mysteries ${deliversPackage ? 'resumes the talisman handoff' : 'reports the missing package'} after Sedridor’s dialogue closes`, async () => {
        const npc = { name: 'Sedridor' };
        const inventory = [{ id: 1438 }];
        let conversations = 0;
        let option: string | undefined;
        const clicks: string[] = [];
        const ctx = {
            bot: {
                async talkTo(target: typeof npc) {
                    expect(target).toBe(npc);
                    if (++conversations === 1) option = 'Ok, here you are.';
                    else {
                        expect(inventory).toEqual([]);
                        option = 'Yes, certainly.';
                    }
                    return { success: true };
                },
            },
            sdk: {
                getInventory: () => inventory,
                getState: () => null,
                findNearbyNpc: (pattern: RegExp) => pattern.test(npc.name) ? npc : null,
                getDialog: () => ({ isOpen: !!option, options: option ? [{ text: option }] : [] }),
                async clickDialogByText(pattern: RegExp) {
                    expect(option).toMatch(pattern);
                    clicks.push(option!);
                    if (option === 'Ok, here you are.') {
                        inventory.pop();
                        option = continuePage;
                        return { success: true };
                    }
                    const interrupted = option === continuePage;
                    option = undefined;
                    if (interrupted) return staleDialog;
                    if (deliversPackage) inventory.push({ id: 290 });
                    return { success: true };
                },
                async waitForTicks() {},
            },
        } as unknown as QuestContext;

        const collect = collectSedridorPackage(ctx);
        if (deliversPackage) await collect;
        else await expect(collect).rejects.toThrow('Sedridor did not give a research package after reopening the dialogue.');
        expect(inventory).toEqual(deliversPackage ? [{ id: 290 }] : []);
        expect(clicks).toEqual(['Ok, here you are.', continuePage, 'Yes, certainly.']);
        expect(conversations).toBe(2);
    });
}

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

test.each([
    { x: 3109, z: 9827, exits: [1755, 1738] },
    { x: 3204, z: 3205, exits: [1738] },
])('Rune Mysteries routes from the reported start to Duke Horacio at $x,$z', async ({ x, z, exits }) => {
    const sdk = new BotSDK({ botUsername: 'rune-mysteries-route-test' });
    const bot = new BotActions(sdk);
    const player = { worldX: x, worldZ: z, level: 0, lifeId: 1, isDead: false };
    const state = { inGame: true, player, tick: 1, inventory: [], equipment: [], skills: [], gameMessages: [],
        dialog: { isOpen: false }, nearbyLocs: [] } as unknown as BotWorldState;
    const actions: number[] = [];
    const success = { success: true, message: 'Observed.' };
    const duke = { name: 'Duke Horacio' };
    const move = (worldX: number, worldZ: number, level: number) => {
        Object.assign(player, { worldX, worldZ, level });
        return success;
    };
    Object.assign(sdk, {
        getState: () => state,
        getDialog: () => undefined,
        findNearbyNpc: () => duke,
        waitForTicks: async () => state,
        async scanNearbyLocs() {
            return [
                { id: 1755, x: 3096, z: 9867, level: 0, reachable: true, optionsWithIndex: [{ text: 'Climb-up', opIndex: 1 }] },
                { id: 1738, x: 3204, z: 3207, level: 0, reachable: true, optionsWithIndex: [{ text: 'Climb-up', opIndex: 1 }] },
            ];
        },
        async sendInteractLoc(_x: number, _z: number, id: number) {
            actions.push(id);
            if (id === 1755) {
                expect(player).toMatchObject({ worldX: 3096, worldZ: 9868, level: 0 });
                return move(3096, 3468, 0);
            }
            expect(id).toBe(1738);
            expect(player.level).toBe(0);
            expect([[3205, 3209], [3206, 3208]]).toContainEqual([player.worldX, player.worldZ]);
            return move(3205, 3209, 1);
        },
        async waitForCondition(check: (value: BotWorldState) => boolean) {
            expect(check(state)).toBe(true);
            return state;
        },
    });
    Object.assign(bot, {
        async _walkToRoute(targetX: number, targetZ: number, _tolerance: number, level: number) {
            expect(level).toBe(player.level);
            return move(targetX, targetZ, level);
        },
        async walkTo(targetX: number, targetZ: number) {
            expect(player.level).toBe(1);
            return move(targetX, targetZ, 1);
        },
        async talkTo(target: typeof duke) {
            expect(target).toBe(duke);
            expect(player).toMatchObject({ worldX: 3210, worldZ: 3220, level: 1 });
            actions.push(1);
            return success;
        },
    });

    await visitDuke({ bot, sdk });
    expect(actions).toEqual([...exits, 1]);
}, 20_000);

test('a quest NPC approach from a different map region uses destination travel', async () => {
    const player = { worldX: 2846, worldZ: 9636, level: 0 };
    const steps: string[] = [];
    const success = { success: true, message: 'Observed.' };
    const npc = { name: 'Fred the Farmer' };
    const ctx = {
        bot: {
            async travelTo(tile: { x: number; z: number; level: number }, options: { tolerance: number }) {
                expect(tile).toEqual({ x: 3189, z: 3273, level: 0 });
                expect(options).toEqual({ tolerance: 4 });
                Object.assign(player, { worldX: tile.x, worldZ: tile.z });
                steps.push('travel');
                return success;
            },
            async talkTo(target: typeof npc) {
                expect(target).toBe(npc);
                steps.push('talk');
                return success;
            },
        },
        sdk: { getState: () => ({ player }), getDialog: () => undefined,
            findNearbyNpc: () => npc, waitForTicks: async () => {} },
    } as unknown as QuestContext;
    await talkAt(ctx, 3189, 3273, /Fred/);
    expect(steps).toEqual(['travel', 'talk']);
});

test('Stronghold exit rescans after one missing gate frame', async () => {
    const player = { worldX: 2461, worldZ: 3385, level: 0 };
    let scans = 0;
    const success = { success: true, message: 'Observed.' };
    const ctx = {
        bot: { walkTo: async () => success },
        sdk: {
            getState: () => ({ player }),
            getDialog: () => undefined,
            scanNearbyLocs: async () => ++scans === 1 ? [] : [{ id: 191, x: 2459, z: 3383, level: 0 }],
            async sendInteractLoc(_x: number, _z: number, id: number) {
                expect(id).toBe(191);
                player.worldZ = 3382;
                return success;
            },
            waitForTicks: async () => {},
            waitForCondition: async (check: () => boolean) => { expect(check()).toBe(true); return { player }; },
        },
    } as unknown as QuestContext;
    await leaveGnomeStronghold(ctx);
    expect(scans).toBe(2);
});

test('a bot abandoned in the Crandor passage takes the secret door, rope, ferry, and gangplank', async () => {
    const player = { worldX: 2846, worldZ: 9636, level: 0 };
    const state = { player, nearbyNpcs: [{ name: 'Customs officer' }] };
    const transitions: number[] = [];
    const success = { success: true, message: 'Observed.' };
    let ferryDialog = false;
    const move = (worldX: number, worldZ: number, level = 0) => Object.assign(player, { worldX, worldZ, level });
    const ctx = {
        bot: {
            closeInterface: async () => success,
            walkTo: async (x: number, z: number) => { move(x, z, player.level); return success; },
            talkTo: async () => { ferryDialog = true; return success; },
        },
        sdk: {
            getState: () => state,
            getDialog: () => ferryDialog ? { isOpen: true, options: [{ text: 'Can I journey on this ship?' }] } : null,
            findNearbyNpc: () => state.nearbyNpcs[0],
            countInventoryItems: () => 30,
            waitForTicks: async () => state,
            clickDialogByText: async (choice: RegExp) => {
                expect(choice.test('Can I journey on this ship?')).toBe(true);
                ferryDialog = false;
                move(3032, 3217, 1);
                return success;
            },
            async sendInteractLoc(_x: number, _z: number, id: number) {
                transitions.push(id);
                if (id === 2606) move(2836, 9599);
                if (id === 1764) move(2855, 3169);
                if (id === 2084) move(3029, 3217);
                return success;
            },
            async waitForCondition(check: (value: typeof state) => boolean) {
                expect(check(state)).toBe(true);
                return state;
            },
        },
    } as unknown as QuestContext;
    await returnFromCrandor(ctx);
    expect(transitions).toEqual([2606, 1764, 2084]);
    expect(player).toEqual({ worldX: 3029, worldZ: 3217, level: 0 });
});
