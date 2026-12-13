import { expect, test } from 'bun:test';
import type { ScriptContext } from '../../sdk/runner';
import { ensureFood, mealCount, mealItems } from './food';
import { merlinsLoadoutReady, prepareMerlinsCrystal } from './quests/merlins-crystal-supplies';
import { questFood } from './quests/quest-combat';

const row = (id: number, count: number, buyPrice: number) => ({ id, count, buyPrice });
function fixture(meals: number[] = []) {
    const kit = [2309, 590, 28, 1925, ...meals];
    const shops = new Map([
        ['Baker', [row(1891, 3, 50)]],
        ['Aemad', [row(2142, 2, 5)]],
        ['Kortan', [row(2142, 2, 5)]],
    ]);
    const player = { lifeId: 1, hp: 70, maxHp: 70, worldX: 2654, worldZ: 3311, level: 0, combat: { inCombat: false } };
    const bought: [string, number][] = [];
    const inventory = () => [...kit.map((id, slot) => ({ id, slot, count: 1, name: mealItems.find(m => m.id === id)?.name ?? '' })),
        { id: 995, slot: kit.length, name: 'Coins', count: data.coins }];
    const data = { shop: '', coins: 500, maxFill: 3, tick: 0, age: 0, onBuy: () => {}, waits: 0 };
    const state = () => ({ inGame: true, tick: data.tick, player, inventory: inventory(),
        shop: { isOpen: !!data.shop, shopItems: shops.get(data.shop) ?? [] } });
    const ok = { success: true };
    const ctx = {
        sdk: {
            getState: state, getInventory: inventory, getStateAge: () => data.age, getSkill: () => ({ level: 1 }),
            getEquipment: () => [{ id: 1430, slot: 3 }], isBankOpen: () => true, getBankItems: () => [],
            waitForTicks: async (n: number) => {
                if (n === 10 && ++data.waits === 1) shops.set('Baker', [row(1891, 1, 50)]);
                if (data.waits > 1) throw new Error('Repeated wait after restock');
                data.tick += n;
                return state();
            },
        },
        bot: {
            travelTo: async () => ok, closeBank: async () => ok,
            openShop: async (npc: RegExp) => {
                data.shop = [...shops.keys()].find(name => npc.test(name)) ?? '';
                return ok;
            },
            buyFromShop: async (item: ReturnType<typeof row>, quantity: number) => {
                bought.push([data.shop, quantity]);
                data.onBuy();
                const n = Math.min(item.count, data.maxFill, quantity);
                data.coins -= n * item.buyPrice;
                item.count -= n;
                for (let i = 0; i < n; i++) kit.push(item.id);
                return ok;
            },
            closeShop: async () => { data.shop = ''; return ok; },
        },
    } as unknown as ScriptContext;
    return { ctx, data, shops, kit, bought, player };
}

test('all supported whole meals and portions match the fight vocabulary and reserve bread', () => {
    for (const item of mealItems) expect(questFood.test(item.name)).toBe(true);
    expect(mealCount([2309, 1901, 2138, 1893, 1895].map(id => ({ id, count: 1 })))).toBe(2);
    expect(merlinsLoadoutReady(fixture([1893, 1895]).ctx)).toBe(false);
    expect(merlinsLoadoutReady(fixture([1893, 1895, 2140]).ctx)).toBe(true);
});

for (const [fault, rows] of [
    ['missing row', []], ['empty row', [row(1891, 0, 50)]], ['invalid price', [row(1891, 1, NaN)]],
    ['unaffordable', [row(1891, 1, 501)]], ['wrong item', [row(2309, 1, 12)]],
] as const) {
    test('preparation switches on Baker ' + fault + ' and replenishes only the lost meal', async () => {
        const f = fixture([1893, 1895]);
        f.shops.set('Baker', [...rows]);
        await prepareMerlinsCrystal(f.ctx);
        expect(f.bought).toEqual([['Aemad', 1]]);
        expect(f.kit.filter(id => id === 2309)).toHaveLength(1);
        expect(merlinsLoadoutReady(f.ctx)).toBe(true);
        expect(f.data.shop).toBe('');
    });
}

