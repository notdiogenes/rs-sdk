import { expect, test } from 'bun:test';
import type { NearbyNpc } from '../../../sdk/types';
import { toolkitFight } from './toolkit-quest';
import type { QuestContext } from './shared';
import { crossGrid, effect, food, makeRoom, recoverHealth } from './underground-pass-route';
import { fightPassNpc, retreatForSwampRope } from './underground-pass';
import { prepareUndergroundPass } from './underground-pass-supplies';

test('an exhausted swamp crossing returns to the surface to restock', async () => {
    const player = { lifeId: 1, worldX: 2462, worldZ: 9699, level: 0, hp: 99, maxHp: 99 };
    const state = { player, tick: 1, gameMessages: [] };
    const interactions: number[] = [];
    const landings = new Map<number, [number, number]>([
        [3241, [2447, 9716]], [3214, [2436, 3315]], [2048, [2559, 3300]],
    ]);
    const rocks = new Map<string, [number, number]>([
        ['2460,9720', [2460, 9721]], ['2467,9723', [2468, 9723]], ['2478,9721', [2479, 9721]],
    ]);
    const move = (x: number, z: number) => {
        Object.assign(player, { worldX: x, worldZ: z });
        return { success: true, message: 'Arrived' };
    };
    let carryingRope = true;
    const ctx = {
        sdk: {
            getState: () => state,
            getInventory: () => carryingRope ? [{ id: 954 }] : [],
            getDialog: () => null,
            sendWalk: async (x: number, z: number) => move(x, z),
            waitForTicks: async () => {},
            async waitForCondition(predicate: () => boolean) {
                expect(predicate()).toBe(true);
                return state;
            },
            async sendInteractLoc(x: number, z: number, id: number) {
                interactions.push(id);
                return move(...(id === 3309 ? rocks.get(`${x},${z}`) : landings.get(id))!);
            },
        },
        bot: {
            walkTo: async (x: number, z: number) => move(x, z),
            travelTo: async ({ x, z }: { x: number; z: number }) => move(x, z),
        },
    } as unknown as QuestContext;

    await retreatForSwampRope(ctx);
    expect(interactions).toEqual([]);
    carryingRope = false;
    await retreatForSwampRope(ctx);
    expect(interactions).toEqual([3241, 3309, 3309, 3309, 3214, 2048]);
    expect(player).toMatchObject({ worldX: 2563, worldZ: 3304 });
});

test('a forced bridge crossing waits for the landing across gaps in tick updates', async () => {
    const player = { lifeId: 1, worldX: 2446, worldZ: 9721 };
    const state = { player };
    const ctx = {
        sdk: {
            getState: () => state,
            async waitForCondition(predicate: () => boolean, timeout: number) {
                expect(timeout).toBeGreaterThan(6_000);
                expect(predicate()).toBe(false);
                player.worldX = 2447;
                player.worldZ = 9716;
                expect(predicate()).toBe(false);
                player.worldX = 2442;
                expect(predicate()).toBe(true);
            },
            async waitForTicks() {
                throw new Error('waitForTicks(1) safety timeout - no state updates received');
            },
        },
    } as unknown as QuestContext;
    let shots = 0;

    const crossed = await effect(ctx, 'fire-at-bridge', {}, async () => {
        shots++;
        return { success: true, message: 'Fired' };
    }, () => player.worldX === 2442 && player.worldZ === 9716, { timeout: 40_000 });

    expect(crossed).toBe(true);
    expect(shots).toBe(1);
});

test('a contested paladin drop can appear after the old combat-attempt budget', async () => {
    const badge = { id: 1488, x: 2424, z: 9721 };
    const player = { lifeId: 1, worldX: badge.x, worldZ: badge.z, level: 0 };
    let pickedUp = false;
    let tick = 0;
    const state = () => ({ player, tick });
    const ctx = {
        sdk: {
            getState: state,
            getNearbyNpcs: () => [],
            getEquipment: () => [{ id: 1333 }],
            getInventory: () => pickedUp ? [badge] : [],
            scanGroundItems: async () => tick >= 250 && !pickedUp ? [badge] : [],
            waitForTicks: async (count: number) => { tick += count; },
            async waitForCondition(predicate: () => boolean) {
                expect(predicate()).toBe(true);
                return state();
            },
        },
        bot: {
            walkTo: async () => ({ success: true }),
            async pickupItem(item: typeof badge) {
                expect(item).toBe(badge);
                pickedUp = true;
                return { success: true, message: 'Picked up badge' };
            },
        },
    } as unknown as QuestContext;

    await fightPassNpc(ctx, 988, [badge.x, badge.z], [badge.id]);

    expect(tick).toBe(250);
    expect(pickedUp).toBe(true);
});

