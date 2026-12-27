import { acquireOrdinaryDeficit } from './ordinary-supply';
import { expect, test } from 'bun:test';
import { desertPass, ensureDesertSupply, ensureWaterskins } from './desert-supply';
import type { QuestContext } from './quests/shared';

const feather = { id: 314, name: 'Feather' };
function setup(id = 314, held = 2, stock = 500) {
    const data = { held, stock, open: false, coins: 1 };
    const orders: number[] = [], targets: number[] = [];
    const ok = { success: true, message: 'ok' };
    const inventory = () => [{ id, count: data.held }, { id: 995, count: data.coins }, { id: 1850, count: 1 }];
    const ctx = {
        sdk: { isBankOpen: () => false, getInventory: inventory, getStateAge: () => 0, getState: () => ({
            inGame: true, player: { lifeId: 1, worldX: 3304, worldZ: 3123 }, tick: 1,
            inventory: inventory(), shop: { isOpen: data.open, shopItems: [{ id, count: data.stock, buyPrice: 3 }] },
        }) },
        bot: {
            travelTo: async () => ok,
            openShop: async () => { data.open = true; return ok; },
            closeShop: async () => { data.open = false; return ok; },
            buyFromShop: async (_row: unknown, quantity: number) => {
                orders.push(quantity);
                data.held += quantity;
                data.stock -= quantity;
                data.coins -= 3 * quantity;
                return ok;
            },
        },
    } as unknown as QuestContext;
    const funding = { reserveCoins: 5, async fund(target: number) {
        expect(data.open).toBe(false);
        targets.push(target);
        data.coins = target;
    } };
    return { ctx, data, orders, targets, funding };
}

test('only missing feathers are funded and the pass fare survives', async () => {
    const f = setup();
    await ensureDesertSupply(f.ctx, feather, 10, f.funding);
    await ensureDesertSupply(f.ctx, feather, 10, f.funding);
    expect(f.orders).toEqual([8]);
    expect(f.targets).toEqual([29]);
    expect(f.data.coins).toBe(5);
});

test('a short shelf delegates only the remaining feathers to the fallback', async () => {
    const f = setup(314, 2, 3);
    await ensureDesertSupply(f.ctx, feather, 10, f.funding, [
        { id: 'chickens', async acquire(missing) {
            expect(missing).toBe(5);
            expect(f.data.open).toBe(false);
            f.data.held += missing;
        } },
    ]);
    expect(f.orders).toEqual([3]);
    expect(f.data.held).toBe(10);
});

test('an empty pass shelf cannot report a successful handoff', async () => {
    const f = setup(desertPass.id, 0, 0);
    await expect(ensureDesertSupply(f.ctx, desertPass, 1, f.funding)).rejects.toThrow('Shantay pass still missing 1');
    expect(f.targets).toEqual([]);
});

test('one full waterskin calls for just one more', async () => {
    const f = setup(1823, 1, 100);
    await ensureWaterskins(f.ctx, 2, f.funding);
    expect(f.orders).toEqual([1]);
    expect(f.data.coins).toBe(5);
});

test('the general item resolver dispatches a pass deficit to the same funded Shantay source', async () => {
    const f = setup(desertPass.id, 0, 500);
    const result = await acquireOrdinaryDeficit(f.ctx, desertPass.id, 1, f.funding);
    expect(result).toMatchObject({ source: 'shantay-1854', count: 1 });
    expect(f.targets).toEqual([8]);
    expect(f.data.coins).toBe(5);
});
