import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import * as supplies from '../supply-requirements';
import * as activity from '../resolve-activity';
import * as shared from './shared';
import * as route from './burthorpe-quest';
import { prepareDeparture } from './troll-stronghold';
import { prepareMapSupplies } from './death-plateau';

afterEach(() => mock.restore());

function fixture() {
    const inventory: { name: string; id: number; count: number }[] = [];
    const equipment: typeof inventory = [];
    const levels = new Map(['Attack', 'Strength', 'Defence', 'Hitpoints'].map(name => [name, 99]));
    const player = { worldX: 2809, worldZ: 3441, level: 0, hp: 99, lifeId: 1 };
    const ctx = {
        sdk: {
            getState: () => ({ inGame: true, player, inventory, equipment, questJournal: { 191: 'in-progress' } }),
            getStateAge: () => 0, getInventory: () => inventory, getEquipment: () => equipment,
            getSkill: (name: string) => ({ baseLevel: levels.get(name) ?? 1 }),
            countInventoryItems: (re: RegExp) => inventory.reduce((n, i) => n + (re.test(i.name) ? i.count : 0), 0),
            clickDialogByText: async () => {
                inventory.push({ name: 'Climbing boots', id: 3105, count: 1 });
                return { success: true };
            },
        },
        bot: { equipItem: async (item: typeof inventory[number]) => {
            equipment.push(...inventory.splice(inventory.indexOf(item), 1));
            return { success: true };
        } },
    } as unknown as shared.QuestContext;
    const resolver = supplies.createSupplyResolver(ctx);
    spyOn(supplies, 'createSupplyResolver').mockReturnValue(resolver);
    spyOn(shared, 'prepareQuestStep').mockResolvedValue(undefined);
    return { ctx, resolver, inventory, equipment, levels, player };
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
    spyOn(route, 'openTenzingHut').mockImplementation(async () => { order.push('Tenzing'); });
    spyOn(shared, 'talk').mockResolvedValue(undefined);
    spyOn(shared, 'continueDialog').mockResolvedValue(undefined);
    await prepareDeparture(ctx);
    expect(order).toEqual(['food 6', 'coins 12', 'Tenzing']);
    expect(equipment[0]?.id).toBe(3105);
    await prepareDeparture(ctx);
    expect(order).toHaveLength(3);
});