test('a low-health player heals before the pit climb even when fall damage arrives late', async () => {
    const player = { lifeId: 1, worldX: 2396, worldZ: 9559, level: 0, hp: 2, maxHp: 90 };
    const state = { player };
    const actions: string[] = [];
    const ctx = {
        sdk: {
            getState: () => state,
            findInventoryItem: () => ({ id: 385 }),
            async waitForTicks(ticks: number) {
                expect(player.hp).toBeGreaterThanOrEqual(31);
                if (ticks === 3) player.hp -= 15;
            },
            async waitForCondition(predicate: () => boolean) {
                expect(predicate()).toBe(true);
                return state;
            },
            async sendInteractLoc() {
                expect(player.hp).toBeGreaterThanOrEqual(31);
                actions.push('climb');
                player.worldX = 2477;
                player.worldZ = 9677;
                return { success: true, message: 'Climbed' };
            },
            async sendWalk(x: number, z: number) {
                player.worldX = x;
                player.worldZ = z;
                return { success: true, message: 'Moved' };
            },
        },
        bot: {
            async eatFood() {
                actions.push('eat');
                player.hp += 20;
                return { success: true };
            },
        },
    } as unknown as QuestContext;

    await crossGrid(ctx);

    expect(actions).toEqual(['eat', 'eat', 'eat', 'climb']);
    expect(player.worldX).toBe(2466);
});

test('eating continues beyond eight bites while Hitpoints improve', async () => {
    const player = { hp: 32 };
    let bites = 0;
    const ctx = {
        sdk: { getState: () => ({ player }), findInventoryItem: () => ({ id: 1893 }) },
        bot: { async eatFood() { bites++; player.hp += 3; } },
    } as unknown as QuestContext;

    await recoverHealth(ctx, 59);

    expect(player.hp).toBe(59);
    expect(bites).toBe(9);
});

test('camp handoffs make room by dropping empty containers before eating more food', async () => {
    const pieDish = { id: 2313 };
    const bowl = { id: 1923 };
    const stew = { id: 2003, name: 'Stew' };
    const inventory = [stew, pieDish, pieDish, bowl, bowl, ...Array.from({ length: 23 }, () => ({ id: 995 }))];
    const drops: number[] = [];
    const ctx = {
        sdk: { getInventory: () => inventory },
        bot: {
            async dropItem(item: { id: number }, amount: number) {
                let slotsDropped = 0;
                while (slotsDropped < amount && inventory.includes(item)) {
                    inventory.splice(inventory.indexOf(item), 1);
                    drops.push(item.id);
                    slotsDropped++;
                }
                return { success: slotsDropped === amount, slotsDropped };
            },
        },
    } as unknown as QuestContext;

    await makeRoom(ctx, 3);

    expect(drops).toEqual([2313, 2313, 1923]);
    expect(inventory).toHaveLength(25);
    expect(inventory).toContain(stew);
    expect(inventory).toContain(bowl);
});

test('making room continues through pie servings until the leftover dish can be dropped', async () => {
    const servings = [2327, 2331, 2313].map((id, index) => ({ id, slot: 0, count: 1,
        name: ['Meat pie', 'Half a meat pie', 'Pie dish'][index] }));
    let bites = 0;
    const inventory = [servings[0]!, ...Array.from({ length: 27 }, (_, index) => ({ id: 995, slot: index + 1 }))];
    const ctx = {
        sdk: { getInventory: () => inventory, async waitForTicks() {} },
        bot: {
            async eatFood() {
                if (++bites > 1) inventory[0] = servings[bites - 1]!;
                return { success: bites > 1, message: 'Pie bite' };
            },
            async dropItem(item: typeof servings[number]) {
                expect(item.id).toBe(2313);
                inventory.shift();
                return { success: true, slotsDropped: 1 };
            },
        },
    } as unknown as QuestContext;

    await makeRoom(ctx, 1);

    expect(bites).toBe(3);
    expect(inventory).toHaveLength(27);
});

