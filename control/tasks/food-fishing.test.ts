import { expect, test } from 'bun:test';
import { fishingMealSources } from './food-fishing';
import type { QuestContext } from './quests/shared';

const recipes = [
    [331, 329, 30, 25, 309, 315, 'Lure'], [335, 333, 20, 15, 309, 315, 'Lure'],
    [359, 361, 35, 30, 311, 321, 'Harpoon'], [371, 373, 50, 45, 311, 321, 'Harpoon'],
    [377, 379, 40, 40, 301, 321, 'Cage'], [383, 385, 76, 80, 311, 322, 'Harpoon'],
] as const;

function fixture(pack: number[], catches: number[], bank: number[] = [], keep = /^Fire feather$/i) {
    const inventory = [1583, 1265, 2149, 995, ...pack];
    const events: string[] = [];
    const ok = { success: true };
    const player = { level: 0, worldX: 2817, worldZ: 3444, hp: 60, lifeId: 4, combat: { inCombat: false } };
    const data = { fishing: 99, cooking: 99, age: 0, tick: 1, coins: 10, banking: false, open: false, stock: 2,
        skipBait: false, afterCast: () => {}, burn: false, missing: false };
    const spots = recipes.map(([, , , , , id, text]) => ({
        id: Number(id), index: id + 10, reachable: true, optionsWithIndex: [{ text, opIndex: text === 'Harpoon' ? 3 : 1 }],
    }));
    const vendor = { id: 558, name: 'Gerrant', hp: 1, optionsWithIndex: [{ text: 'Trade', opIndex: 3 }] };
    const farm = { id: 41, name: 'Chicken', hp: 3, optionsWithIndex: [{ text: 'Attack' }] };
    const ground: { id: number; x: number; z: number }[] = [];
    const slots = () => inventory.map((id, slot) => ({ id, slot, name: String(id), count: id === 995 ? data.coins : 1 }));
    const state = () => ({ player, tick: data.tick, inGame: true, inventory: slots(), nearbyNpcs: [vendor, ...spots],
        shop: { isOpen: data.open, shopItems: [{ id: 311, count: data.stock, buyPrice: 5 }] } });
    const move = (x: number, z: number) => { Object.assign(player, { worldX: x, worldZ: z }); return ok; };
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => data.age, getInventory: slots,
            getSkill: (name: string) => ({ level: name === 'Fishing' ? data.fishing : data.cooking }),
            isBankOpen: () => data.banking, getBankItems: () => bank.map(id => ({ id, count: 1 })),
            scanNearbyLocs: async () => [{ id: 2728, level: 0, x: player.worldX, z: player.worldZ }],
            getNearbyNpcs: () => [farm], scanGroundItems: async () => ground,
            sendInteractNpc: async (index: number, op: number) => {
                events.push('cast-' + (index - 10) + '-' + op);
                const id = catches.shift();
                if (id && !data.missing) inventory.push(id);
                if (index === 325 && !data.skipBait) inventory.splice(inventory.indexOf(314), 1);
                data.afterCast();
                return ok;
            },
            sendWalk: async () => ok,
            waitForTicks: async (n: number) => { data.tick += n; return state(); },
            waitForCondition: async (check: (next: ReturnType<typeof state>) => boolean) => {
                data.tick += 2;
                if (!check(state())) throw new Error('waitForCondition timed out');
            },
        },
        bot: {
            travelTo: async ({ x, z }: { x: number; z: number }) => move(x, z), walkTo: async (x: number, z: number) => move(x,z),
            openBank: async () => { data.banking = true; return ok; }, closeBank: async () => { data.banking = false; return ok; },
            withdrawItem: async ({ id }: { id: number }, n: number) => {
                events.push('bank-' + id + '-' + n);
                inventory.push(...bank.splice(bank.indexOf(id), n));
                return ok;
            },
            openShop: async () => { data.open = true; return ok; }, closeShop: async () => { data.open = false; return ok; },
            buyFromShop: async ({ id }: { id: number }, n: number) => {
                events.push('buy-' + id + '-' + n);
                data.coins -= 5 * n;
                inventory.push(id);
                return ok;
            },
            attack: async () => {
                events.push('chicken');
                ground.push({ id: 314, x: 3228, z: 3298 });
                farm.hp = 0;
                return ok;
            },
            pickupItem: async ({ id, x, z }: { id: number; x: number; z: number }) => {
                events.push('pickup-' + id + '-' + x + '-' + z);
                inventory.push(...Array(id === 314 ? 5 : 1).fill(id));
                return ok;
            },
            useItemOnLoc: async ({ id, slot }: { id: number; slot: number }) => {
                events.push('cook-' + id);
                inventory[slot] = data.burn ? 343 : recipes.find(r => r[0] === id)![1];
                return ok;
            },
        },
    } as unknown as QuestContext;
    const unavailable = new Map<string,string>();
    const routes = fishingMealSources(ctx, keep, () => new Map(bank.map(id => [id, 1] as const)), { unavailable });
    const route = (raw: number) => routes.find(source => source.id === 'fish-' + raw)!;
    return { route, player, events, data, inventory, unavailable, ground, spots };
}

