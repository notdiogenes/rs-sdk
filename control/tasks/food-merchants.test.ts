import { expect, test } from 'bun:test';
import { cookingSources } from './food-cooking';
import { buyLocalFood, cookedFoodShops, localFoodBlocker, localMealSources, rawFoodShops,
    type LocalFoodShop } from './food-merchants';
import type { QuestContext } from './quests/shared';

const inputs: Record<number, number> = { 2132: 2142, 2134: 2142, 2136: 2142, 2138: 2140,
    331: 329, 335: 333, 359: 361, 371: 373, 377: 379, 383: 385 };
const merchants: Record<number, string> = {
    1038: 'Rufus', 576: 'Harry', 592: 'Roachey', 517: 'Fernahei', 1315: 'Fish monger',
    1393: 'Fishmonger', 1369: 'Fishmonger', 471: 'Bolkoy',
};

function fixture(shop: LocalFoodShop) {
    const vendor = { id: shop.npcId, name: merchants[shop.npcId], reachable: true,
        optionsWithIndex: [{ text: 'Trade' }] };
    const player = { hp: 70, lifeId: 1, worldX: shop.tile[0], worldZ: shop.tile[1], level: shop.level ?? 0,
        combat: { inCombat: false } };
    const journal: Record<number, string> = { 8115: 'complete', 7376: 'complete', 10115: 'complete' };
    const state = { stale: false, money: 500, fishing: 68, cooking: 99, open: false, tick: 0,
        lostTarget: false, noOp: false, wrongItem: false, fee: 5, landing: true };
    const stock = { id: shop.itemId, count: 2, buyPrice: 5 };
    const pack = [2149, 1265];
    const calls: string[] = [];
    const inventory = () => [995, ...pack].map((id, slot) => ({ id, slot, count: id === 995 ? state.money : 1 }));
    const ok = { success: true };
    const ctx = {
        sdk: {
            getInventory: inventory, getStateAge: () => state.stale ? 11000 : 0,
            getSkill: (name: string) => ({ level: name === 'Cooking' ? state.cooking : state.fishing }),
            getState: () => ({ tick: state.tick, inGame: true, player, inventory: inventory(), nearbyNpcs: [vendor],
                shop: { isOpen: state.open, shopItems: [stock] }, questJournal: journal }),
            getDialog: () => ({ isOpen: false }), findNearbyNpc: () => ({ id: 1385 }),
            waitForTicks: async (n: number) => { state.tick += n; },
            waitForCondition: async (observe: () => boolean) => { if (!observe()) throw new Error('Missing landing'); },
            scanNearbyLocs: async () => [{ id: 2728, level: 0, x: player.worldX, z: player.worldZ }],
        },
        bot: {
            travelTo: async ({ x, z, level }: { x: number; z: number; level: number }) => {
                if (state.lostTarget) vendor.reachable = false;
                Object.assign(player, { worldX: x, worldZ: z, level });
                return ok;
            },
            talkTo: async () => {
                calls.push('return');
                if (state.landing) Object.assign(player, { worldX: 2629, worldZ: 3692 });
                return ok;
            },
            openShop: async ({ id }: { id: number }) => { calls.push('open-' + id); state.open = true; return ok; },
            closeShop: async () => { state.open = false; return ok; },
            buyFromShop: async ({ id }: { id: number }, n: number) => {
                calls.push('buy-' + id + '-' + n);
                if (!state.noOp) {
                    state.money -= n * state.fee;
                    stock.count -= n;
                    for (let i = 0; i < n; i++) pack.push(state.wrongItem ? 2309 : id);
                }
                return ok;
            },
            useItemOnLoc: async ({ id, slot }: { id: number; slot: number }) => {
                calls.push('cook-' + id);
                pack[slot - 1] = inputs[id]!;
                return ok;
            },
        },
    } as unknown as QuestContext;
    const route = cookingSources(ctx, /^Quest$/).find(r => r.id === shop.id) ??
        localMealSources(ctx, () => 1).find(r => r.id === shop.id)!;
    return { ctx, vendor, player, journal, state, stock, pack, calls, route };
}

