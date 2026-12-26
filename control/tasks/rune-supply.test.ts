import { expect, spyOn, test } from 'bun:test';
import { itemCount, resolveItemRequirements, shopRunes, supportsQuestKit, type ItemRequirement } from '../../sdk/item-requirements';
import * as coinSupply from './coin-supply';
import { advanceItemRequirements } from './item-providers';
import { routeActions } from './quests/route-actions';
import type { QuestContext } from './quests/shared';

const reserve = [292, 294, 295, 296, 385];
const kit = [{ id: 954, name: 'Rope', count: 1 },
    ...[556, 557, 555].map(id => ({ id, name: shopRunes.get(id)!.name, count: 6, stackable: true }))];
const need = (itemId: number, quantity = 6): ItemRequirement => ({ itemId, quantity, location: 'inventory' });
const earth = 557;

function fixture() {
    const inventory = [...reserve, 954].map((id, slot) => ({ id, slot, count: 1, name: String(id) }));
    const bank = { isOpen: false, items: [
        { id: 995, name: 'Coins', count: 500 },
        ...kit.slice(1).map(({ id, name }) => ({ id, name, count: id === earth ? 4 : 100 })),
    ] };
    const player = { worldX: 2586, worldZ: 3418, level: 0, hp: 99, lifeId: 1, isDead: false };
    const stock = () => [...shopRunes].map(([id, rune]) => ({ id, name: rune.name, count: 1000, buyPrice: rune.cost }));
    const betty = stock(), aubury = stock();
    const shop = { isOpen: false, shopItems: betty };
    const visits: string[] = [], orders: number[][] = [], withdrawals: number[][] = [];
    const state = () => ({ inGame: true, player, inventory, bank, equipment: [], shop });
    const add = (item: { id: number; name: string }, count: number) => {
        const held = inventory.find(i => i.id === item.id);
        if (held) held.count += count;
        else inventory.push({ ...item, count, slot: inventory.length });
    };
    const ok = { success: true };
    const ctx = {
        sdk: { getState: state, getStateAge: () => 0, getInventory: () => inventory, getEquipment: () => [],
            getBankItems: () => bank.items, isBankOpen: () => bank.isOpen },
        bot: {
            openBank: async () => { bank.isOpen = true; return ok; },
            closeBank: async () => { bank.isOpen = false; return ok; },
            depositItem: async (item: typeof inventory[number], amount: number) => {
                expect(amount).toBe(-1);
                bank.items.find(i => i.id === item.id)!.count += item.count;
                inventory.splice(inventory.indexOf(item), 1);
                return ok;
            },
            withdrawItem: async (item: typeof bank.items[number], quantity: number, opts: { asNote: boolean }) => {
                expect(opts.asNote).toBe(false);
                withdrawals.push([item.id, quantity]);
                item.count -= quantity;
                add(item, quantity);
                return ok;
            },
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                expect(bank.isOpen || shop.isOpen).toBe(false);
                Object.assign(player, { worldX: x, worldZ: z });
                return ok;
            },
            openShop: async (npc: RegExp) => {
                const vendor = ['Betty', 'Aubury'].find(name => npc.test(name))!;
                visits.push(vendor);
                shop.shopItems = vendor === 'Betty' ? betty : aubury;
                shop.isOpen = true;
                return ok;
            },
            closeShop: async () => { shop.isOpen = false; return ok; },
            buyFromShop: async (item: typeof betty[number], n: number) => {
                orders.push([item.id, n]);
                inventory.find(i => i.id === 995)!.count -= n * item.buyPrice;
                item.count -= n;
                add(item, n);
                return ok;
            },
        },
    } as unknown as QuestContext;
    const prepare = () => routeActions(ctx).kit(kit, reserve, 7);
    return { ctx, bank, inventory, betty, aubury, player, visits, orders, withdrawals, prepare, add };
}

test('Waterfall crossing buys only A Nomad’s two missing Earth runes and keeps the rest of the pack', async () => {
    const f = fixture();
    await f.prepare();
    expect(f.withdrawals).toEqual([[556, 6], [557, 4], [555, 6], [995, 8]]);
    expect(f.orders).toEqual([[557, 2]]);
    expect(f.visits).toEqual(['Betty']);
    for (const id of [...reserve, 954]) expect(itemCount(f.inventory, id)).toBe(1);
    for (const { id } of kit.slice(1)) expect(itemCount(f.inventory, id)).toBe(6);
    expect(f.bank.isOpen).toBe(false);
    await f.prepare();
    expect(f.orders).toHaveLength(1);
});