for (const [raw, cooked, fishing, cooking, tool, npc, option] of recipes) {
    test('fish-' + raw + ' checks both levels, interacts with the right spot and consumes a single catch', async () => {
        const f = fixture(tool === 309 ? [tool, 314] : [tool], [raw]);
        const step = f.route(raw);
        f.data.fishing = fishing - 1;
        expect(step.blocked?.()).toContain('Fishing ' + fishing);
        f.data.fishing++;
        f.data.cooking = cooking - 1;
        expect(step.blocked?.()).toContain('Cooking ' + cooking);
        f.data.cooking++;
        expect(step.blocked?.()).toBeUndefined();
        await step.work();
        expect(f.events).toEqual(['cast-' + npc + '-' + (option === 'Harpoon' ? 3 : 1), 'cook-' + raw]);
        expect(f.inventory).toEqual([1583, 1265, 2149, 995, tool, cooked]);
    });
}

test('banked rod and ordinary feather are separately withdrawn, never the fire feather', async () => {
    const f = fixture([], [335], [309, 314]);
    await f.route(335).work();
    expect(f.events).toEqual(['bank-309-1','bank-314-1','cast-315-1','cook-335']);
    expect(f.inventory).toContain(1583);
});

test('reserved bait never reaches a cast', async () => {
    const f = fixture([309, 314], [331], [], /^Feather$/i);
    await expect(f.route(331).work()).rejects.toThrow('reserved');
    expect(f.events).toEqual([]);
});

test('buy only the missing tool at a native-price merchant', async () => {
    const f = fixture([], [359]);
    await f.route(359).work();
    expect(f.events).toEqual(['buy-311-1','cast-321-3','cook-359']);
    expect(f.data.coins).toBe(5);
    expect(f.data.open).toBe(false);
});

test('an empty shop and no spare tool cannot produce a meal', async () => {
    const f = fixture([], [359]);
    f.data.stock = 0;
    await expect(f.route(359).work()).rejects.toThrow('Missing Harpoon');
    expect(f.events).toEqual([]);
});

test('only the exact guild spawn is eligible', async () => {
    const f = fixture([], [377]);
    Object.assign(f.player, { worldX: 2608, worldZ: 3397 });
    f.spots.unshift({ id: 312, index: 322, reachable: true, optionsWithIndex: [{ text: 'Cage', opIndex: 1 }] });
    f.ground.push({ id: 301, x: 2607, z: 3397 }, { id: 301, x: 2608, z: 3397 });
    f.unavailable.set('tackle-301-gerrant','no trade').set('tackle-301-catherby','no trade');
    await f.route(377).work();
    expect(f.events).toEqual(['pickup-301-2608-3397','cast-312-1','cook-377']);
});

test('a chicken supplies five ordinary feathers and only one funds the cast', async () => {
    const f = fixture([309], [335]);
    f.data.coins = 0;
    await f.route(335).work();
    expect(f.events).toEqual(['chicken','pickup-314-3228-3298','cast-315-1','cook-335']);
    expect(f.inventory.filter(id => id === 314)).toHaveLength(4);
    expect(f.inventory).toContain(1583);
});

test('preserve bycatch and recast for the requested fish', async () => {
    const f = fixture([311], [359, 371]);
    await f.route(371).work();
    expect(f.events).toEqual(['cast-321-3','cast-321-3','cook-371']);
    expect(f.inventory).toContain(359);
});

test('the last feather may yield a different meal, cooked using its actual recipe', async () => {
    const f = fixture([309,314], [331]);
    await f.route(335).work();
    expect(f.events).toEqual(['cast-315-1','cook-331']);
    expect(f.inventory).toContain(329);
});

for (const fault of ['life','stale','missing','bait','burn'] as const) {
    test(fault + ' cannot prove a successful fishing meal', async () => {
        const f = fixture([309,314], [335]);
        f.data.afterCast = () => {
            if (fault === 'life') f.player.lifeId++;
            if (fault === 'stale') f.data.age = 10_001;
        };
        f.data.missing = fault === 'missing';
        f.data.skipBait = fault === 'bait';
        f.data.burn = fault === 'burn';
        await expect(f.route(335).work()).rejects.toThrow();
        expect(f.inventory).not.toContain(333);
        if (fault !== 'burn') expect(f.events).toEqual(['cast-315-1']);
    });
}