test('local rows have unique identifiers and a supported recipe or edible item', () => {
    const providers = [...rawFoodShops, ...cookedFoodShops];
    expect(new Set(providers.map(s => s.id)).size).toBe(38);
    expect(rawFoodShops.every(s => !!inputs[s.itemId])).toBe(true);
    expect(cookedFoodShops.map(s => s.itemId)).toEqual([361, 379, 373, 2142]);
});

for (const shop of [...rawFoodShops, ...cookedFoodShops]) {
    test(shop.id + ' checks access and spends only the price of the one missing unit', async () => {
        const f = fixture(shop);
        expect(f.route.blocked?.()).toBeUndefined();
        f.vendor.reachable = false;
        expect(f.route.blocked?.()).toBeTruthy();
        f.vendor.reachable = true;
        f.player.combat.inCombat = true;
        expect(f.route.blocked?.()).toBeTruthy();
        f.player.combat.inCombat = false;
        if (shop.quest) {
            f.journal[shop.quest] = 'in-progress';
            expect(f.route.blocked?.()).toBeTruthy();
            f.journal[shop.quest] = 'complete';
        }
        if (shop.fishing) {
            f.state.fishing--;
            expect(f.route.blocked?.()).toContain('Fishing');
            f.state.fishing++;
        }
        if (inputs[shop.itemId]) {
            f.state.cooking = 0;
            expect(f.route.blocked?.()).toContain('Cooking');
            f.state.cooking = 99;
        }
        await f.route.work();
        expect(f.pack).toEqual([2149, 1265, inputs[shop.itemId] ?? shop.itemId]);
        expect(f.state.money).toBe(495);
        expect(f.stock.count).toBe(1);
        expect(f.state.open).toBe(false);
        expect(f.calls).toEqual(['open-' + shop.npcId, 'buy-' + shop.itemId + '-1',
            ...(['etc', 'misc'].includes(shop.key) ? ['return'] : []),
            ...(inputs[shop.itemId] ? ['cook-' + shop.itemId] : [])]);
    });
}

test('a same-name fishmonger on the wrong island cannot satisfy the requirement', () => {
    const shop = rawFoodShops.find(s => s.key === 'etc')!;
    const f = fixture(shop);
    f.vendor.id = 1393;
    expect(localFoodBlocker(f.ctx, shop)).toBeTruthy();
});

test('an unconfirmed landing cannot advance to a cooking range', async () => {
    const f = fixture(rawFoodShops.find(s => s.key === 'misc')!);
    f.state.landing = false;
    await expect(f.route.work()).rejects.toThrow('Missing landing');
    expect(f.calls.some(c => c.startsWith('cook-'))).toBe(false);
});

test('keep Shilo cart and return ship fares even if buying the last available fish', async () => {
    const f = fixture(rawFoodShops.find(s => s.key === 'shilo')!);
    f.state.money = 44;
    await expect(f.route.work()).rejects.toThrow('Budget');
    expect(f.state.money).toBe(44);
    f.state.money++;
    await f.route.work();
    expect(f.state.money).toBe(40);
});

test('Bolkoy is upstairs and fills only the observed deficit', async () => {
    const shop = cookedFoodShops.find(s => s.npcId === 471)!;
    const f = fixture(shop);
    f.player.level = 0;
    expect(f.route.blocked?.()).toBeTruthy();
    f.player.level = 1;
    await buyLocalFood(f.ctx, shop, () => 2);
    expect(f.pack).toEqual([2149, 1265, 2142, 2142]);
    expect(f.state.money).toBe(490);
});

for (const fault of ['sold out', 'moved', 'wrong item', 'no effect', 'wrong price', 'stale']) {
    test('reject a local cooking purchase with ' + fault, async () => {
        const f = fixture(rawFoodShops[0]!);
        if (fault === 'sold out') f.stock.count = 0;
        if (fault === 'moved') f.state.lostTarget = true;
        if (fault === 'wrong item') f.state.wrongItem = true;
        if (fault === 'no effect') f.state.noOp = true;
        if (fault === 'wrong price') f.state.fee = 7;
        if (fault === 'stale') f.state.stale = true;
        await expect(f.route.work()).rejects.toThrow();
        expect(f.calls.some(c => c.startsWith('cook-'))).toBe(false);
        expect(f.state.open).toBe(false);
    });
}
