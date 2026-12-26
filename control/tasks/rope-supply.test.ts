import { expect, spyOn, test } from 'bun:test';
import { resolveItemRequirements, type ItemRequirement } from '../../sdk/item-requirements';
import * as coinSupply from './coin-supply';
import { advanceItemRequirements } from './item-providers';
import { routeActions } from './quests/route-actions';
import type { QuestContext } from './quests/shared';

const rope = { id: 954, name: 'Rope', count: 1 };
const need = (quantity: number): ItemRequirement => ({ itemId: rope.id, quantity, location: 'inventory' });

function fixture() {
    const inventory = [{ id: 294, count: 1, name: 'Glarial’s pebble', slot: 0 }];
    const bank = { isOpen: false, items: [{ id: 995, count: 200, name: 'Coins' }] };
    const player = { worldX: 2655, worldZ: 3283, level: 0, hp: 99, lifeId: 1, isDead: false };
    const shops = new Map([['2613,3295', 20], ['2803,3430', 2], ['2641,3171', 30]]);
    const visits: string[] = [], orders: number[] = [], withdrawals: [number, number][] = [];
    const location = () => [player.worldX, player.worldZ].join(',');
    const row = () => ({ id: 954, count: shops.get(location()) ?? 0, buyPrice: 20 });
    let open = false;
    const state = () => ({ inGame: true, player, inventory, bank, equipment: [], shop: { isOpen: open, shopItems: [row()] } });
    const ok = { success: true };
    const ctx = {
        sdk: { getState: state, getStateAge: () => 0, getInventory: () => inventory, getEquipment: () => [],
            getBankItems: () => bank.items, isBankOpen: () => bank.isOpen },
        bot: {
            openBank: async () => { bank.isOpen = true; return ok; },
            closeBank: async () => { bank.isOpen = false; return ok; },
            withdrawItem: async (item: typeof bank.items[number], quantity: number, opts: { asNote: boolean }) => {
                expect(opts.asNote).toBe(false);
                withdrawals.push([item.id, quantity]);
                item.count -= quantity;
                const coins = item.id === 995 && inventory.find(i => i.id === 995);
                if (coins) coins.count += quantity;
                else inventory.push({ ...item, count: quantity, slot: inventory.length });
                return ok;
            },
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                expect(bank.isOpen).toBe(false);
                Object.assign(player, { worldX: x, worldZ: z });
                visits.push(location());
                return ok;
            },
            openShop: async () => { open = true; return ok; },
            closeShop: async () => { open = false; return ok; },
            buyFromShop: async (item: ReturnType<typeof row>, n: number) => {
                orders.push(n);
                inventory.find(entry => entry.id === 995)!.count -= n * item.buyPrice;
                shops.set(location(), item.count - n);
                for (let j = 0; j < n; j++) inventory.push({ ...rope, slot: inventory.length });
                return ok;
            },
        },
    } as unknown as QuestContext;
    const kit = (count: number) => routeActions(ctx).kit([{ ...rope, count }], [294], 7, true);
    return { ctx, bank, inventory, player, shops, visits, orders, withdrawals, kit };
}

test('Waterfall opening kit continues after the empty rope bank that stopped A Nomad', async () => {
    const f = fixture();
    f.inventory.length = 0;
    await f.kit(1);
    expect(f.withdrawals).toEqual([[995, 20]]);
    expect(f.orders).toEqual([1]);
    expect(f.inventory.filter(i => i.id === 954)).toHaveLength(1);
    expect(f.bank.isOpen).toBe(false);
});

test('Dig Site credits one banked rope, funds only one, and uses another merchant after zero stock', async () => {
    const f = fixture();
    f.bank.items.push({ ...rope });
    f.shops.set('2613,3295', 0);
    await f.kit(2);
    expect(f.withdrawals).toEqual([[954, 1], [995, 20]]);
    expect(f.orders).toEqual([1]);
    expect(new Set(f.visits).size).toBe(2);
    expect(f.inventory.map(i => i.id)).toContain(294);
    expect(f.inventory.filter(i => i.id === 954)).toHaveLength(2);
});