for (const limited of [true, false]) {
    test('replan after ' + (limited ? 'one visible cake' : 'a short acknowledged purchase'), async () => {
        const f = fixture();
        if (limited) f.shops.set('Baker', [row(1891, 1, 50)]);
        else f.data.onBuy = () => { f.data.maxFill = f.data.shop === 'Baker' ? 1 : 2; };
        const result = await ensureFood(f.ctx);
        expect(result).toEqual({ source: 'aemad', coinsSpent: 60 });
        expect(f.bought).toEqual([['Baker', limited ? 1 : 3], ['Aemad', 2]]);
        expect(merlinsLoadoutReady(f.ctx)).toBe(true);
    });
}

test('a changed life prevents the next provider dispatch even if the shop acknowledged a sale', async () => {
    const f = fixture();
    f.data.onBuy = () => { f.player.lifeId++; };
    await expect(ensureFood(f.ctx)).rejects.toThrow('fresh');
    expect(f.bought).toEqual([['Baker', 3]]);
});

test('a stale inventory is never accepted as a full meal supply', async () => {
    const f = fixture([379, 379, 379]);
    f.data.age = 11000;
    await expect(ensureFood(f.ctx)).rejects.toThrow('fresh');
    expect(f.bought).toEqual([]);
});

test('an observation gap after a paid meal waits for an advancing frame and counts the existing purchase', async () => {
    const f = fixture([379, 379]);
    const buy = f.ctx.bot.buyFromShop.bind(f.ctx.bot);
    f.ctx.bot.buyFromShop = async (...args) => {
        await buy(...args);
        f.data.age = 11_001;
        throw new Error('waitForCondition timed out');
    };
    let released = false;
    f.ctx.sdk.onStateUpdate = listener => {
        queueMicrotask(() => {
            f.data.age = 0;
            listener(f.ctx.sdk.getState()!);
            expect(released).toBe(false);
            expect(f.bought).toEqual([['Baker', 1]]);
            f.data.tick++;
            listener(f.ctx.sdk.getState()!);
        });
        return () => { released = true; };
    };
    const unavailable = new Map([['bank', 'Empty bank at entry']]);
    expect(await ensureFood(f.ctx, 3, { unavailable })).toEqual({ source: 'baker', coinsSpent: 50 });
    expect(f.bought).toEqual([['Baker', 1]]);
    expect(f.data.coins).toBe(450);
    expect(released).toBe(true);
});

for (const [source, x, z] of [['ground-meat', 3077, 3441], ['ground-meat-east', 3080, 3443]] as const) {
    test(source + ' picks up only the exact meat on a blocked table tile', async () => {
        const f = fixture([1893, 1895]);
        const meat = { id: 2142, x, z, reachable: false };
        const picked: unknown[] = [];
        Object.assign(f.ctx.sdk, { scanGroundItems: async () => [{ ...meat, x: x + 1 }, { ...meat, id: 2132 }, meat] });
        Object.assign(f.ctx.bot, { pickupItem: async (item: typeof meat) => {
            picked.push(item);
            f.kit.push(item.id);
            return { success: true };
        } });
        const earlier = ['bank', 'baker', 'bakery-stall', 'aemad', 'kortan'];
        if (source === 'ground-meat-east') earlier.push('ground-meat');
        const unavailable = new Map(earlier.map(id => [id, 'Isolate table pickup']));
        expect(await ensureFood(f.ctx, 3, { unavailable })).toEqual({ source, coinsSpent: 0 });
        expect(picked).toEqual([meat]);
        expect(merlinsLoadoutReady(f.ctx)).toBe(true);
        expect(f.kit.filter(id => id === 2309)).toHaveLength(1);
    });
}

test('a bank top-up before the Baker purchase does not offset the purchase cost', async () => {
    const f = fixture([1893, 1895]);
    f.data.coins = 5;
    Object.assign(f.ctx.sdk, {
        countInventoryItems: () => f.data.coins,
        getBankItems: () => [{ id: 995, name: 'Coins', count: 50 }],
    });
    Object.assign(f.ctx.bot, { withdrawItem: async (_item: unknown, amount: number) => {
        f.data.coins += amount;
        return { success: true };
    } });
    const unavailable = new Map([['bank', 'No banked meals']]);
    expect(await ensureFood(f.ctx, 3, { unavailable })).toEqual({ source: 'baker', coinsSpent: 50 });
    expect(f.data.coins).toBe(5);
    expect(merlinsLoadoutReady(f.ctx)).toBe(true);
});
