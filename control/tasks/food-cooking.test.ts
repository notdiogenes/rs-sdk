import { expect, test } from 'bun:test';
import { ensureFood } from './food';
import { cookingSources } from './food-cooking';
import type { QuestContext } from './quests/shared';

const recipes = [
    [2132, 2142, 1], [2138, 2140, 1], [331, 329, 25], [335, 333, 15],
    [359, 361, 30], [371, 373, 45], [377, 379, 40], [383, 385, 80],
] as const;

function fixture(raw: number, carried: number[] = [], bank: number[] = []) {
    const inventory = [2309, 1895, 995, ...carried];
    const player = { worldX: 3013, worldZ: 3225, level: 0, hp: 99, maxHp: 99, lifeId: 1, combat: { inCombat: false } };
    const farm = { name: raw === 2132 ? 'Cow' : 'Chicken', hp: 3, optionsWithIndex: [{ text: 'Attack' }] };
    const events: string[] = [];
    const shop = { isOpen: false, shopItems: [{ id: raw, count: 1, buyPrice: 3 }] };
    const faults = { level: 99, death: false, stale: false, burn: false, lost: false, denied: false, delayed: false };
    let tick = 1, dropped = false, banking = false;
    const names: Record<number, string> = { 1895: 'Slice of cake', 2309: 'Bread', 995: 'Coins' };
    let coins = 100;
    const slots = () => inventory.map((id, slot) => ({ id, name: names[id] ?? 'Other', slot, count: id === 995 ? coins : 1 }));
    const nearbyNpcs = [{ id: 558, reachable: true }];
    const state = () => ({ tick, inGame: true, player, shop, inventory: slots(), nearbyNpcs });
    const move = (x: number, z: number) => {
        Object.assign(player, { worldX: x, worldZ: z });
        return { success: true };
    };
    const ctx = {
        sdk: {
            getInventory: slots, getState: state, getStateAge: () => faults.stale ? 12_000 : 0,
            getSkill: () => ({ level: faults.level }), isBankOpen: () => banking,
            getBankItems: () => bank.map(id => ({ id, count: 1 })),
            getNearbyNpcs: () => [farm],
            scanGroundItems: async () => dropped ? [{ id: 526 }, { id: raw }] : [],
            waitForTicks: async (n: number) => { tick += n; return state(); },
            waitForCondition: async (check: (s: ReturnType<typeof state>) => boolean) => {
                tick += 3;
                if (faults.delayed) inventory[inventory.indexOf(raw)] = recipes.find(([id]) => id === raw)![1];
                if (!check(state())) throw new Error('Unconfirmed observation.');
            },
            scanNearbyLocs: async () => [{ id: 2728, x: player.worldX, z: player.worldZ, level: 0 }],
        },
        bot: {
            travelTo: async ({ x, z }: { x: number; z: number }) => move(x, z),
            walkTo: async (x: number, z: number) => move(x, z),
            openBank: async () => { events.push('bank'); banking = true; return { success: true }; },
            closeBank: async () => { banking = false; },
            depositItem: async ({ slot }: { slot: number }) => {
                events.push('deposit-' + inventory[slot]);
                bank.push(...inventory.splice(slot, 1));
                return { success: true };
            },
            withdrawItem: async ({ id }: { id: number }, n: number) => {
                events.push('withdraw-' + id + '-' + n);
                inventory.push(...bank.splice(bank.indexOf(id), n));
                return { success: true };
            },
            openShop: async (npc: RegExp) => {
                events.push(npc.test('Wydin') ? 'Wydin' : npc.test('Gerrant') ? 'Gerrant' : 'other');
                shop.isOpen = true;
                return { success: true };
            },
            closeShop: async () => { shop.isOpen = false; },
            buyFromShop: async ({ id }: { id: number }, n: number) => {
                events.push('buy-' + id + '-' + n);
                coins -= n * shop.shopItems.find(row => row.id === id)!.buyPrice;
                inventory.push(id);
                return { success: true };
            },
            attack: async () => {
                events.push('attack-' + farm.name);
                farm.hp = 0;
                dropped = true;
                return { success: true };
            },
            pickupItem: async ({ id }: { id: number }) => {
                events.push('pickup-' + id);
                inventory.push(id);
                return { success: true };
            },
            useItemOnLoc: async ({ id, slot }: { id: number; slot: number }) => {
                events.push('cook-' + id);
                if (faults.death) player.lifeId++;
                if (faults.denied) {
                    faults.denied = false;
                    return { success: false, message: 'Rejected' };
                }
                if (faults.lost) inventory.splice(slot, 1);
                else if (!faults.delayed) {
                    inventory[slot] = faults.burn ? 2146 : recipes.find(([input]) => input === id)![1];
                    faults.burn = false;
                }
                return { success: true };
            },
        },
    } as unknown as QuestContext;
    const sources = cookingSources(ctx, /^Bucket$/i);
    const route = (id: string) => sources.find(s => s.id === id)!;
    return { ctx, inventory, events, faults, player, route, shop, nearbyNpcs };
}