test('a stocked preparation handoff with four free slots skips the bank', async () => {
    const inventory = [
        { id: 995, name: 'Coins', count: 407 }, { id: 841, name: 'Shortbow', count: 1 },
        { id: 882, name: 'Bronze arrow', count: 15 }, ...Array.from({ length: 3 }, () => ({ id: 954, name: 'Rope', count: 1 })),
        { id: 590, name: 'Tinderbox', count: 1 }, { id: 952, name: 'Spade', count: 1 },
        { id: 1925, name: 'Bucket', count: 1 }, { id: 1315, name: 'Mithril 2h sword', count: 1 },
        ...Array.from({ length: 14 }, () => ({ id: 1891, name: 'Cake', count: 1 })),
    ];
    const ctx = {
        sdk: { getInventory: () => inventory, getEquipment: () => [],
            getSkill: () => ({ baseLevel: 85 }), getState: () => ({ player: { hp: 32, maxHp: 90 } }) },
    } as unknown as QuestContext;

    expect(inventory).toHaveLength(24);
    await prepareUndergroundPass(ctx);
});

test('supply preparation uses the city gate from the north side of West Ardougne before banking', async () => {
    const player = { worldX: 2556, worldZ: 3332, level: 0, lifeId: 1, hp: 90, maxHp: 90 };
    const arrows = { id: 882, name: 'Bronze arrow', count: 15 };
    const inventory = [
        { id: 841, name: 'Shortbow', count: 1 }, ...Array.from({ length: 3 }, () => ({ id: 954, name: 'Rope', count: 1 })),
        { id: 590, name: 'Tinderbox', count: 1 }, { id: 952, name: 'Spade', count: 1 },
        { id: 1925, name: 'Bucket', count: 1 }, { id: 1315, name: 'Mithril 2h sword', count: 1 },
        ...Array.from({ length: 14 }, () => ({ id: 1891, name: 'Cake', count: 1 })),
    ];
    const actions: string[] = [];
    let bankOpen = false;
    const move = (x: number, z: number) => {
        Object.assign(player, { worldX: x, worldZ: z });
        return { success: true, message: 'Arrived' };
    };
    const ctx = {
        sdk: {
            getState: () => ({ player }), getSkill: () => ({ baseLevel: 85 }), getEquipment: () => [],
            getInventory: () => inventory, getBankItems: () => [arrows], isBankOpen: () => bankOpen,
            async waitForTicks() {},
            async waitForCondition(predicate: () => boolean) { expect(predicate()).toBe(true); },
            async sendInteractLoc(x: number, z: number, id: number, op: number) {
                expect([player.worldX, player.worldZ]).toEqual([2556, 3300]);
                expect([x, z, id, op]).toEqual([2557, 3300, 2048, 1]);
                actions.push('cross city gate');
                return move(2559, 3300);
            },
            async sendWalk(x: number, z: number) {
                expect([x, z]).toEqual([2563, 3304]);
                actions.push('clear gate landing');
                return move(x, z);
            },
        },
        bot: {
            async travelTo({ x, z }: { x: number; z: number }) {
                if (x === 2556 && z === 3300) actions.push('approach city gate');
                else {
                    expect([x, z]).toEqual([2615, 3332]);
                    expect([player.worldX, player.worldZ]).toEqual([2563, 3304]);
                    actions.push('travel to north bank');
                }
                return move(x, z);
            },
            async openBank() {
                expect([player.worldX, player.worldZ]).toEqual([2615, 3332]);
                bankOpen = true;
                return { success: true };
            },
            async withdrawItem(entry: typeof arrows, amount: number) {
                expect(bankOpen).toBe(true);
                expect([entry.id, amount]).toEqual([882, 15]);
                inventory.push(entry);
                actions.push('withdraw quest arrows');
                return { success: true };
            },
            async closeBank() { bankOpen = false; },
        },
    } as unknown as QuestContext;

    await prepareUndergroundPass(ctx);

    expect(actions).toEqual(['approach city gate', 'cross city gate', 'clear gate landing', 'travel to north bank', 'withdraw quest arrows']);
    expect(bankOpen).toBe(false);
});

