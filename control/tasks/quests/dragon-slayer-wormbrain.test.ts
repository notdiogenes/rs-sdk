import { expect, test } from 'bun:test';
import { ensureWormbrainMap, nextWormbrainRequirement } from './dragon-slayer-wormbrain';
import { planQuestFight } from './quest-combat';
import type { QuestContext } from './shared';

const fresh = {
    map: false, bankChecked: false, canGrab: false, drop: false, canPay: false,
    combatRunes: false, canShop: false, bankedPayment: false,
};

test('Wormbrain checks the bank when no carried route is ready', () => {
    expect(nextWormbrainRequirement(fresh)?.source.work).toBe('bank');
    expect(nextWormbrainRequirement({ ...fresh, bankChecked: true })).toBeUndefined();
});

test('a visible map piece can be grabbed without combat runes or coins', () => {
    expect(nextWormbrainRequirement({ ...fresh, drop: true, canGrab: true })?.source.work).toBe('grab');
    expect(nextWormbrainRequirement({ ...fresh, drop: true, canPay: true })?.source.work).toBe('pay');
});

test('the stocked magic route needs no shop and a failed attempt can use the bank', () => {
    const magic = { ...fresh, canGrab: true, combatRunes: true };
    expect(nextWormbrainRequirement(magic)?.source.work).toBe('kill');
    expect(nextWormbrainRequirement(magic, new Set(['kill']))?.source.work).toBe('bank');
    expect(nextWormbrainRequirement({ ...magic, map: true })).toBeUndefined();
});

test('a failed stocked magic route can fall back to a banked payment', () => {
    const magic = { ...fresh, bankChecked: true, bankedPayment: true, canGrab: true, combatRunes: true };
    expect(nextWormbrainRequirement(magic)?.source.work).toBe('kill');
    expect(nextWormbrainRequirement(magic, new Set(['kill']))?.source.work).toBe('pay');
});

test('the rune shop can replenish Air runes when the rest of the prerequisites are ready', () => {
    const shopping = { ...fresh, bankChecked: true, canShop: true };
    expect(nextWormbrainRequirement(shopping)?.source.work).toBe('shop');
    expect(nextWormbrainRequirement({ ...shopping, canShop: false })).toBeUndefined();
});

test('the banked map piece satisfies Wormbrain without a purchase or cast', async () => {
    const inventory: { id: number; count: number }[] = [];
    const player = { worldX: 3092, worldZ: 3243, level: 0, maxHp: 10, isDead: false };
    const piece = { id: 1536, count: 1 };
    let opened = false;
    const ctx = {
        sdk: {
            getInventory: () => inventory,
            getState: () => ({ player }),
            getSkill: () => ({ baseLevel: 1 }),
            isBankOpen: () => opened,
            getBankItems: () => [piece],
        },
        bot: {
            travelTo: async () => ({ success: true }),
            openBank: async () => { opened = true; return { success: true }; },
            withdrawItem: async (item: typeof piece, amount: number) => {
                expect(item.id).toBe(1536);
                expect(amount).toBe(1);
                inventory.push(piece);
                return { success: true };
            },
            closeBank: async () => { opened = false; },
        },
    } as unknown as QuestContext;

    await ensureWormbrainMap(ctx, [3092, 3243]);
    expect(inventory).toEqual([piece]);
    expect(opened).toBe(false);
});

test('the combat loadout accounts for reserved Air runes before choosing a spell', () => {
    let air = 16;
    const ctx = {
        sdk: {
            getState: () => ({ player: { isDead: false, maxHp: 10, hp: 10 } }),
            getSkill: (name: string) => ({ baseLevel: name === 'Magic' ? 33 : 1 }),
            countInventoryItems: (matcher: RegExp) => matcher.test('Air rune') ? air :
                matcher.test('Mind rune') ? 8 : matcher.test('Fire rune') ? 24 : 0,
        },
    } as unknown as QuestContext;
    const fight = { name: 'Wormbrain', hitpoints: 5, incomingHit: 0, meleeLevel: 1, minimumFood: 0 };
    const options = { magicOnly: true, reservedRunes: { 'Air rune': 1 } };

    expect(() => planQuestFight(ctx, fight, options)).toThrow('enough runes');
    air = 17;
    const plan = planQuestFight(ctx, fight, options);
    expect(plan.style === 'magic' && plan.spell.name).toBe('Fire Strike');
});