for (const [raw, cooked, level] of recipes) {
    test(`cook-${raw} requires Cooking ${level} and uses only one carried unit`, async () => {
        const f = fixture(raw, [raw, raw]);
        const source = f.route('cook-' + raw);
        f.faults.level = level - 1;
        expect(source.blocked?.()).toContain('Cooking ' + level);
        f.faults.level = level;
        await source.work();
        expect(f.events).toEqual(['cook-' + raw]);
        expect(f.inventory).toEqual([2309, 1895, 995, cooked, raw]);
    });
    if (raw === 383) continue;
    const vendor = raw > 2000 ? 'Wydin' : 'Gerrant';
    test(`${vendor} supplies one ${raw} before cooking ${cooked}`, async () => {
        const f = fixture(raw);
        await f.route(vendor.toLowerCase() + '-' + raw).work();
        expect(f.events).toEqual([vendor, 'buy-' + raw + '-1', 'cook-' + raw]);
        expect(f.inventory).toEqual([2309, 1895, 995, cooked]);
        expect(f.shop.isOpen).toBe(false);
        expect(f.ctx.sdk.getInventory().find(i => i.id === 995)?.count).toBe(97);
    });
}

for (const [source, raw, cooked] of [['cow', 2132, 2142], ['chicken', 2138, 2140]] as const) {
    test(`${source} requires a safe encounter and collects only ${raw}`, async () => {
        const f = fixture(raw);
        f.player.hp = 3;
        expect(f.route(source).blocked?.()).toContain('Unsafe');
        f.player.hp = 99;
        await f.route(source).work();
        expect(f.events).toEqual([raw === 2132 ? 'attack-Cow' : 'attack-Chicken', 'pickup-' + raw, 'cook-' + raw]);
        expect(f.inventory).toEqual([2309, 1895, 995, cooked]);
    });
}

test('banked raw stock uses one slot, preserving a meal and the bread reserve', async () => {
    const f = fixture(331, Array(25).fill(42), [331, 331]);
    await f.route('cook-331').work();
    expect(f.events).toEqual(['bank', 'deposit-42', 'withdraw-331-1', 'cook-331']);
    expect(f.inventory).toEqual([2309, 1895, 995, ...Array(24).fill(42), 329]);
});

test('a single bank observation rules out missing raw items', async () => {
    const f = fixture(2132);
    await expect(f.route('cook-2132').work()).rejects.toThrow('No Raw beef');
    expect(f.route('cook-371').blocked?.()).toContain('No carried or banked');
    expect(f.events).toEqual(['bank']);
    const observed = cookingSources(f.ctx, /Bread/, () => new Map([[335, 2]]));
    expect(observed.filter(s => s.id.startsWith('cook-') && !s.blocked?.()).map(s => s.id)).toEqual(['cook-335']);
});

test('Gerrant is local only and a zero row never leads to a raw purchase', async () => {
    const f = fixture(335);
    f.shop.shopItems[0]!.count = 0;
    await expect(f.route('gerrant-335').work()).rejects.toThrow('Zero stock');
    expect(f.events).toEqual(['Gerrant']);
    f.nearbyNpcs.length = 0;
    expect(f.route('gerrant-335').blocked?.()).toContain('not nearby');
});

test('a declined range can switch, a delayed output still counts exactly once', async () => {
    const f = fixture(331, [331, 331]);
    f.faults.denied = true;
    f.faults.delayed = true;
    await f.route('cook-331').work();
    expect(f.events).toEqual(['cook-331', 'cook-331']);
    expect(f.inventory).toEqual([2309, 1895, 995, 329, 331]);
});

test('a burn or lost input yields to another meal without consuming the next raw unit', async () => {
    for (const fault of ['burn', 'lost'] as const) {
        const f = fixture(2132, [2132, 2132]);
        f.faults[fault] = true;
        await expect(f.route('cook-2132').work()).rejects.toThrow(fault === 'burn' ? 'Burned' : 'Could not verify');
        expect(f.events).toEqual(['cook-2132']);
        expect(f.inventory).toContain(2132);
        expect(f.inventory).not.toContain(2142);
    }
});

test('the resolver switches after a burn and fills just the mixed kit deficit', async () => {
    const f = fixture(2132, [2142, 2132, 2138, 2138]);
    f.faults.burn = true;
    const earlier = ['bank', 'baker', 'bakery-stall', 'aemad', 'kortan', 'ground-meat', 'ground-meat-east',
        'brimhaven-361', 'brimhaven-379', 'brimhaven-373'];
    const result = await ensureFood(f.ctx, 3, { unavailable: new Map(earlier.map(id => [id, 'forced outage'])) });
    expect(result.source).toBe('cook-2138');
    expect(f.events).toEqual(['cook-2132', 'cook-2138']);
    expect(f.inventory).toEqual([2309, 1895, 995, 2142, 2146, 2140, 2138]);
});

test('stale state or a life change interrupts cooking before another dispatch', async () => {
    for (const fault of ['death', 'stale'] as const) {
        const f = fixture(2132, [2132]);
        f.faults[fault] = true;
        await expect(f.route('cook-2132').work()).rejects.toThrow('fresh state');
        expect(f.events).toEqual(fault === 'death' ? ['cook-2132'] : []);
    }
});