test('Regicide frees the fourth travel slot by banking the spare coin stack', async () => {
    const pack = [
        { id: 3206, name: 'King’s message', count: 1 },
        ...Array.from({ length: 4 }, () => ({ id: 1759, name: 'Ball of wool', count: 1 })),
        ...Array.from({ length: 3 }, () => ({ id: 179, name: 'Antipoison(1)', count: 1 })),
        { id: 841, name: 'Shortbow', count: 1 }, { id: 882, name: 'Bronze arrow', count: 15 },
        ...Array.from({ length: 3 }, () => ({ id: 954, name: 'Rope', count: 1 })),
        { id: 590, name: 'Tinderbox', count: 1 }, { id: 952, name: 'Spade', count: 1 },
        { id: 1315, name: 'Mithril 2h sword', count: 1 },
        ...Array.from({ length: 8 }, () => ({ id: 1891, name: 'Cake', count: 1 })),
    ];
    const coins = { id: 995, name: 'Coins', count: 405 };
    const inventory = [coins, ...pack];
    const banked: typeof pack = [];
    const ctx = {
        sdk: { getInventory: () => inventory, getEquipment: () => [], getSkill: () => ({ baseLevel: 85 }),
            getState: () => ({ player: { hp: 32, maxHp: 90 } }), isBankOpen: () => true },
        bot: {
            async travelTo() { return { success: true }; },
            async openBank() { return { success: true }; },
            async depositItem(item: typeof coins) {
                banked.push(...inventory.splice(inventory.indexOf(item), 1));
                return { success: true };
            },
            async closeBank() { return { success: true }; },
        },
    } as unknown as QuestContext;

    expect(inventory).toHaveLength(25);
    await prepareUndergroundPass(ctx, { preserve: [3206, 1759, 179], meals: 8, includeBucket: false, bankSpareCoins: true });
    expect(banked).toEqual([coins]);
    expect(inventory).toEqual(pack);
});

test('orb recovery waits through the trap damage cooldown and natural healing', async () => {
    const player = { worldX: 2385, worldZ: 9685, level: 0, lifeId: 1, hp: 43, combat: { inCombat: true, targetType: 'none' } };
    let tick = 0;
    const ctx = {
        sdk: {
            getState: () => ({ player, nearbyLocs: [] }),
            findInventoryItem: () => null,
            getPrayerState: () => null,
            async waitForTicks(count: number) {
                tick += count;
                if (tick >= 24) player.combat.inCombat = false;
                if (tick % 100 === 0) player.hp++;
            },
        },
    } as unknown as QuestContext;

    await recoverHealth(ctx, 47, { waitForRegeneration: true });

    expect(tick).toBe(400);
    expect(player.hp).toBe(47);
});

test('Underground Pass combat eats the meat pie carried from the cave', async () => {
    const pie = { id: 2327, name: 'Meat pie' };
    const npc = { id: 989, index: 42, name: 'Sir Carl', hp: 50 } as NearbyNpc;
    const player = { lifeId: 1, hp: 18, maxHp: 90, combat: { inCombat: true } };
    let ate = false;
    const ctx = {
        sdk: {
            getState: () => ({ player, nearbyNpcs: [npc] }),
            findInventoryItem: (meals: RegExp) => meals.test(pie.name) ? pie : null,
            async waitForTicks() { if (!ate) throw new Error('The player skipped their meat pie.'); },
        },
        bot: {
            async eatFood(item: typeof pie) {
                expect(item).toBe(pie);
                ate = true;
                return { success: true, message: 'Ate meat pie' };
            },
        },
    } as unknown as QuestContext;

    await toolkitFight(ctx, npc, () => ate, { meals: food });
    expect(ate).toBe(true);
});

test('a live quest opponent can still be engaged after a delayed first attack', async () => {
    const npc = { id: 988, index: 42, name: 'Sir Jerro', hp: 50 } as NearbyNpc;
    const player = { lifeId: 1, hp: 80, maxHp: 90, combat: { inCombat: false } };
    let attacks = 0;
    const ctx = {
        sdk: { getState: () => ({ player, nearbyNpcs: [npc] }), findInventoryItem: () => null,
            waitForTicks: async () => {} },
        bot: {
            async attack() {
                attacks++;
                return attacks === 1 ? { success: false, reason: 'timeout', message: 'No combat effect observed' }
                    : { success: true };
            },
        },
    } as unknown as QuestContext;

    await toolkitFight(ctx, npc, () => attacks === 2, { persistent: true });
    expect(attacks).toBe(2);
});

test('combat retries an unconfirmed bite after giving the food cooldown time', async () => {
    const stew = { id: 2003, name: 'Stew' };
    const npc = { id: 998, index: 42, name: 'Othainian', hp: 60 } as NearbyNpc;
    const player = { lifeId: 1, hp: 33, maxHp: 90, combat: { inCombat: true } };
    let bites = 0;
    let ticks = 0;
    const ctx = {
        sdk: {
            getState: () => ({ player, nearbyNpcs: [npc] }),
            findInventoryItem: () => stew,
            async waitForTicks(count: number) { ticks += count; },
        },
        bot: {
            async eatFood() {
                if (++bites === 1) return { success: false, message: 'Failed to eat Stew' };
                expect(ticks).toBe(3);
                player.hp += 11;
                return { success: true, message: 'Ate Stew' };
            },
        },
    } as unknown as QuestContext;

    await toolkitFight(ctx, npc, () => player.hp === 44, { meals: food, persistent: true });

    expect(bites).toBe(2);
});
