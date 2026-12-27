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
    const bag = [stack(36), stack(954, 2)];
    const ctx = { sdk: { getInventory: () => bag, isBankOpen: () => false, getState: () => undefined } } as unknown as ScriptContext;
    const funding = { reserveCoins: 12, fund: async () => {} };
    const buy = spyOn(shops, 'buyShopSupply').mockImplementation(async (_ctx, shop, missing, options) => {
        expect(shop).toMatchObject({ itemId: 36, id: 'candle-maker', baseStock: 10, shopDelta: 30 });
        expect(missing()).toBe(1);
        expect(options).toBe(funding);
        return { requested: 1, quantity: 1, acquired: 1, coinsSpent: 2, message: 'accepted', stock: 800, price: 2 };
    });
    try {
        await expect(acquireOrdinaryDeficit(ctx, 36, 2, funding)).rejects.toThrow('Missing item 36');
        expect(buy).toHaveBeenCalledTimes(1);
        expect(bag).toEqual([stack(36), stack(954, 2)]);
        expect(ordinaryShops.get(1978)).toMatchObject(['Cup of tea', { id: 'tea-seller', shopDelta: 20 }, 20]);
        expect(ordinaryShops.get(1979)).toBeUndefined();
    } finally {
        buy.mockRestore();
    }
});

function vialFixture() {
    const data = { coins: 0, emptyStock: 1, waterStock: 500, shop: '', shopOpen: false, empty: 0,
        water: 1, converts: true, jungleStock: 10 };
    const visits: string[] = [], buys: number[] = [], funding: number[] = [];
    const ok = { success: true, message: 'ok' };
    const item = (id: number, slot: number, count = 1) => ({ id, slot, count, name: String(id),
        optionsWithIndex: id === 227 ? [{ text: 'Empty', opIndex: 4 }] : [] });
    const inventory = () => [
        ...Array.from({ length: data.water }, (_, i) => item(227, i)),
        ...Array.from({ length: data.empty }, (_, i) => item(229, 10 + i)),
        item(954, 25, 2), ...(data.coins ? [item(995, 27, data.coins)] : []),
    ];
    const row = () => data.shop === 'jatix'
        ? { id: 229, count: data.emptyStock, baseCost: 2, buyPrice: 2 }
        : data.shop === 'jiminua' ? { id: 229, count: data.jungleStock, baseCost: 2, buyPrice: 2 }
            : { id: 227, count: data.waterStock, baseCost: 3, buyPrice: 3 };
    const player = { lifeId: 1, worldX: 2897, worldZ: 3427, level: 0, hp: 99, combat: { inCombat: false } };
    const state = () => ({
        inGame: true, player, tick: 1, inventory: inventory(),
        shop: { isOpen: data.shopOpen, shopItems: [row()],
            shopConfig: { sellMultiplier: 1300, buyMultiplier: 400, haggle: 10 } },
    });
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 0, getInventory: inventory, isBankOpen: () => false,
            async sendUseItem(slot: number, option: number) {
                expect(inventory().find(i => i.slot === slot)?.id).toBe(227);
                expect(option).toBe(4);
                if (data.converts) { data.water--; data.empty++; }
                return ok;
            },
            async waitForCondition(ready: (s: unknown) => boolean) {
                if (!ready(state())) throw new Error('Unconfirmed vial conversion');
                return state();
            },
        },
        bot: {
            async travelTo() { return ok; },
            async openShop(npc: RegExp) {
                data.shop = npc.test('Jatix') ? 'jatix' : npc.test('Jiminua') ? 'jiminua' : 'ardougne';
                visits.push(data.shop);
                data.shopOpen = true;
                return ok;
            },
            async closeShop() { data.shopOpen = false; return ok; },
            async buyFromShop(shopRow: { id: number }, quantity: number) {
                buys.push(shopRow.id);
                if (shopRow.id === 229) {
                    if (data.shop === 'jiminua') { data.jungleStock -= quantity; data.coins -= 2 * quantity; }
                    else { data.emptyStock -= quantity; data.coins -= 12 * quantity; }
                    data.empty += quantity;
                } else {
                    data.waterStock -= quantity; data.water += quantity; data.coins -= 3 * quantity;
                }
                return ok;
            },
        },
    } as unknown as ScriptContext;
    const fund = async (target: number) => {
        expect(data.shopOpen).toBe(false);
        funding.push(target);
        data.coins = target;
        // Simulate the final empty vial selling during the funding trip.
        data.emptyStock = 0;
    };
    return { ctx, data, visits, buys, funding, fund, player };
}

test('vial resolver recovers when Jatix sells out during funding and verifies the alternate conversion', async () => {
    const { ctx, data, visits, buys, funding, fund } = vialFixture();
    const result = await acquireOrdinaryDeficit(ctx, 229, 1, { fund });
    expect(result).toMatchObject({ count: 1, shortage: 0, source: 'ardougne-water-vial',
        failures: [{ source: 'jatix', reason: 'Zero stock for 229' }] });
    expect(funding).toEqual([12]);
    expect(visits).toEqual(['jatix', 'jatix', 'ardougne']);
    expect(buys).toEqual([227]);
    expect([data.empty, data.water, data.coins]).toEqual([1, 1, 9]);
    expect(ctx.sdk.getInventory().find(i => i.id === 954)?.count).toBe(2);
});

test('stocked Jatix satisfies the vial requirement without trying the fallback', async () => {
    const { ctx, data, visits, buys, funding, fund } = vialFixture();
    data.coins = 12;
    expect(await acquireOrdinaryDeficit(ctx, 229, 1, { fund })).toMatchObject({ count: 1, source: 'jatix' });
    expect(visits).toEqual(['jatix']);
    expect(buys).toEqual([229]);
    expect(funding).toEqual([]);
});

test('vial resolver reports exhausted shops and never treats a dispatched conversion as a receipt', async () => {
    const depleted = vialFixture();
    depleted.data.emptyStock = depleted.data.waterStock = 0;
    await expect(acquireOrdinaryDeficit(depleted.ctx, 229, 1, { fund: depleted.fund }))
        .rejects.toThrow('jatix (Zero stock for 229), ardougne-water-vial (Zero stock for 227)');
    expect(depleted.buys).toEqual([]);
    const unconfirmed = vialFixture();
    unconfirmed.data.emptyStock = 0;
    unconfirmed.data.coins = 12;
    unconfirmed.data.converts = false;
    await expect(acquireOrdinaryDeficit(unconfirmed.ctx, 229, 1, { fund: unconfirmed.fund }))
        .rejects.toThrow('Unconfirmed vial conversion');
    expect(unconfirmed.buys).toEqual([227]);
    expect(unconfirmed.data.empty).toBe(0);
});

test('local Karamja merchant supplies empty vials without a mainland trip', async () => {
    const { ctx, data, player, visits, buys, fund } = vialFixture();
    Object.assign(player, { worldX: 2767, worldZ: 3122 });
    data.coins = 2;
    expect(await acquireOrdinaryDeficit(ctx, 229, 1, { fund })).toMatchObject({ count: 1, source: 'jiminua' });
    expect(visits).toEqual(['jiminua']);
    expect(buys).toEqual([229]);
});
