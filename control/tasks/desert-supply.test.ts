import { acquireOrdinaryDeficit } from './ordinary-supply';
import { expect, test } from 'bun:test';
import { desertPass, ensureDesertSupply, ensureWaterskins, waterskinWithdrawals } from './desert-supply';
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

for (const [vessel, filled, name] of [[1935, 1937, 'Jug'], [1925, 1929, 'Bucket'], [1921, 1921, 'Bowl of water']] as const) {
    test('top up the nearest full skin first with a carried ' + name + ' without buying anything', async () => {
        const f = setup(1823, 0);
        const items = [
            { slot: 0, id: 1831, count: 1, name: 'Waterskin(0)' },
            { slot: 1, id: 1825, count: 1, name: 'Waterskin(3)' },
            { slot: 2, id: Number(vessel), count: 1, name: String(name) },
        ];
        let fills = 0;
        Object.assign(f.ctx.sdk, {
            getInventory: () => items,
            findInventoryItem: (pattern: RegExp) => items.find(item => pattern.test(item.name)),
            scanNearbyLocs: async () => [{ id: 879, x: 3221, z: 3226 }],
            waitForCondition: async (check: () => boolean) => expect(check()).toBe(true),
            sendUseItemOnItem: async (from: number, to: number) => {
                expect([from, to, items[to]!.id]).toEqual([1, 2, filled]);
                items[from]!.id = 1823;
                items[to]!.id = vessel === 1921 ? 1923 : vessel;
            },
        });
        Object.assign(f.ctx.bot, { useItemOnLoc: async (pattern: RegExp) => {
            expect(pattern.test(name)).toBe(true);
            fills++;
            items[2]!.id = filled;
            items[2]!.name = name + ' of water';
        } });
        await ensureWaterskins(f.ctx, 1, f.funding);
        await ensureWaterskins(f.ctx, 1, f.funding);
        expect(fills).toBe(vessel === 1921 ? 0 : 1);
        expect(items.slice(0, 2).map(item => item.id)).toEqual([1831, 1823]);
        expect(f.orders).toEqual([]);
        expect(f.targets).toEqual([]);
    });
}

test('two full skins need no empty spares or refill container', () => {
    const bank = [{ id: 1823, count: 9 }, { id: 1831, count: 5 }, { id: 1937, count: 1 }];
    expect(waterskinWithdrawals([{ id: 1823, count: 2 }], bank, 2)).toEqual([]);
    expect(waterskinWithdrawals([{ id: 1823, count: 1 }], bank, 2))
        .toEqual([{ id: 1823, name: 'Waterskin(4)', count: 2 }]);
});

test('bank prefers fewer pours and requests one reusable vessel only when needed', () => {
    const bank = [{ id: 1831, count: 5 }, { id: 1825, count: 1 }, { id: 1925, count: 3 }];
    const skin = { id: 1825, name: 'Waterskin(3)', count: 2 };
    const held = [{ id: 1825, count: 1 }];
    expect(waterskinWithdrawals(held, bank, 2)).toEqual([skin, { id: 1925, name: 'Bucket', count: 1 }]);
    expect(waterskinWithdrawals([...held, { id: 1935, count: 1 }], bank, 2)).toEqual([skin]);
    expect(waterskinWithdrawals([{ id: 1823, count: 1 }], [], 2)).toEqual([]);
});
