import { expect, test } from 'bun:test';
import { executionContext } from '../../sdk/execution-context';
import type { ScriptContext } from '../../sdk/runner';
import { ensureBread, createSupplyResolver } from './supply-requirements';
import { breadMerchants } from './bread-merchants';
import { TaskUpdateAccepted } from './update-checkpoint';

const bread = 2309;
const row = (count = 1, buyPrice = 12) => ({ id: bread, count, buyPrice });
const ids = ['bank', 'baker', 'bakery-stall', 'watchman', ...breadMerchants.map(m => m.id),
    'ground', 'oven', 'imp', 'black-knight', 'tribesman', 'kamen'];
function except(...available: string[]) {
    return { unavailable: new Map(ids.filter(id => !available.includes(id)).map(id => [id, 'denied'])) };
}

function fixture() {
    const data = { coins: 500, loaves: 0, age: 0, banked: 0, restocks: 0, open: false, life: 1, tick: 1, shop: '',
        chadwellPrice: 12, bakerWaits: 0, onBakerWait: () => {}, onBuy: (_quantity: number) => {}, onRestock: () => {}, interrupted: false, withdrawn: false };
    const baker = [row()];
    const attempts: string[] = [];
    const buys: number[] = [];
    const inventory = () => [{ id: 995, name: 'Coins', count: data.coins },
        ...Array.from({ length: data.loaves }, () => ({ id: bread, name: 'Bread', count: 1 }))];
    const state = () => ({
        inventory: inventory(), inGame: true, tick: data.tick, nearbyNpcs: [{ id: 971 }], questJournal: {},
        player: { worldX: 2464, worldZ: 3287, level: 0, lifeId: data.life, maxHp: 99, hp: 99, combat: { inCombat: false } },
        shop: { isOpen: data.open, shopItems: data.shop === 'baker' ? baker : [row(10, data.chadwellPrice)] },
    });
    const okay = { success: true };
    const ctx = {
        sdk: {
            getState: state, getInventory: inventory, getStateAge: () => data.age, getSkill: (name: string) => {
                const level = ['Attack', 'Strength', 'Defence', 'Hitpoints'].includes(name) ? 99 : 1;
                return { level, baseLevel: level };
            },
            isBankOpen: () => true, getBankItems: () => data.banked ? [row(data.banked)] : [],
            waitForCondition: async (ready: (s: ReturnType<typeof state>) => boolean, timeout: number) => {
                expect(timeout).toBe(75_000);
                data.bakerWaits++;
                data.onBakerWait();
                if (!ready(state())) throw new Error('Stock timeout');
                return state();
            },
            waitForTicks: async (n: number) => {
                if (n === 10) {
                    if (++data.restocks > 1) throw new Error('Unexpected retry after restock');
                    data.onRestock();
                }
                data.tick += n;
                return state();
            },
        },
        bot: {
            travelTo: async () => okay,
            withdrawItem: async (_: unknown, n: number) => {
                data.withdrawn = true;
                data.banked -= n;
                data.loaves += n;
                return { success: !data.interrupted, message: 'interrupted' };
            },
            closeBank: async () => okay,
            openShop: async (npc: RegExp) => {
                data.shop = npc.test('Baker') ? 'baker' : 'chadwell';
                attempts.push(data.shop);
                data.open = true;
                return okay;
            },
            buyFromShop: async (stock: ReturnType<typeof row>, quantity: number) => {
                buys.push(quantity);
                data.onBuy(quantity);
                const n = Math.min(stock.count, quantity);
                data.coins -= n * stock.buyPrice;
                data.loaves += n;
                stock.count -= n;
                return okay;
            },
            closeShop: async () => { data.open = false; return okay; },
        },
    } as unknown as ScriptContext;
    return { data, baker, attempts, buys, ctx };
}

test('a carried loaf short circuits the shared resolver and preserves the whole loadout', async () => {
    const { ctx, data, attempts } = fixture();
    data.loaves = 1;
    expect((await createSupplyResolver(ctx).ensureBread()).source).toBe('inventory');
    expect(data.withdrawn).toBe(false);
    expect(attempts).toEqual([]);
});

test('interrupted bank acknowledgement with an actual delta never buys a second loaf', async () => {
    const { ctx, data, attempts } = fixture();
    data.banked = 1;
    data.interrupted = true;
    expect((await ensureBread(ctx)).source).toBe('bank');
    expect(data.loaves).toBe(1);
    expect(attempts).toEqual([]);
});

