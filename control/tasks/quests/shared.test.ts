import { expect, test } from 'bun:test';
import { BotActions } from '../../../sdk/actions';
import { BotSDK } from '../../../sdk/index';
import type { BotWorldState, InventoryItem } from '../../../sdk/types';
import { bankLocations } from '../../bank-locations';
import { returnFromCrandor } from './dragon-slayer-return';
import { collectSnapeGrass, crossBravekDoor, crossElenaCell, leaveRehnisonUpperFloor } from './plague-city';
import { visitDuke } from './rune-mysteries';
import { enterGnomeStronghold, leaveGnomeStronghold } from '../gnome-stronghold';
import { continueDialog, groundItem, lootFromNpc, makeQuestBankSpace, openNearestQuestBank, talk, talkAt, type QuestContext } from './shared';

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

test('quest banking clears unprotected items before releasing spare food for a crafting batch', async () => {
    const inventory: InventoryItem[] = [
        ...Array.from({ length: 4 }, () => ({ id: 225, name: 'Limpwurt root' })),
        { id: 2347, name: 'Hammer' },
        { id: 1265, name: 'Bronze pickaxe' },
        ...Array.from({ length: 20 }, () => ({ id: 385, name: 'Shark' })),
    ].map((item, slot) => ({ ...item, slot, count: 1, optionsWithIndex: [] }));
    const banked: number[] = [];
    const ctx = {
        sdk: { getInventory: () => inventory },
        bot: { depositItem: async (item: InventoryItem) => {
            inventory.splice(inventory.indexOf(item), 1);
            banked.push(item.id);
            return { success: true };
        } },
    } as unknown as QuestContext;
    const keep = /^(?:Hammer|Bronze pickaxe|Shark)$/;
    await expect(makeQuestBankSpace(ctx, 8, keep)).rejects.toThrow('Need 8 free inventory slots');
    expect(banked).toEqual([225, 225, 225, 225]);
    await makeQuestBankSpace(ctx, 8, keep, undefined, item => item.id === 385);
    expect(banked).toEqual([225, 225, 225, 225, 385, 385]);
    expect(inventory.filter(item => item.id === 385)).toHaveLength(18);
    expect(inventory).toHaveLength(20);
});

test('quest banking tries the local Varrock bank and falls back after an exhausted route search', async () => {
    const west = bankLocations.west;
    const east = bankLocations.east;
    let player = { worldX: 3188, worldZ: 3423, level: 0, lifeId: 1, isDead: false };
    let isOpen = false;
    const routes: [number, number][] = [];
    const ctx = {
        sdk: { getState: () => ({ player }), isBankOpen: () => isOpen },
        bot: {
            openBank: async () => {
                isOpen = player.worldX === east.x && player.worldZ === east.z;
                return { success: isOpen, message: isOpen ? 'Bank opened' : 'No bank nearby' };
            },
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                routes.push([x, z]);
                if (x === west.x && z === west.z) {
                    return { success: false, reason: 'search_budget_exhausted', message: 'Route search reached its budget.' };
                }
                player = { ...player, worldX: x, worldZ: z };
                return { success: true, message: 'Arrived' };
            },
        },
    } as unknown as QuestContext;

    await openNearestQuestBank(ctx);
    expect(isOpen).toBe(true);
    expect(routes).toEqual([[west.x, west.z], [east.x, east.z]]);
});

test('quest dialogue reacquires the NPC after an interaction fails to open', async () => {
    let lookups = 0;
    let opened = false;
    const dispatched: number[] = [];
    const ctx = {
        sdk: {
            findNearbyNpc: () => ({ index: ++lookups }),
            getState: () => null,
            getDialog: () => ({ isOpen: opened, options: [{ text: continuePage }] }),
            clickDialogByText: async () => { opened = false; return { success: true }; },
            waitForTicks: async () => {},
        },
        bot: {
            talkTo: async ({ index }: { index: number }) => {
                dispatched.push(index);
                opened = index === 2;
                return { success: opened, message: opened ? 'Talking to the NPC' : 'Dialog did not open' };
            },
        },
    } as unknown as QuestContext;
    await talk(ctx, /^father aereck$/i, []);
    expect(dispatched).toEqual([1, 2]);
});

