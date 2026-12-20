import { test, expect } from 'bun:test';
import { buyRegicideSupply, items, mineRegicideSupply } from './regicide-supplies';
import type { QuestContext } from './shared';

function fixture() {
    const coins = { id: 995, count: 20 };
    const bag = [coins, { id: items.pickaxe, count: 1 }, { id: items.letter, count: 1 }];
    const player = { worldX: 2604, worldZ: 3224, level: 0, isDead: false, hp: 99, lifeId: 1 };
    const shop = { isOpen: false, shopItems: [items.wool, items.pestle].map(id => ({ id, count: 1, buyPrice: 2 })) };
    const visits: { x: number; z: number }[] = [];
    const purchases: number[] = [], swings: number[] = [];
    const ctx = {
        sdk: {
            getState: () => ({ tick: 12, player, inventory: bag, shop, inGame: true }), getStateAge: () => 0,
            getSkill: () => ({ baseLevel: 99 }), getInventory: () => bag,
            scanNearbyLocs: async () => [{ x: player.worldX + 1, z: player.worldZ,
                id: player.worldX === 3372 ? 4027 : 2096, reachable: true, distance: 1 }],
        },
        bot: {
            async travelTo(tile: { x: number; z: number }) {
                visits.push(tile);
                player.worldX = tile.x;
                player.worldZ = tile.z;
                return { success: true };
            },
            async mineRock(rock: { id: number }) {
                const id = rock.id === 4027 ? items.limestone : items.coal;
                swings.push(id);
                bag.push({ id, count: 1 });
                return { success: true };
            },
            async openShop() { shop.isOpen = true; return { success: true }; },
            async closeShop() { shop.isOpen = false; return { success: true }; },
            async buyFromShop(row: { id: number }, count: number) {
                purchases.push(row.id);
                coins.count -= count * 2;
                bag.push({ id: row.id, count });
                return { success: true };
            },
        },
    } as unknown as QuestContext;
    return { ctx, shop, bag, purchases, swings, visits };
}

test('Regicide sources only missing wool and pestle, then skips satisfied stock', async () => {
    const { ctx, shop, bag, purchases } = fixture();
    bag.push({ id: items.wool, count: 2 });
    await buyRegicideSupply(ctx, items.wool, 4);
    await buyRegicideSupply(ctx, items.pestle, 1);
    await buyRegicideSupply(ctx, items.wool, 4);
    expect(purchases).toEqual([items.wool, items.wool, items.pestle]);
    expect(shop.isOpen).toBe(false);
    expect(bag).toContainEqual({ id: items.letter, count: 1 });
});

test('Regicide keeps the letter and mines one limestone and only the ninth coal', async () => {
    const { ctx, bag, swings, visits } = fixture();
    bag.push({ id: items.coal, count: 8 });
    await mineRegicideSupply(ctx, 'limestone');
    await mineRegicideSupply(ctx, 'coal');
    await mineRegicideSupply(ctx, 'coal');
    expect(swings).toEqual([items.limestone, items.coal]);
    expect(visits.map(({ x, z }) => [x, z])).toEqual([[3372, 3499], [2604, 3224]]);
    expect(bag).toContainEqual({ id: items.letter, count: 1 });
});