test('partial bank and depleted Baker leave exactly the outstanding count for the next eligible seller', async () => {
    const { ctx, data, attempts, buys } = fixture();
    data.banked = 1;
    data.loaves = 1;
    expect(await ensureBread(ctx, 5)).toEqual({ source: 'chadwell', coinsSpent: 36 });
    expect(data.loaves).toBe(5);
    expect(buys).toEqual([1, 2]);
    expect(data.bakerWaits).toBe(1);
    expect(attempts).toEqual(['baker', 'baker', 'chadwell']);
    expect(data.open).toBe(false);
});

for (const [fault, rows] of [
    ['absent', []], ['empty', [row(0)]], ['invalid price', [row(1, NaN)]],
    ['unaffordable', [row(1, 501)]], ['wrong item', [{ ...row(), id: 1891 }]],
] as const) {
    test('empty bank and ' + fault + ' Baker stock fall through without a phantom purchase', async () => {
        const { ctx, baker, attempts, buys, data } = fixture();
        baker.splice(0, 1, ...rows);
        expect((await ensureBread(ctx)).source).toBe('chadwell');
        expect(attempts).toEqual(['baker', 'chadwell']);
        expect(data.bakerWaits).toBe(0);
        expect(buys).toEqual([1]);
        expect(data.loaves).toBe(1);
        expect(data.open).toBe(false);
    });
}

test('stock lost after selection retries the deficit without trusting the shop response', async () => {
    const { ctx, baker, data, buys } = fixture();
    data.onBuy = () => { baker[0]!.count = 0; };
    expect((await ensureBread(ctx)).source).toBe('chadwell');
    expect(buys).toEqual([1, 1]);
    expect(data.loaves).toBe(1);
});

test('temporary exhaustion waits for a restock then completes in the same call', async () => {
    const { ctx, data, baker, attempts } = fixture();
    baker[0]!.count = 0;
    data.onRestock = () => { baker[0]!.count = 1; };
    expect((await ensureBread(ctx, 1, except('baker'))).source).toBe('baker');
    expect(data.restocks).toBe(1);
    expect(attempts).toEqual(['baker', 'baker']);
});

test('explicitly inaccessible routes are reported without travelling', async () => {
    const { ctx, attempts } = fixture();
    await expect(ensureBread(ctx, 1, except())).rejects.toThrow(/bank:denied.*kamen:denied/);
    expect(attempts).toEqual([]);
});

test('stale state, a life change, cancellation and a safe update all stop source switching', async () => {
    for (const fault of ['stale', 'death', 'cancel', 'update']) {
        const { ctx, data, attempts } = fixture();
        const ac = new AbortController();
        data.onBuy = () => {
            if (fault === 'stale') data.age = 20_000;
            if (fault === 'death') data.life++;
            if (fault === 'cancel') ac.abort(new Error('cancel'));
            if (fault === 'update') throw new TaskUpdateAccepted();
        };
        await expect(executionContext.run({ signal: ac.signal }, () => ensureBread(ctx))).rejects.toThrow();
        expect(attempts).toEqual(['baker']);
    }
});

test('bulk orders recheck baker stock and buy only the missing loaves after restock', async () => {
    const { ctx, data, baker, buys } = fixture();
    data.loaves = 1;
    data.onBakerWait = () => { baker[0] = row(20, 20); };
    expect(await ensureBread(ctx, 10)).toEqual({ source: 'baker', coinsSpent: 172 });
    expect(buys).toEqual([1, 8]);
    expect(data.bakerWaits).toBe(1);
    expect(data.loaves).toBe(10);
});

test('a baker price increase during restock falls through without spending on the expensive offer', async () => {
    const { ctx, data, baker, buys } = fixture();
    data.loaves = 1;
    baker[0] = row(0);
    data.onBakerWait = () => { baker[0] = row(9, 26); };
    expect(await ensureBread(ctx, 10)).toEqual({ source: 'chadwell', coinsSpent: 108 });
    expect(buys).toEqual([9]);
    expect(data.bakerWaits).toBe(1);
});

test('Death Plateau funds ten loaves from 17 coins in one debit, with the shop closed for funding', async () => {
    const { ctx, data, baker, buys } = fixture();
    data.coins = 17;
    baker[0] = row(10);
    const targets: number[] = [];
    const resolver = createSupplyResolver(ctx, { funding: { async fund(target) {
        expect(data.open).toBe(false);
        expect(data.loaves).toBe(0);
        targets.push(target);
        data.coins = target;
    } } });
    expect(await resolver.ensureBread(10, { reservedMeals: /^trout$/i })).toEqual({ source: 'baker', coinsSpent: 120 });
    expect(targets).toEqual([120]);
    expect(buys).toEqual([10]);
    expect(data.loaves).toBe(10);
});