test('quest dialogue rereads a stale page without spending a click', async () => {
    let page = 0;
    const responses = [
        { success: false, reason: 'stale_dialog', message: 'Dialogue changed before the click' },
        { success: true },
    ];
    const targets: string[] = [];
    const ctx = {
        sdk: {
            getDialog: () => ({ isOpen: page < 2, options: [{ text: [continuePage, 'Accept the request'][page] }] }),
            clickDialogByText: async (target: RegExp) => {
                targets.push(target.source);
                return responses[page++];
            },
            waitForTicks: async () => {},
        },
    } as unknown as QuestContext;
    await continueDialog(ctx, [/^Accept the request$/], 1);
    expect(targets).toEqual(['^click here to continue$', '^Accept the request$']);
});

test('quest dialogue waits for a rejected Continue to settle before clicking the newly observed page', async () => {
    let tick = 0;
    let closed = false;
    const clicks: number[] = [];
    const ctx = {
        sdk: {
            getDialog: () => ({ isOpen: !closed, isWaiting: tick === 1 || tick === 2,
                options: [{ text: continuePage }], pageId: tick < 3 ? 'first' : 'second' }),
            clickDialogByText: async () => {
                clicks.push(tick);
                if (!tick) return { success: false, reason: 'client_rejected', message: 'Failed to click dialog option' };
                closed = true;
                return { success: true };
            },
            waitForTicks: async (ticks: number) => { tick += ticks; },
        },
    } as unknown as QuestContext;
    await continueDialog(ctx, [], 1);
    expect(clicks).toEqual([0, 3]);
});

test('quest dialogue treats a Continue that already closed as complete', async () => {
    let closed = false;
    const ctx = {
        sdk: {
            getDialog: () => ({ isOpen: !closed, options: [{ text: continuePage }] }),
            clickDialogByText: async () => {
                closed = true;
                return { success: false, reason: 'no_dialog', message: 'No dialog open' };
            },
            waitForTicks: async () => {},
        },
    } as unknown as QuestContext;
    await continueDialog(ctx, [], 1);
});

test('a late contested quest pickup leaves time for the item to respawn', async () => {
    let tick = 0;
    let held = 0;
    const attempts: number[] = [];
    const spawn = { name: 'Shears', x: 3152, z: 3306, distance: 0, reachable: true };
    const ctx = {
        sdk: {
            countInventoryItems: () => held,
            getState: () => ({ tick, player: { worldX: spawn.x, worldZ: spawn.z, level: 0 } }),
            scanGroundItems: async () => tick === 215 || tick === 315 ? [spawn] : [],
            waitForTicks: async (ticks: number) => { tick += ticks; },
        },
        bot: {
            walkTo: async () => ({ success: true }),
            pickupItem: async () => {
                attempts.push(tick);
                if (tick === 215) return { success: false, reason: 'taken_by_other' };
                held = 1;
                return { success: true };
            },
        },
    } as unknown as QuestContext;
    await groundItem(ctx, /^shears$/i, spawn.x, spawn.z);
    expect(attempts).toEqual([215, 315]);
});

test('quest combat checks for a drop after the last wait', async () => {
    let tick = 0;
    let held = 0;
    const player = { worldX: 3223, worldZ: 3395, level: 0, lifeId: 1, combat: { inCombat: false } };
    const report = { name: 'Intelligence report', id: 761, x: 3223, z: 3395, reachable: true };
    const ctx = {
        sdk: {
            countInventoryItems: () => held,
            getState: () => ({ tick, player }),
            getNearbyNpcs: () => [],
            scanGroundItems: async () => tick === 175 ? [report] : [],
            waitForTicks: async (ticks: number) => { tick += ticks; },
        },
        bot: {
            walkTo: async () => ({ success: true }),
            pickupItem: async () => { held = 1; return { success: true }; },
        },
    } as unknown as QuestContext;
    await lootFromNpc(ctx, /^intelligence report$/i, /^jonny the beard$/i, 3223, 3395);
    expect(held).toBe(1);
});

