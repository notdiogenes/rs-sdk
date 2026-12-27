import { expect, spyOn, test } from 'bun:test';
import { resolveItemRequirements, supportsQuestKit } from '../../sdk/item-requirements';
import type { ScriptContext } from '../../sdk/runner';
import type { BotWorldState } from '../../sdk/types';
import * as shops from './shop-supply';
import { acquireOrdinaryDeficit, ordinaryShops } from './ordinary-supply';
import { advanceItemRequirements } from './item-providers';

const goal = (itemId: number, quantity = 1) => ({ itemId, quantity, location: 'inventory' as const });
const stack = (id: number, count = 1) => ({ id, count });
const bank = (...items: ReturnType<typeof stack>[]) => ({ isOpen: true, items });

test('ordinary supplies inspect stock first and only acquire the remaining deficit', () => {
    for (const item of [36, 225, 229, 233, 590, 946, 1059, 1061, 1925, 1978, 1823, 1831, 1833, 1835, 1837, 1854, 1937, 2347]) {
        expect(supportsQuestKit(item)).toBe(true);
        const resolve = (held: number, stored: number) => resolveItemRequirements([goal(item, 3)], {
            inventory: [stack(item, held)], bank: bank(stack(item, stored)),
        });
        expect(resolveItemRequirements([goal(item)], { inventory: [] })).toEqual({ step: 'inspect-bank' });
        expect(resolve(1, 1)).toEqual({ step: 'transfer', itemId: item, to: 'inventory', quantity: 1 });
        expect(resolve(2, 0)).toMatchObject({ provider: 'ordinary', deficits: [{ itemId: item, missing: 1 }] });
        expect(resolve(3, 1)).toEqual({ step: 'satisfied' });
    }
});

test('essence ignores notes and needs Rune Mysteries only for a real deficit at a bankable checkpoint', async () => {
    const order = [{ ...goal(1436, 50), location: 'available' as const }];
    const state = {
        inventory: [stack(1436, 23)], bank: bank(stack(1436, 27)), inGame: true, player: { lifeId: 1, hp: 99 },
        questJournal: { 7335: 'not-started' },
    } as unknown as BotWorldState;
    expect(supportsQuestKit(1436)).toBe(false);
    expect(resolveItemRequirements(order, state)).toEqual({ step: 'satisfied' });
    state.bank.items[0]!.id = 1437;
    expect(resolveItemRequirements(order, state)).toMatchObject({
        provider: 'essence', prerequisites: [{ type: 'quest', task: 'rune-mysteries' }], deficits: [{ missing: 27 }],
    });
    const ctx = { sdk: { getState: () => state, getStateAge: () => 0 } } as unknown as ScriptContext;
    expect(await advanceItemRequirements(ctx, order)).toBe('blocked');
    state.questJournal![7335] = 'complete';
    expect(resolveItemRequirements(order, state)).toMatchObject({ provider: 'essence', prerequisites: [] });
});

test('merchant rows use exact ids and prices, preserve parent funding and reject an unobserved receipt', async () => {
    const bag = [stack(229), stack(954, 2)];
    const ctx = { sdk: { getInventory: () => bag, isBankOpen: () => false, getState: () => undefined } } as unknown as ScriptContext;
    const funding = { reserveCoins: 12, fund: async () => {} };
    const buy = spyOn(shops, 'buyShopSupply').mockImplementation(async (_ctx, shop, missing, options) => {
        expect(shop).toMatchObject({ itemId: 229, id: 'jatix', baseStock: 800, shopDelta: 30 });
        expect(missing()).toBe(1);
        expect(options).toBe(funding);
        return { requested: 1, quantity: 1, acquired: 1, coinsSpent: 2, message: 'accepted', stock: 800, price: 2 };
    });
    try {
        await expect(acquireOrdinaryDeficit(ctx, 229, 2, funding)).rejects.toThrow('Missing item 229');
        expect(buy).toHaveBeenCalledTimes(1);
        expect(bag).toEqual([stack(229), stack(954, 2)]);
        expect(ordinaryShops.get(1978)).toMatchObject(['Cup of tea', { id: 'tea-seller', shopDelta: 20 }, 20]);
        expect(ordinaryShops.get(1979)).toBeUndefined();
    } finally {
        buy.mockRestore();
    }
});