test('all common magic shop runes use the pack-preserving provider, with Law excluded', () => {
    for (const id of [554, 555, 556, 557, 558, 559, 560, 562]) {
        expect(supportsQuestKit(id)).toBe(true);
        const snapshot = { inventory: [], bank: { isOpen: true, items: [] } };
        expect(resolveItemRequirements([need(id)], snapshot)).toMatchObject({ provider: 'rune' });
    }
    expect(supportsQuestKit(563)).toBe(false);
});

test('inspect unknown rune balances and draw down partial stock first', async () => {
    const f = fixture();
    expect(await advanceItemRequirements(f.ctx, [need(earth)])).toBe('inspect-bank');
    f.bank.isOpen = true;
    await advanceItemRequirements(f.ctx, [need(earth)]);
    expect(f.withdrawals).toEqual([[557, 4]]);
    expect(f.visits).toEqual([]);
    expect(resolveItemRequirements([need(earth)], f.ctx.sdk.getState()!)).toMatchObject({
        provider: 'rune', deficits: [{ carried: 4, missing: 2, banked: 0 }],
    });
});

test('a fully banked kit never visits a merchant', async () => {
    const f = fixture();
    f.bank.items.find(i => i.id === earth)!.count = 6;
    await f.prepare();
    expect(f.visits).toEqual([]);
    expect(f.withdrawals).toEqual([[556, 6], [557, 6], [555, 6]]);
});

test('multiple shortages share a funded basket and reserve parent coins', async () => {
    const f = fixture();
    f.bank.isOpen = true;
    await advanceItemRequirements(f.ctx, [need(554), need(558)], { reserveCoins: 10 });
    expect(f.withdrawals).toEqual([[995, 52]]);
    expect(f.orders).toEqual([[554, 6], [558, 6]]);
    expect(itemCount(f.inventory, 995)).toBe(10);
});

test.each([0, 1])('partial or unavailable stock of %i sends just the balance to Aubury', async available => {
    const f = fixture();
    f.betty.find(i => i.id === earth)!.count = available;
    await f.prepare();
    expect(f.visits.at(-1)).toBe('Aubury');
    expect(f.orders.at(-1)).toEqual([557, 2 - available]);
    expect(itemCount(f.inventory, earth)).toBe(6);
});

test('empty coin bank earns the live quote through shared funding without consuming food', async () => {
    const f = fixture();
    f.bank.items.shift();
    f.betty.find(i => i.id === earth)!.buyPrice = 5;
    const earn = spyOn(coinSupply, 'ensureCoins').mockImplementation(async (_ctx, target, _bank, _spots, options) => {
        expect(options?.protectFood).toBe(true);
        expect(target).toBe(10);
        f.add({ id: 995, name: 'Coins' }, target);
    });
    try {
        await f.prepare();
        expect(earn).toHaveBeenCalledTimes(1);
        expect(f.orders).toEqual([[557, 2]]);
    } finally {
        earn.mockRestore();
    }
});

test('depleted merchants name the shortage, and retries credit any partial gains', async () => {
    const f = fixture();
    f.betty.find(i => i.id === earth)!.count = 1;
    f.aubury.length = 0;
    await expect(f.prepare()).rejects.toThrow(/1 × Earth rune.*betty.*aubury/);
    f.betty.find(i => i.id === earth)!.count = 20;
    await f.prepare();
    expect(f.orders).toEqual([[557, 1], [557, 1]]);
});

test('shop acknowledgement without an observed rune gain cannot satisfy the kit', async () => {
    const f = fixture();
    Object.assign(f.ctx.bot, { buyFromShop: async () => ({ success: true }) });
    await expect(f.prepare()).rejects.toThrow('No purchase effect');
    expect(f.visits).toEqual(['Betty']);
});

test('Betty at 383 earth runes needs 48 coins despite the displayed 4 gp quote', async () => {
    const f = fixture();
    const row = f.betty.find(i => i.id === earth)!;
    Object.assign(row, { count: 383, baseCost: 4 });
    Object.assign(f.ctx.sdk.getState()!.shop, { shopConfig: { sellMultiplier: 1000, haggle: 10 } });
    const purchases: number[] = [];
    Object.assign(f.ctx.bot, { buyFromShop: async (item: typeof row, n: number) => {
        const coins = f.inventory.find(i => i.id === 995)!;
        expect(coins.count).toBe(48);
        purchases.push(n);
        coins.count -= 24 * n;
        f.add(item, n);
        return { success: true };
    } });
    await f.prepare();
    expect(f.withdrawals.filter(([id]) => id === 995)).toEqual([[995, 8], [995, 40]]);
    expect(purchases).toEqual([2]);
    expect(itemCount(f.inventory, earth)).toBe(6);
    for (const id of reserve) expect(itemCount(f.inventory, id)).toBe(1);
});
