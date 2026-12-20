import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import * as supplies from '../supply-requirements';
import * as activity from '../resolve-activity';
import * as shared from './shared';
import * as route from './burthorpe-quest';
import { prepareDeparture } from './troll-stronghold';
import { plateauPurse, prepareMapSupplies } from './death-plateau';

afterEach(() => mock.restore());

function fixture() {
    const inventory: { name: string; id: number; count: number; slot?: number; optionsWithIndex?: { text: string; opIndex: number }[] }[] = [];
    const equipment: typeof inventory = [];
    const bank: typeof inventory = [];
    const levels = new Map(['Attack', 'Strength', 'Defence', 'Hitpoints'].map(name => [name, 99]));
    const player = { worldX: 2809, worldZ: 3441, level: 0, hp: 99, maxHp: 99, lifeId: 1 };
    const ctx = {
        sdk: {
            getState: () => ({ inGame: true, player, inventory, equipment, questJournal: { 191: 'in-progress' } }),
            getStateAge: () => 0, getInventory: () => inventory, getEquipment: () => equipment, getBankItems: () => bank,
            getSkill: (name: string) => ({ baseLevel: levels.get(name) ?? 1 }),
            countInventoryItems: (re: RegExp) => inventory.reduce((n, i) => n + (re.test(i.name) ? i.count : 0), 0),
            clickDialogByText: async () => {
                inventory.push({ name: 'Climbing boots', id: 3105, count: 1 });
                return { success: true };
            },
        },
        bot: { equipItem: async (item: typeof inventory[number]) => {
            equipment.push(...inventory.splice(inventory.indexOf(item), 1).map(i => ({ ...i, slot: i.id === 3105 ? 10 : 3 })));
            return { success: true };
        }, closeBank: async () => ({ success: true }), withdrawItem: async (item: typeof bank[number]) => {
            inventory.push(...bank.splice(bank.indexOf(item), 1));
            return { success: true };
        } },
    } as unknown as shared.QuestContext;
    const resolver = supplies.createSupplyResolver(ctx);
    spyOn(supplies, 'createSupplyResolver').mockReturnValue(resolver);
    spyOn(shared, 'prepareQuestStep').mockResolvedValue(undefined);
    return { ctx, resolver, inventory, equipment, bank, levels, player };
}

test('the map kit checks levels again after each training leg and accepts the resulting food', async () => {
    const { ctx, levels, inventory, resolver } = fixture();
    const iron = spyOn(resolver, 'ensureIronBar').mockResolvedValue(undefined);
    const trained: string[] = [];
    spyOn(shared, 'openNearestQuestBank').mockResolvedValue(undefined);
    spyOn(activity, 'advanceBankedRequirement').mockImplementation(async (_, [need]) => {
        if (need?.type !== 'level') throw new Error('Expected skill request');
        trained.push(need.skill);
        levels.set(need.skill, need.level);
        if (trained.length === 2) inventory.push({ name: 'Trout', id: 333, count: 10 });
        return true;
    });
    inventory.push({ name: 'Spiked boots', id: 3107, count: 1 }, { name: 'Bread', id: 2309, count: 10 });
    await prepareMapSupplies(ctx, 5);
    expect(trained).toEqual(['Cooking', 'Fishing']);
    expect([levels.get('Cooking'), levels.get('Fishing')]).toEqual([15, 20]);
    expect(iron).not.toHaveBeenCalled();
});

test('a change of life interrupts the quest before rebuilding the kit', async () => {
    const { ctx, inventory, player, resolver } = fixture();
    inventory.push({ name: 'Trout', id: 333, count: 10 });
    spyOn(resolver, 'ensureIronBar').mockImplementation(async () => { player.lifeId++; });
    await expect(prepareMapSupplies(ctx, 0)).rejects.toThrow('Lost player');
});

test('Troll Stronghold counts carried bread and restores boot money after food purchases', async () => {
    const { ctx, inventory, equipment, resolver } = fixture();
    inventory.push({ name: 'Bread', id: 2309, count: 2 }, { name: 'Coins', id: 995, count: 12 });
    const order: string[] = [];
    spyOn(resolver, 'ensureFood').mockImplementation(async target => {
        order.push('food ' + target);
        inventory.pop();
        inventory.push({ name: 'Trout', id: 333, count: 6 });
        return { source: 'shop', coinsSpent: 12 };
    });
    spyOn(resolver, 'ensureCoins').mockImplementation(async target => {
        order.push('coins ' + target);
        inventory.push({ name: 'Coins', id: 995, count: target });
    });
    spyOn(shared, 'openNearestQuestBank').mockResolvedValue(undefined);
    spyOn(route, 'openTenzingHut').mockImplementation(async () => { order.push('Tenzing'); });
    spyOn(shared, 'talk').mockResolvedValue(undefined);
    spyOn(shared, 'continueDialog').mockResolvedValue(undefined);
    await prepareDeparture(ctx);
    expect(order).toEqual(['food 6', 'coins 12', 'Tenzing']);
    expect(equipment[0]?.id).toBe(3105);
    await prepareDeparture(ctx);
    expect(order).toHaveLength(3);
});

