import { expect, test } from 'bun:test';
import { mealItems } from './food';
import { ensureQuestMeals } from './quest-meals';
import type { QuestContext } from './quests/shared';

const names: Record<number, string> = {
    995: 'Coins', 1265: 'Bronze pickaxe', 1580: 'Ice gloves', 1583: 'Fire feather', 2148: 'Raw lava eel',
    2149: 'Lava eel', 2309: 'Bread', 2134: 'Raw rat meat', 2136: 'Raw bear meat', 97: 'Unfinished potion (test)',
};
const row = (id: number, slot: number) => ({
    id, slot, name: mealItems.find(i => i.id === id)?.name ?? names[id] ?? 'Clutter', count: id === 995 ? 500 : 1,
});
const kit = [1265, 1583, 2148, 2149, 2309, 97];
const options = { protectIds: [...kit, 1580], freeSlots: 1 };
const seven = [1893, 1895, 2142, 379, 329, 373, 333];
const earlier = ['bank', 'baker', 'bakery-stall', 'aemad', 'kortan', 'ground-meat', 'ground-meat-east',
    'brimhaven-361', 'brimhaven-379', 'brimhaven-373'];
const disable = (ids: string[]) => new Map(ids.map(id => [id, 'Isolate another route']));

function fixture(pack: number[], stock: number[] = []) {
    const ok = { success: true };
    const calls: string[] = [];
    const player = { lifeId: 1, isDead: false, worldX: 2904, worldZ: 3510, level: 0,
        hp: 70, maxHp: 70, combat: { inCombat: false } };
    const setup = { age: 0, cook: 1, tick: 1, burn: false, afterWithdraw: () => {}, max: 28 };
    const questJournal: Record<number, string> = {};
    const merchants = new Map<string, { id: number; count: number; buyPrice: number }[]>();
    const equipment = [1580];
    let shop = '';
    const inventory = () => pack.map(row);
    const state = () => ({ tick: setup.tick, inGame: true, player, inventory: inventory(),
        equipment: equipment.map(row), nearbyNpcs: [], questJournal,
        shop: { isOpen: !!shop, shopItems: merchants.get(shop) ?? [] } });
    const ctx = {
        sdk: {
            getState: state, getInventory: inventory, getEquipment: () => equipment.map(row),
            getStateAge: () => setup.age, getSkill: (name: string) => ({ level: name === 'Cooking' ? setup.cook : 1 }),
            isBankOpen: () => true, getBankItems: () => [...new Set(stock)].map(id => ({
                ...row(id, 0), count: stock.filter(i => i === id).length,
            })),
            waitForTicks: async (n: number) => {
                setup.tick += n;
                if (n === 10) throw new Error('Unexpected wait for restock');
                return state();
            },
            scanNearbyLocs: async () => [{ id: 2728, x: player.worldX, z: player.worldZ, level: 0 }],
        },
        bot: {
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                Object.assign(player, { worldX: x, worldZ: z });
                return ok;
            },
            closeBank: async () => ok,
            depositItem: async ({ slot }: { slot: number }) => {
                calls.push('deposit-' + pack[slot]);
                stock.push(...pack.splice(slot, 1));
                return ok;
            },
            withdrawItem: async ({ id }: { id: number }, n: number) => {
                calls.push('take-' + id + '-' + n);
                for (let i = 0; i < Math.min(setup.max, n); i++) pack.push(...stock.splice(stock.indexOf(id), 1));
                setup.afterWithdraw();
                return ok;
            },
            useItemOnLoc: async ({ id, slot }: { id: number; slot: number }) => {
                calls.push('cook-' + id);
                pack[slot] = setup.burn ? 2146 : 2142;
                setup.burn = false;
                return ok;
            },
            openShop: async (pattern: RegExp) => {
                shop = [...merchants.keys()].find(name => pattern.test(name)) ?? '';
                calls.push('visit-' + shop);
                return ok;
            },
            closeShop: async () => { shop = ''; return ok; },
            buyFromShop: async ({ id }: { id: number }, amount: number) => {
                calls.push('buy-' + id + '-' + amount);
                for (let i = 0; i < amount; i++) pack.push(id);
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, pack, stock, calls, equipment, setup, player, merchants, questJournal };
}

test('eight mixed meals exclude bread and both eels. Bank only clutter and leave a drop slot', async () => {
    const f = fixture([...Array(17).fill(42), ...kit, ...seven.slice(0, 5)], [379, 329, 329, 329, 2309, 2149]);
    const result = await ensureQuestMeals(f.ctx, 8, options);
    expect(result).toMatchObject({ carried: 8, freeSlots: 1, source: 'bank' });
    expect(f.calls).toEqual(['deposit-42', 'deposit-42', 'deposit-42', 'deposit-42', 'take-379-1', 'take-329-2']);
    expect(f.pack.slice(-14)).toEqual([...kit, ...seven.slice(0, 5), 379, 329, 329]);
    expect(f.stock.slice(0, 3)).toEqual([329, 2309, 2149]);
    expect((await ensureQuestMeals(f.ctx, 8, options)).source).toBe('inventory');
    expect(f.calls).toHaveLength(6);
});

test('leave room after a stocked start, and never free a slot by storing a protected quest item', async () => {
    const f = fixture([42, ...kit, ...Array(21).fill(379)]);
    await ensureQuestMeals(f.ctx, 8, options);
    expect(f.calls).toEqual(['deposit-42']);
    f.pack.push(2149);
    await ensureQuestMeals(f.ctx, 8, options);
    expect(f.calls).toEqual(['deposit-42', 'deposit-379']);
    const full = fixture([...Array(20).fill(2149), ...seven, 379]);
    await expect(ensureQuestMeals(full.ctx, 8, options)).rejects.toThrow('free inventory slots');
    expect(full.calls).toEqual([]);
});

test('reject impossible capacity and conflicting handoff requirements before spending', async () => {
    const f = fixture([...kit, ...seven]);
    await expect(ensureQuestMeals(f.ctx, 8, { freeSlots: 21 })).rejects.toThrow('free slot');
    await expect(ensureQuestMeals(f.ctx, 8, { protectIds: [379] })).rejects.toThrow('overlap');
    expect(f.calls).toEqual([]);
});

test('recount a short withdrawal before requesting the remaining meals from the Baker', async () => {
    const f = fixture([...kit, 995, ...seven.slice(0, 5)], [379, 379, 379]);
    f.setup.max = 1;
    f.merchants.set('Baker', [{ id: 1891, count: 3, buyPrice: 50 }]);
    expect((await ensureQuestMeals(f.ctx, 8, options)).carried).toBe(8);
    expect(f.calls).toEqual(['take-379-3', 'visit-Baker', 'buy-1891-2']);
});

for (const id of [2134, 2136]) {
    test('cook the carried or banked ' + id + ' only after earlier meal routes fail', async () => {
        const f = fixture([...kit, ...seven, ...(id === 2134 ? [id] : [])], id === 2134 ? [] : [id]);
        const result = await ensureQuestMeals(f.ctx, 8, { ...options, unavailable: disable(earlier) });
        expect(result.source).toBe('cook-' + id);
        expect(f.pack).toEqual([...kit, ...seven, 2142]);
        expect(f.calls).toEqual(id === 2134 ? ['cook-2134'] : ['take-2136-1', 'cook-2136']);
    });
}

test('burned rat meat falls back to bear meat without touching raw lava eel', async () => {
    const f = fixture([...kit, ...seven, 2134, 2136]);
    f.setup.burn = true;
    await ensureQuestMeals(f.ctx, 8, { ...options, unavailable: disable(earlier) });
    expect(f.calls).toEqual(['cook-2134', 'cook-2136']);
    expect(f.pack).toEqual([...kit, ...seven, 2146, 2142]);
});

test('a quest-reserved raw ingredient survives cooking another meal', async () => {
    const f = fixture([...kit, ...seven, 2134, 2136]);
    await ensureQuestMeals(f.ctx, 8, { ...options, protectIds: [...options.protectIds, 2134], unavailable: disable(earlier) });
    expect(f.calls).toEqual(['cook-2136']);
    expect(f.pack).toContain(2134);
});

for (const [name, key, gate, x, z] of [
    ['Jiminua', 'jiminua', 0, 2767, 3122], ['Obli', 'shilo', 7376, 2824, 2959],
    ['Sigmund the Merchant', 'rellekka', 10115, 2641, 3680], ['Chadwell', 'west-ardougne-2142', 7352, 2464, 3287],
] as const) {
    test('eligible alternate seller ' + name + ' supplies exactly the meal deficit', async () => {
        const f = fixture([...kit, ...seven, 995]);
        f.setup.cook = 0;
        Object.assign(f.player, { worldX: x, worldZ: z });
        if (gate) f.questJournal[gate] = 'complete';
        f.merchants.set(name, [{ id: 2142, count: 5, buyPrice: 5 }]);
        const result = await ensureQuestMeals(f.ctx, 8, { ...options, unavailable: disable([...earlier, ...(key === 'shilo' ? ['jiminua'] : [])]) });
        expect(result.source).toBe(key);
        expect(f.calls).toEqual(['visit-' + name, 'buy-2142-1']);
    });
}

test('a depleted meat row at Chadwell leaves the salmon row independently available', async () => {
    const f = fixture([...kit, ...seven, 995]);
    f.setup.cook = 0;
    f.questJournal[7352] = 'complete';
    f.merchants.set('Chadwell', [{ id: 2142, count: 0, buyPrice: 5 }, { id: 329, count: 1, buyPrice: 8 }]);
    const result = await ensureQuestMeals(f.ctx, 8, { ...options, unavailable: disable(earlier) });
    expect(result.source).toBe('west-ardougne-329');
    expect(f.calls).toEqual(['visit-Chadwell', 'visit-Chadwell', 'buy-329-1']);
});

test('skip locked stores even when the simulated shops have food', async () => {
    const f = fixture([...kit, ...seven, 995]);
    f.setup.cook = 0;
    f.merchants.set('Chadwell', [{ id: 2142, count: 2, buyPrice: 5 }]);
    await expect(ensureQuestMeals(f.ctx, 8, { ...options, unavailable: disable(earlier) })).rejects.toThrow('No eligible meal');
    expect(f.calls).toEqual([]);
});

test('stale entry, changed life or lost gear cannot prove a ready loadout', async () => {
    for (const fault of ['stale', 'death', 'loss', 'unequip']) {
        const f = fixture([...kit, ...seven], [379]);
        if (fault === 'stale') f.setup.age = 11_000;
        f.setup.afterWithdraw = () => {
            if (fault === 'death') f.player.lifeId++;
            if (fault === 'loss') f.pack.splice(f.pack.indexOf(2149), 1);
            if (fault === 'unequip') f.equipment.pop();
        };
        await expect(ensureQuestMeals(f.ctx, 8, options)).rejects.toThrow(
            fault === 'stale' || fault === 'death' ? 'fresh' : 'protected quest item');
        expect(f.calls).toEqual(fault === 'stale' ? [] : ['take-379-1']);
    }
});
