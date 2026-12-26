import { expect, test } from 'bun:test';
import { buyShopSupply } from './shop-supply';
import type { QuestContext } from './quests/shared';

const arrow = { id: 882, name: 'Bronze arrow', count: 400, buyPrice: 2 };
const merchant = { id: 'hickton', npc: /^Hickton$/i, tile: [2822, 3442] as const, itemId: arrow.id, stackable: true };
const ok = { success: true, message: 'ok' };

function fixture(items: number, arrows = 0) {
    const data = { shopOpen: false, coins: 250, arrows, items, age: 0, lifeId: 1, shortFill: false };
    const rows = [{ ...arrow }];
    const buys: number[] = [];
    const state = () => ({
        inGame: true, player: { lifeId: data.lifeId, worldX: 2822, worldZ: 3442 }, tick: 1,
        inventory: [
            ...Array.from({ length: data.items }, () => ({ id: 590, count: 1 })),
            ...(data.coins ? [{ id: 995, count: data.coins }] : []),
            ...(data.arrows ? [{ id: arrow.id, count: data.arrows }] : []),
        ],
        shop: { isOpen: data.shopOpen, shopItems: rows },
    });
    const ctx = {
        sdk: { getState: state, getStateAge: () => data.age },
        bot: {
            travelTo: async () => ok,
            openShop: async () => { data.shopOpen = true; return ok; },
            closeShop: async () => { data.shopOpen = false; return ok; },
            buyFromShop: async (row: typeof arrow, quantity: number) => {
                buys.push(quantity);
                const filled = data.shortFill ? Math.min(quantity, 3) : quantity;
                data.coins -= filled * row.buyPrice;
                data.arrows += filled;
                return { success: filled === quantity, message: 'Bought ' + filled };
            },
        },
    } as unknown as QuestContext;
    return { ctx, data, rows, buys };
}

test('buys to an existing arrow stack with zero free backpack slots', async () => {
    const { ctx, data, buys } = fixture(26, 4);
    const receipt = await buyShopSupply(ctx, merchant, () => 100 - data.arrows);
    expect(receipt).toMatchObject({ quantity: 96, acquired: 96, coinsSpent: 192 });
    expect(buys).toEqual([96]);
    expect(data.arrows).toBe(100);
    expect(data.shopOpen).toBe(false);
});

test('needs one slot for a new stack and one slot per unstackable item', async () => {
    const full = fixture(27);
    await expect(buyShopSupply(full.ctx, merchant, () => 100)).rejects.toMatchObject({ reason: 'no-space' });
    expect(full.buys).toEqual([]);
    expect(full.data.shopOpen).toBe(false);

    const stack = fixture(26);
    expect((await buyShopSupply(stack.ctx, merchant, () => 100)).quantity).toBe(100);
    const unstacked = fixture(26);
    expect((await buyShopSupply(unstacked.ctx, { ...merchant, stackable: false }, () => 100)).quantity).toBe(1);
});

test('constrains purchase by quoted budget and returns observed partial fills', async () => {
    const { ctx, data, buys } = fixture(8);
    data.shortFill = true;
    const receipt = await buyShopSupply(ctx, merchant, () => 100 - data.arrows, { budget: 25 });
    expect(receipt).toMatchObject({ requested: 100, quantity: 12, acquired: 3, coinsSpent: 6, price: 2 });
    expect(data.shopOpen).toBe(false);
    expect(buys).toEqual([12]);
});

test('distinguishes an absent shop row, zero stock, and a quote over the limit before funding', async () => {
    for (const reason of ['missing-row', 'zero-stock', 'price-limit']) {
        const { ctx, data, rows, buys } = fixture(8);
        data.coins = 1;
        if (reason === 'missing-row') rows.length = 0;
        else if (reason === 'zero-stock') rows[0]!.count = 0;
        else rows[0]!.buyPrice = 5;
        const fund = async () => { throw new Error('Should not fund the rejected shop quote'); };
        await expect(buyShopSupply(ctx, merchant, () => 30, { maxUnitPrice: 3, fund })).rejects.toMatchObject({ reason });
        expect(buys).toEqual([]);
        expect(data.shopOpen).toBe(false);
    }
});

test('a purchase funds the current quote plus the parent reserve and leaves that reserve intact', async () => {
    const { ctx, data, buys } = fixture(8);
    data.coins = 3;
    const targets: number[] = [];
    const receipt = await buyShopSupply(ctx, merchant, () => 1, {
        reserveCoins: 2, fund: async target => {
            expect(data.shopOpen).toBe(false);
            targets.push(target);
            data.coins = target;
        },
    });
    expect(targets).toEqual([4]);
    expect(buys).toEqual([1]);
    expect([receipt.coinsSpent, data.coins]).toEqual([2, 2]);
    await expect(buyShopSupply(ctx, merchant, () => 1, { reserveCoins: -1 })).rejects.toThrow('Invalid shop coin reserve');
});

for (const first of ['coins', 'items']) {
    test('a delayed shop receipt with ' + first + ' first never dispatches twice', async () => {
        const { ctx, data } = fixture(4);
        let purchases = 0, waits = 0;
        Object.assign(ctx.bot, { async buyFromShop() {
            purchases++;
            if (first === 'coins') data.coins -= 2;
            else data.arrows++;
            return { success: false, message: 'late' };
        } });
        Object.assign(ctx.sdk, { async waitForCondition(ready: (s: unknown) => boolean) {
            waits++;
            expect(ready(ctx.sdk.getState())).toBe(false);
            data.arrows = 1;
            data.coins = 248;
            expect(ready(ctx.sdk.getState())).toBe(true);
        } });
        expect(await buyShopSupply(ctx, merchant, () => 1 - data.arrows)).toMatchObject({ acquired: 1, coinsSpent: 2 });
        expect([purchases, waits]).toEqual([1, 1]);
    });
}

test('funds the marginal prices of successive units and protects the parent reserve', async () => {
    const { ctx, data, rows } = fixture(2);
    const read = ctx.sdk.getState.bind(ctx.sdk);
    Object.assign(ctx.sdk, { getState: () => {
        const state = read()!;
        state.shop.shopConfig = { sellMultiplier: 1000, buyMultiplier: 600, haggle: 10 };
        return state;
    } });
    Object.assign(rows[0]!, { count: 976, baseCost: 4, buyPrice: 4 });
    data.coins = 11;
    const targets: number[] = [];
    Object.assign(ctx.bot, { buyFromShop: async (_row: unknown, n: number) => {
        expect(n).toBe(2);
        data.coins -= 4 + 5;
        data.arrows += n;
        return ok;
    } });
    const result = await buyShopSupply(ctx, { ...merchant, baseStock: 1000 }, () => 2, {
        reserveCoins: 7, fundFullOrder: true, fund: async target => { targets.push(target); data.coins = target; },
    });
    expect(targets).toEqual([16]);
    expect(result.coinsSpent).toBe(9);
    expect(data.coins).toBe(7);
});