test('funding credits carried bread, protects parent coins and rechecks reduced stock before buying', async () => {
    const { ctx, data, baker, buys } = fixture();
    data.coins = 17;
    data.loaves = 2;
    baker[0] = row(10);
    const targets: number[] = [];
    const resolver = createSupplyResolver(ctx, { funding: { reserveCoins: 5, async fund(target) {
        targets.push(target);
        data.coins = target;
        baker[0] = row(3);
    } } });
    expect(await resolver.ensureBread(10)).toEqual({ source: 'chadwell', coinsSpent: 96 });
    expect(targets).toEqual([101]);
    expect(buys).toEqual([3, 5]);
    expect(data.loaves).toBe(10);
    expect(data.coins).toBe(5);
});

test.each([36, 37])('a %i gp bread budget stops at the last affordable loaf when no fallback is eligible', async budget => {
    const { ctx, data, baker, buys } = fixture();
    data.coins = 17;
    baker[0] = row(10);
    const targets: number[] = [];
    const resolver = createSupplyResolver(ctx, { funding: { reserveCoins: 5, async fund(target) {
        targets.push(target);
        data.coins = target;
    } } });
    await expect(resolver.ensureBread(10, { ...except('baker'), budget })).rejects.toThrow(
        'No affordable bread source. Still need 7 × Bread with ' + (budget - 36) + ' coins left in the budget.');
    expect(data.restocks).toBe(0);
    expect(targets).toEqual([41]);
    expect(buys).toEqual([3]);
    expect(data.coins).toBe(5);
    expect(data.open).toBe(false);
});

test('ordinary bread funding withdraws only the missing 103 coins before buying the ten loaves', async () => {
    const { ctx, data, baker, buys } = fixture();
    data.coins = 17;
    baker[0] = row(10);
    const withdrawn: number[] = [];
    Object.assign(ctx.sdk, {
        getBankItems: () => [{ id: 995, name: 'Coins', count: 1000 }],
        getNearbyNpcs: () => [],
    });
    Object.assign(ctx.bot, {
        async withdrawItem(item: { id: number }, amount: number) {
            expect(item.id).toBe(995);
            expect(data.open).toBe(false);
            withdrawn.push(amount);
            data.coins += amount;
            return { success: true };
        },
    });
    expect(await createSupplyResolver(ctx).ensureBread(10)).toEqual({ source: 'baker', coinsSpent: 120 });
    expect(withdrawn).toEqual([103]);
    expect(buys).toEqual([10]);
    expect(data.loaves).toBe(10);
});

test('a cheaper eligible source may still fill the last loaf within the remaining budget', async () => {
    const { ctx, data, baker, buys } = fixture();
    data.chadwellPrice = 9;
    baker[0] = row(10);
    expect(await ensureBread(ctx, 4, { ...except('baker', 'chadwell'), budget: 45 })).toEqual(
        { source: 'chadwell', coinsSpent: 45 });
    expect(buys).toEqual([3, 1]);
    expect(data.loaves).toBe(4);
});

test('Ardougne prices the full shelf at five 12 gp, four 13 gp and one 14 gp loaves', async () => {
    const { ctx, data, baker } = fixture();
    data.coins = 17;
    Object.assign(baker[0]!, { count: 10, baseCost: 12 });
    const read = ctx.sdk.getState.bind(ctx.sdk);
    Object.assign(ctx.sdk, { getState: () => {
        const state = read()!;
        // The Lite client defaults the non-transmitted shop_haggle to 10.
        state.shop.shopConfig = { sellMultiplier: 1000, buyMultiplier: 800, haggle: 10 };
        return state;
    } });
    const funded: number[] = [];
    const resolver = createSupplyResolver(ctx, { funding: { async fund(target) {
        funded.push(target - data.coins);
        data.coins = target;
    } } });
    Object.assign(ctx.bot, { buyFromShop: async (_item: unknown, amount: number) => {
        expect(amount).toBe(10);
        data.loaves += amount;
        data.coins -= 126;
        return { success: true };
    } });
    expect(await resolver.ensureBread(10)).toEqual({ source: 'baker', coinsSpent: 126 });
    expect(funded).toEqual([109]);
    expect(data.coins).toBe(0);
});