test('Death Plateau requests a total of ten loaves from the shared resolver and protects the quest kit', async () => {
    const { ctx, inventory, resolver } = fixture();
    inventory.push({ name: 'Trout', id: 333, count: 10 }, { name: 'Iron bar', id: 2351, count: 1 },
        { name: 'Bread', id: 2309, count: 1 }, { name: 'Certificate', id: 3114, count: 1 },
        { name: 'Climbing boots', id: 3105, count: 1 });
    const coins = spyOn(resolver, 'ensureCoins').mockRejectedValue(new Error('Unexpected upfront funding'));
    const bread = spyOn(resolver, 'ensureBread').mockImplementation(async (target, options) => {
        expect(target).toBe(10);
        expect(options?.reservedMeals?.test('Trout')).toBeTrue();
        for (const item of inventory) expect(options?.keep?.test(item.name)).toBeTrue();
        inventory.push({ name: 'Bread', id: 2309, count: 9 });
        return { source: 'oven', coinsSpent: 0 };
    });
    await prepareMapSupplies(ctx, 4);
    expect(bread).toHaveBeenCalledTimes(1);
    expect(coins).not.toHaveBeenCalled();
});

test('Death Plateau rejects a bread handoff that loses the trout', async () => {
    const { ctx, inventory, resolver } = fixture();
    inventory.push({ name: 'Trout', id: 333, count: 10 }, { name: 'Iron bar', id: 2351, count: 1 });
    spyOn(resolver, 'ensureBread').mockImplementation(async () => {
        inventory[0] = { name: 'Bread', id: 2309, count: 10 };
        return { source: 'bank', coinsSpent: 0 };
    });
    await expect(prepareMapSupplies(ctx, 0)).rejects.toThrow('supplies changed');
});


test.each(['carried', 'banked'] as const)('Troll Stronghold equips eligible %s steel claws before departure', async source => {
    const { ctx, inventory, equipment, bank } = fixture();
    equipment.push({ name: 'Climbing boots', id: 3105, count: 1, slot: 10 });
    inventory.push({ name: 'Trout', id: 333, count: 8 });
    (source === 'carried' ? inventory : bank).push({ name: 'Steel claws', id: 3097, count: 1,
        optionsWithIndex: [{ text: 'Wield', opIndex: 1 }] });
    const open = spyOn(shared, 'openNearestQuestBank').mockResolvedValue(undefined);
    const prepare = spyOn(shared, 'prepareQuestStep').mockResolvedValue(undefined);
    await prepareDeparture(ctx);
    expect(equipment.find(item => item.slot === 3)?.name).toBe('Steel claws');
    expect(prepare.mock.calls.every(([, options]) => options.keep?.test('Steel claws'))).toBeTrue();
    expect(open).toHaveBeenCalledTimes(source === 'banked' ? 1 : 0);
});

test('the map kit combines later expenses and credits cooked and raw trout before loading tackle', async () => {
    const { ctx, inventory } = fixture();
    expect(plateauPurse(1, true, true, true)).toBe(3530);
    expect(plateauPurse(5, false, true, true)).toBe(3500);
    expect(plateauPurse(6, false, true, true)).toBe(0);
    spyOn(shared, 'prepareQuestStep').mockImplementation(async (_, options) => {
        const select = options!.selectWithdrawals!;
        if (!select) return;
        const food = [{ id: 333, count: 4 }, { id: 335, count: 3 }];
        const target = (id: number) => select(food).find(i => i.id === id)?.count;
        expect(target(314)).toBe(9);
        expect(target(309)).toBe(1);
        expect(target(995)).toBe(3530);
        food[1]!.count = 6;
        expect(target(314)).toBe(0);
        expect(target(309)).toBe(0);
        expect(target(995)).toBe(3510);
        inventory.push({ id: 333, name: 'Trout', count: 10 });
    });
    inventory.push({ id: 2309, name: 'Bread', count: 10 }, { id: 2351, name: 'Iron bar', count: 1 });
    await prepareMapSupplies(ctx, 0);
});

test('feather collection stops at the forecast stack and reuses it on resume', async () => {
    const { inventory, resolver } = fixture();
    inventory.push({ name: 'Feather', id: 314, count: 5 });
    const loot = spyOn(shared, 'lootFromNpc').mockImplementation(async (_, _item, _npc, _x, _z, target) => {
        expect(target).toBe(9);
        inventory[0]!.count = 9;
    });
    await resolver.ensureFeathers(9);
    await resolver.ensureFeathers(9);
    expect(loot).toHaveBeenCalledTimes(1);
});