test('satisfied inventory and bank claims require no merchant or coin funding', async () => {
    const f = fixture();
    f.inventory.push({ ...rope, slot: 1 });
    await f.kit(1);
    expect(f.withdrawals).toEqual([]);
    f.bank.items.push({ ...rope });
    await f.kit(2);
    expect(f.withdrawals).toEqual([[954, 1]]);
    expect(f.visits).toEqual([]);
});

test('the SDK inspects unknown rope stock and transfers partial inventory claims before buying', async () => {
    const f = fixture();
    f.bank.items.push({ ...rope });
    expect(await advanceItemRequirements(f.ctx, [need(2)])).toBe('inspect-bank');
    f.bank.isOpen = true;
    expect(await advanceItemRequirements(f.ctx, [need(2)])).toBe('recheck');
    expect(f.withdrawals).toEqual([[954, 1]]);
    expect(resolveItemRequirements([need(2)], f.ctx.sdk.getState()!)).toMatchObject({
        provider: 'rope', deficits: [{ carried: 1, banked: 0, missing: 1 }],
    });
});

test('exhausted rope sources name the shortage and can be reconsidered on resume', async () => {
    const f = fixture();
    f.shops.clear();
    await expect(f.kit(1)).rejects.toThrow(/1 × Rope.*ardougne.*khazard.*arhein/);
    expect(f.visits).toHaveLength(3);
    expect(f.withdrawals).toEqual([]);
    f.shops.set('2803,3430', 1);
    await f.kit(1);
    expect(f.orders).toEqual([1]);
});

test('a partial shop purchase credits the first rope and requests just one from the fallback', async () => {
    const f = fixture();
    f.shops.set('2613,3295', 1);
    await f.kit(2);
    expect(f.orders).toEqual([1, 1]);
    expect(f.withdrawals).toEqual([[995, 20], [995, 20]]);
});

test('a shop acknowledgement with no item gain never satisfies the parent kit', async () => {
    const f = fixture();
    Object.assign(f.ctx.bot, { buyFromShop: async () => ({ success: true }) });
    await expect(f.kit(1)).rejects.toThrow('No purchase effect');
    expect(f.withdrawals).toEqual([[995, 20]]);
});

test('purchase funding keeps the parent’s reserved coins intact', async () => {
    const f = fixture();
    f.inventory.push({ id: 995, name: 'Coins', count: 10, slot: 1 });
    f.bank.isOpen = true;
    await advanceItemRequirements(f.ctx, [need(1)], { reserveCoins: 10 });
    expect(f.inventory.find(i => i.id === 995)?.count).toBe(10);
    expect(f.orders).toEqual([1]);
});

test('an empty coin bank funds the quoted price without consuming quest food', async () => {
    const f = fixture();
    f.bank.items.length = 0;
    f.inventory.push({ id: 385, name: 'Shark', count: 1, slot: 1 });
    const earn = spyOn(coinSupply, 'ensureCoins').mockImplementation(async (_ctx, target, _bank, _spots, options) => {
        expect(options?.protectFood).toBe(true);
        expect(target).toBe(20);
        f.inventory.push({ id: 995, name: 'Coins', count: target, slot: 2 });
    });
    try {
        await routeActions(f.ctx).kit([rope], [294, 385], 7, true);
        expect(earn).toHaveBeenCalledTimes(1);
        expect(f.inventory.map(i => i.id)).toContain(385);
        expect(f.orders).toEqual([1]);
    } finally {
        earn.mockRestore();
    }
});

test('quest kits do not dispatch providers without protected inventory support', async () => {
    const f = fixture();
    await expect(routeActions(f.ctx).kit([{ id: 2349, name: 'Bronze bar', count: 1 }], [294], 1))
        .rejects.toThrow('Missing quest supplies in the backpack and bank: 1 × Bronze bar.');
    expect(f.visits).toEqual([]);
    expect(f.withdrawals).toEqual([]);
});