test('rare loot retries stop on failed attacks and honour a checkpoint before the next attack', async () => {
    const player = { worldX: 3111, worldZ: 3166, level: 0, lifeId: 1, combat: { inCombat: false } };
    let attempts = 0;
    const ctx = {
        sdk: {
            countInventoryItems: () => 0,
            getState: () => ({ tick: 0, player }),
            getNearbyNpcs: () => [{ name: 'Wizard', optionsWithIndex: [{ text: 'Attack' }] }],
            scanGroundItems: async () => [],
            waitForCondition: async () => {},
            waitForTicks: async () => {},
        },
        bot: {
            walkTo: async () => ({ success: true }),
            attack: async () => {
                if (++attempts > 35) throw new Error('Exceeded search limit');
                return { success: false };
            },
        },
    } as unknown as QuestContext;
    const hunt = (beforeAttack?: () => Promise<void>) => lootFromNpc(ctx, /^mind talisman$/i, /^wizard$/i,
        player.worldX, player.worldZ, 1, { renewOnAttack: true, beforeAttack });
    await expect(hunt()).rejects.toThrow('Could not obtain');
    expect(attempts).toBe(35);
    await expect(hunt(async () => { throw new Error('Cancelled'); })).rejects.toThrow('Cancelled');
    expect(attempts).toBe(35);
});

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

test('a failed Tenzing approach cannot pass the door dialogue to the NPC choice handler', async () => {
    let clicks = 0;
    const ctx = {
        sdk: {
            findNearbyNpc: () => ({ index: 2226, name: 'Tenzing' }),
            getState: () => null,
            getDialog: () => ({ isOpen: true, options: [{ text: continuePage }] }),
            clickDialogByText: async () => { clicks++; return { success: true }; },
        },
        bot: { talkTo: async () => ({ success: false, message: 'No path to (2820, 3556)' }) },
    } as unknown as QuestContext;
    await expect(talk(ctx, /^tenzing$/i, [/ok, i.ll get those for you/i])).rejects.toThrow('No path');
    expect(clicks).toBe(0);
});

test.each([true, false])('quest banking after Glarial’s tomb respects guild access with local bank %s', async local => {
    const player = { worldX: 2557, worldZ: 3444, level: 0, lifeId: 1, isDead: false };
    let open = false;
    const routes: number[][] = [];
    const ctx = {
        sdk: { getState: () => ({ player, skills: [{name: 'Fishing', level: 1}] }), isBankOpen: () => open },
        bot: {
            openBank: async () => {
                open = local || player.worldX === bankLocations.ardougne.x && player.worldZ === bankLocations.ardougne.z;
                return { success: open, message: open ? 'Bank opened' : 'No bank nearby' };
            },
            travelTo: async ({x,z}: {x: number; z: number}) => {
                routes.push([x,z]);
                Object.assign(player, {worldX: x, worldZ: z});
                return {success: true, message: 'Arrived'};
            },
        },
    } as unknown as QuestContext;
    await openNearestQuestBank(ctx);
    expect(open).toBe(true);
    expect(routes).toEqual(local ? [] : [[bankLocations.ardougne.x, bankLocations.ardougne.z]]);
});

test('quest dialogue retries planner timeouts by ID unless another dialogue has opened', async () => {
    const message = 'The toolkit planner did not reply within its request window.';
    for (const blocked of [true, false]) {
        let lookups = 0;
        let open = false;
        const ctx = {
            sdk: {
                getState: () => null,
                getDialog: () => ({isOpen:open, options:[{text:continuePage}]}),
                clickDialogByText: async () => { open = false; return {success:true}; },
                waitForTicks: async () => {},
            },
            bot: {talkTo: async () => {
                open = blocked || lookups === 2;
                return {success:lookups === 2, message};
            }},
        } as unknown as QuestContext;
        const run = talk(ctx, {id:618, resolve:async () => ({id:618, index:++lookups} as import('../../../sdk/types').NearbyNpc)}, []);
        if (blocked) await expect(run).rejects.toThrow(message);
        else await run;
        expect(lookups).toBe(blocked ? 1 : 2);
        expect(open).toBe(blocked);
    }
});
