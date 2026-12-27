import { expect, test } from 'bun:test';
import type { InventoryItem } from '../../sdk/types';
import { createSupplyResolver } from './supply-requirements';
import type { QuestContext } from './quests/shared';

const item = (id: number, name: string, slot: number, count = 1): InventoryItem =>
    ({ id, name, slot, count, optionsWithIndex: [{ opIndex: 1, text: slot === 3 ? 'Wield' : 'Wear' }] });

function fixture(attack = 99, money = 0) {
    const coins = item(995, 'Coins', 0, money);
    const inventory = [coins, item(1844, 'Slave shirt', 1), item(333, 'Trout', 2)];
    const equipment = [item(3105, 'Climbing boots', 10)];
    const stock = [{ id: 1424, name: 'Steel mace', count: 4, buyPrice: 225 },
        { id: 1420, name: 'Iron mace', count: 4, buyPrice: 63 },
        { id: 1101, name: 'Iron chainbody', count: 2, buyPrice: 210 },
        { id: 1905, name: 'Asgarnian ale', count: 12, buyPrice: 2 }];
    const shop = { isOpen: false, shopItems: stock };
    const state = { inGame: true, inventory, equipment, shop, player: { hp: 99, lifeId: 1, level: 0 } };
    const ok = { success: true };
    const requests: number[] = [];
    const bought: number[] = [];
    const ctx = {
        sdk: {
            getState: () => state, getStateAge: () => 0,
            getEquipment: () => equipment, getInventory: () => inventory,
            getSkill: (name: string) => ({ baseLevel: name === 'Attack' ? attack : 99 }),
        },
        bot: {
            travelTo: async () => ok,
            openShop: async () => { shop.isOpen = true; return ok; },
            closeShop: async () => { shop.isOpen = false; return ok; },
            buyFromShop: async (row: typeof stock[number]) => {
                bought.push(row.id);
                coins.count -= row.buyPrice;
                inventory.push(item(row.id, row.name, row.id === 1101 ? 4 : 3));
                return ok;
            },
            equipItem: async (entry: InventoryItem) => {
                inventory.splice(inventory.indexOf(entry), 1);
                equipment.push(entry);
                return ok;
            },
        },
    } as unknown as QuestContext;
    const resolver = createSupplyResolver(ctx, {
        withdraw: false, funding: { reserveCoins: 12, fund: async amount => {
            expect(shop.isOpen).toBeFalse();
            requests.push(amount);
            coins.count = amount;
        } },
    });
    return { ctx, resolver, inventory, equipment, bought, stock, requests, coins };
}

test('an empty melee kit funds weapon and body from live quotes and protects boots, meals and coin reserve', async () => {
    const f = fixture();
    await f.resolver.ensureMeleeKit({ protectedSlots: [10], keep: /trout/i });
    expect(f.equipment.map(i => i.id)).toEqual([3105, 1424, 1101]);
    expect(f.requests).toEqual([237, 222]);
    expect(f.coins.count).toBe(12);
    expect(f.inventory.map(i => i.id)).toEqual([995, 1844, 333]);
    await f.resolver.ensureMeleeKit({ protectedSlots: [10] });
    expect(f.bought).toEqual([1424, 1101]);
});

test.each(['level','stock'])('weapon-only fallback preserves a carried disguise when steel is unavailable by %s', async cause => {
    const f = fixture(cause === 'level' ? 1 : 99);
    if (cause === 'stock') f.stock[0]!.count = 0;
    await f.resolver.ensureMeleeKit({ weaponOnly: true, keep: /slave/i });
    expect(f.equipment.map(i => i.id)).toEqual([3105, 1420]);
    expect(f.inventory.map(i => i.id)).toEqual([995, 1844, 333]);
    expect(f.requests).toEqual([75]);
});

test('the weapon provider refuses a paid but unequipped item as proof', async () => {
    const f = fixture();
    f.ctx.bot.equipItem = (async () => ({ success: true, message: 'No change' })) as typeof f.ctx.bot.equipItem;
    await expect(f.resolver.ensureMeleeKit({ weaponOnly: true })).rejects.toThrow(/Melee weapon unavailable/);
});

test('Burthorpe ale uses the actual quote and leaves the wager untouched', async () => {
    const f = fixture(1, 1);
    await f.resolver.ensureBurthorpeDrink(1905, { reserveCoins: 101 });
    await f.resolver.ensureBurthorpeDrink(1905);
    expect(f.bought).toEqual([1905]);
    expect(f.requests).toEqual([103]);
    expect(f.coins.count).toBe(101);
});

test('a missing boot at a cliff never invokes a shop or bank', async () => {
    const f = fixture();
    f.equipment.length = 0;
    await expect(f.resolver.ensureClimbingBoots({ carriedOnly: true })).rejects.toThrow(/Missing climbing boots/);
    expect(f.requests).toEqual([]);
    expect(f.bought).toEqual([]);
});

test.each([5, 20])('a higher-prayer weapon still respects Attack %s and reserved coins', async attack => {
    const f = fixture(attack);
    f.stock.push({ id: 1428, name: 'Mithril mace', count: 3, buyPrice: 585 });
    await f.resolver.ensureMeleeKit({ preferPrayerBonus: true });
    expect(f.bought).toEqual([attack === 20 ? 1428 : 1424, 1101]);
    expect(f.requests).toEqual([attack === 20 ? 597 : 237, 222]);
    expect(f.coins.count).toBe(12);
});
