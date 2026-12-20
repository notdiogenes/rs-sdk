import { expect, test } from 'bun:test';
import { resolveItemSupply } from '../supply-sources';
import { skirtMerchants } from './prince-ali-supplies';
import type { QuestContext } from './shared';

for (const depleted of [false, true]) {
    test('Varrock checks the nearest skirt shop first, depleted = ' + depleted, async () => {
        const player = { worldX: 3280, worldZ: 3398, level: 0, lifeId: 1, isDead: false, hp: 99 };
        const shop = { isOpen: false, shopItems: [{ id: 1013, count: 1, buyPrice: 10 }] };
        const coins = { id: 995, count: 10 };
        const bag = [coins];
        const visited: number[] = [];
        const count = () => bag.filter(item => item.id === 1013).length;
        const ctx = {
            sdk: {
                getState: () => ({ inGame: true, player, shop, inventory: bag }), getInventory: () => bag,
                getStateAge: () => 0,
            },
            bot: {
                async travelTo({ x }: { x: number }) {
                    visited.push(x);
                    shop.shopItems[0]!.count = x === 3281 && depleted ? 0 : 1;
                    return { success: true };
                },
                async openShop() { shop.isOpen = true; return { success: true }; },
                async closeShop() { shop.isOpen = false; return { success: true }; },
                async buyFromShop() {
                    coins.count -= 10;
                    bag.push({ id: 1013, count: 1 });
                    return { success: true };
                },
            },
        } as unknown as QuestContext;
        const goal = { name: 'Pink skirt', count, sources: skirtMerchants(ctx, {}) };
        expect((await resolveItemSupply(ctx, goal)).shortage).toBe(0);
        expect((await resolveItemSupply(ctx, goal)).shortage).toBe(0);
        expect(visited).toEqual(depleted ? [3281, 3204] : [3281]);
        expect([coins.count, count(), shop.isOpen]).toEqual([0, 1, false]);
    });
}
