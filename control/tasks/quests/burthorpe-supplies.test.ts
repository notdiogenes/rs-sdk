import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import * as supplies from '../supply-requirements';
import * as activity from '../resolve-activity';
import * as shared from './shared';
import * as route from './burthorpe-quest';
import { crossTenzingRoute, ensureGeneralProtection, escapeGeneral, getPrisonKey, prepareDeparture, prepareGeneralGear, returnSouthForSupplies } from './troll-stronghold';
import * as trollPass from './troll-stronghold-pass';
import * as toolkit from './toolkit-quest';
import { PRAYER_INDICES } from '../../../sdk/types';
import * as combat from './quest-combat';
import { meetTenzing, obtainSpikedBoots, plateauPurse, prepareMapSupplies } from './death-plateau';

afterEach(() => mock.restore());

function fixture() {
    const inventory: { name: string; id: number; count: number; slot?: number; optionsWithIndex?: { text: string; opIndex: number }[] }[] = [];
    const equipment: typeof inventory = [];
    const bank: typeof inventory = [];
    const levels = new Map(['Attack', 'Strength', 'Defence', 'Hitpoints'].map(name => [name, 99]));
    const player = { worldX: 2809, worldZ: 3441, level: 0, hp: 99, maxHp: 99, lifeId: 1, isDead: false, combat: { inCombat: false } };
    const prayer = { prayerLevel: 43, prayerPoints: 43, activePrayers: Array<boolean>(15).fill(false) };
    const ctx = {
        sdk: {
            getState: () => ({ inGame: true, player, inventory, equipment, nearbyNpcs: [], groundItems: [], combatEvents: [], tick: 100, questJournal: { 191: 'in-progress' } }),
            getStateAge: () => 0, getPrayerState: () => ({ ...prayer, prayerLevel: levels.get('Prayer') ?? 1 }),
            isBankOpen: () => false, findInventoryItem: (re: RegExp) => inventory.find(i => re.test(i.name)),
            getInventory: () => inventory, getEquipment: () => equipment, getBankItems: () => bank,
            getSkill: (name: string) => ({ baseLevel: levels.get(name) ?? 1 }),
            countInventoryItems: (re: RegExp) => inventory.reduce((n, i) => n + (re.test(i.name) ? i.count : 0), 0),
            clickDialogByText: async () => {
                inventory.push({ name: 'Climbing boots', id: 3105, count: 1 });
                return { success: true };
            },
        },
        bot: { equipItem: async (item: typeof inventory[number]) => {
            const slot = item.id === 3105 || /boots/i.test(item.name) ? 10 : /platelegs/i.test(item.name) ? 7 : 3;
            const displaced = equipment.findIndex(i => i.slot === slot);
            inventory.splice(inventory.indexOf(item), 1);
            if (displaced >= 0) inventory.push(...equipment.splice(displaced, 1));
            equipment.push({ ...item, slot });
            return { success: true, message: 'Equipped' };
        }, closeBank: async () => ({ success: true }), withdrawItem: async (item: typeof bank[number]) => {
            inventory.push(...bank.splice(bank.indexOf(item), 1));
            return { success: true };
        } },
    } as unknown as shared.QuestContext;
    const resolver = supplies.createSupplyResolver(ctx);
    spyOn(supplies, 'createSupplyResolver').mockReturnValue(resolver);
    spyOn(shared, 'prepareQuestStep').mockResolvedValue(undefined);
    return { ctx, resolver, inventory, equipment, bank, levels, player, prayer };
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

test('Tenzing funding preserves the parent coin reserve and verifies it before travel', async () => {
    const { resolver, inventory, equipment } = fixture();
    const coins = { name: 'Coins', id: 995, count: 17 };
    inventory.push(coins);
    const visit = spyOn(route, 'openTenzingHut').mockResolvedValue(undefined);
    spyOn(shared, 'talk').mockResolvedValue(undefined);
    spyOn(shared, 'continueDialog').mockResolvedValue(undefined);
    const requests: number[] = [];
    const funding = { reserveCoins: 10, fund: async (target: number) => { requests.push(target); } };
    await expect(resolver.ensureClimbingBoots({ funding, bankChecked: true })).rejects.toThrow('funding unconfirmed');
    expect(requests).toEqual([22]);
    expect(visit).not.toHaveBeenCalled();
    coins.count = 22;
    await resolver.ensureClimbingBoots({ funding, bankChecked: true });
    expect(visit).toHaveBeenCalledTimes(1);
    expect(requests).toEqual([22]);
    expect(equipment[0]?.id).toBe(3105);
});

test('Troll Stronghold counts carried bread and restores boot money after food purchases', async () => {
    const { ctx, inventory, equipment, resolver } = fixture();
    inventory.push({ name: 'Bread', id: 2309, count: 2 }, { name: 'Coins', id: 995, count: 12 });
    const order: string[] = [];
    const melee = spyOn(resolver, 'ensureMeleeKit').mockResolvedValue(undefined);
    spyOn(resolver, 'ensureFood').mockImplementation(async target => {
        order.push('food ' + target);
        inventory.pop();
        inventory.push({ name: 'Trout', id: 333, count: 18 });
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
    expect(order).toEqual(['food 18', 'coins 12', 'Tenzing']);
    expect(equipment[0]?.id).toBe(3105);
    expect(melee).toHaveBeenCalledWith(expect.objectContaining({ protectedSlots: [10] }));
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
    equipment.push({ name: 'Iron chainbody', id: 1101, count: 1, slot: 4 });
    inventory.push({ name: 'Trout', id: 333, count: 20 });
    (source === 'carried' ? inventory : bank).push({ name: 'Steel claws', id: 3097, count: 1,
        optionsWithIndex: [{ text: 'Wield', opIndex: 1 }] });
    const open = spyOn(shared, 'openNearestQuestBank').mockResolvedValue(undefined);
    const prepare = spyOn(shared, 'prepareQuestStep').mockResolvedValue(undefined);
    await prepareDeparture(ctx);
    expect(equipment.find(item => item.slot === 3)?.name).toBe('Steel claws');
    expect(prepare.mock.calls.every(([, options]) => options.keep?.test('Steel claws'))).toBeTrue();
    expect(open).toHaveBeenCalledTimes(source === 'banked' ? 2 : 1);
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

// The failed run was on floor 2 before the prison key. Simulate each verified
// passage, including the guarded return across the thrower pass and Dad's gate.
test('the upstairs checkpoint has a retreat to the supply area without entering the locked prison', async () => {
    const { ctx, player, equipment } = fixture();
    Object.assign(player, { worldX: 2826, worldZ: 10086, level: 2 });
    equipment.push({ name: 'Climbing boots', id: 3105, count: 1, slot: 10 });
    const read = spyOn(toolkit, 'toolkitJournal').mockRejectedValue(new Error('Journal unavailable during travel'));
    const reverse = spyOn(trollPass, 'crossThrowerTrolls').mockResolvedValue(undefined);
    const legs = [
        { id: 3774, landing: [2840, 3690, 0] },
        { id: 3757, landing: [2907, 10035, 0] },
        { id: 3758, landing: [2904, 3643, 0] },
        { id: 3785, landing: [2916, 3628, 0] },
        { id: 3782, landing: [2896, 3618, 0] },
        { id: 3790, landing: [2877, 3622, 0] },
        { id: 3791, landing: [2858, 3626, 0] },
        { id: 3748, landing: [2856, 3611, 0] },
        { id: 3730, landing: [2817, 3561, 0] },
        { id: [3746, 1532], landing: [2820, 3557, 0] },
    ];
    const cross = spyOn(route, 'crossAt').mockImplementation(async (_, _stand, _tile, id, landed) => {
        const leg = legs.shift()!;
        expect(id).toEqual(leg.id);
        const [worldX, worldZ, level] = leg.landing;
        Object.assign(player, { worldX, worldZ, level });
        expect(landed()).toBeTrue();
    });
    spyOn(route, 'leaveTenzingHut').mockImplementation(async () => {
        Object.assign(player, { worldX: 2825, worldZ: 3555 });
    });
    await returnSouthForSupplies(ctx, true);
    expect(read).not.toHaveBeenCalled();
    expect(cross).toHaveBeenCalledTimes(10);
    expect(legs).toHaveLength(0);
    expect(reverse).toHaveBeenCalledWith(ctx, 'east');
});

test.each([false, true])('north climb takes the stile and checks life (changed=%s)', async changed => {
    const { ctx, player } = fixture();
    spyOn(route, 'openTenzingHut').mockImplementation(async () => {
        Object.assign(player, { worldX: 2820, worldZ: 3557 });
    });
    const routeIds: unknown[] = [];
    spyOn(route, 'crossAt').mockImplementation(async (_, _stand, _tile, id, landed) => {
        routeIds.push(id);
        Object.assign(player, id === 3730 ? { worldX: 2817, worldZ: 3564, lifeId: changed ? 2 : 1 } :
            { worldX: 2820, worldZ: 3558 });
        expect(landed()).toBeTrue();
    });
    const crossed = crossTenzingRoute(ctx, 'north');
    if (changed) await expect(crossed).rejects.toThrow('same living player');
    else await crossed;
    expect(routeIds).toEqual([[3746, 1532], 3730]);
});

test('an unconfirmed Dad checkpoint does not attempt the north gate', async () => {
    const { ctx, player } = fixture();
    Object.assign(player, { worldX: 2904, worldZ: 3643, level: 0 });
    const read = spyOn(toolkit, 'toolkitJournal').mockRejectedValue(new Error('Journal unavailable during travel'));
    const cross = spyOn(route, 'crossAt').mockRejectedValue(new Error('Unexpected crossing'));
    await expect(returnSouthForSupplies(ctx, false)).rejects.toThrow('Dad has not surrendered');
    expect(read).not.toHaveBeenCalled();
    expect(cross).not.toHaveBeenCalled();
});


test('General gear upgrades a wielded pickaxe and equips banked armour without replacing climbing boots', async () => {
    const { ctx, equipment, bank } = fixture();
    equipment.push({ name: 'Rune pickaxe', id: 1275, count: 1, slot: 3 },
        { name: 'Climbing boots', id: 3105, count: 1, slot: 10 });
    bank.push(...[
        { name: 'Rune scimitar', id: 1333, count: 1, optionsWithIndex: [{ text: 'Wield', opIndex: 1 }] },
        { name: 'Rune platelegs', id: 1079, count: 1, optionsWithIndex: [{ text: 'Wear', opIndex: 1 }] },
        { name: 'Rune boots', id: 4131, count: 1, optionsWithIndex: [{ text: 'Wear', opIndex: 1 }] },
    ]);
    spyOn(shared, 'openNearestQuestBank').mockResolvedValue(undefined);
    spyOn(ctx.sdk, 'getState').mockImplementation(() => ({ inventory: ctx.sdk.getInventory() }) as never);
    Object.assign(ctx.sdk, { waitForCondition: async (predicate: (state: unknown) => boolean) => {
        const state = ctx.sdk.getState();
        if (!predicate(state)) throw new Error('Unverified equipment displacement');
        return state;
    } });
    await prepareGeneralGear(ctx);
    expect(equipment.find(i => i.slot === 3)?.name).toBe('Rune scimitar');
    expect(equipment.find(i => i.slot === 7)?.name).toBe('Rune platelegs');
    expect(equipment.find(i => i.slot === 10)?.name).toBe('Climbing boots');
});

test('General protection uses the existing banked Prayer trainer only for a deficit', async () => {
    const { ctx, levels } = fixture();
    levels.set('Prayer', 40);
    spyOn(shared, 'openNearestQuestBank').mockResolvedValue(undefined);
    const train = spyOn(activity, 'advanceBankedRequirement').mockImplementation(async (_, requirements) => {
        expect(requirements).toEqual([{ type: 'level', skill: 'Prayer', level: 43 }]);
        levels.set('Prayer', 43);
        return true;
    });
    await ensureGeneralProtection(ctx);
    await ensureGeneralProtection(ctx);
    expect(train).toHaveBeenCalledTimes(1);
});

test('General exit crosses the portal and verifies the same life out of combat', async () => {
    const { ctx, player } = fixture();
    Object.assign(player, { worldX: 2826, worldZ: 10086, level: 2 });
    player.combat.inCombat = true;
    const cross = spyOn(route, 'crossAt').mockImplementation(async (_, _stand, _tile, id, landed) => {
        expect(id).toBe(3774);
        Object.assign(player, { worldX: 2840, worldZ: 3690, level: 0 });
        player.combat.inCombat = false;
        expect(landed()).toBeTrue();
    });
    Object.assign(ctx.sdk, { waitForCondition: async (predicate: (state: unknown) => boolean) => {
        const state = ctx.sdk.getState();
        if (!predicate(state)) throw new Error('Unverified exit');
        return state;
    } });
    await escapeGeneral(ctx);
    expect(cross).toHaveBeenCalledTimes(1);
    expect(player.lifeId).toBe(1);
});

test('General retreat needs the same life and a clear combat target despite the client cooldown', async () => {
    const { ctx, player } = fixture();
    Object.assign(player, { worldX: 2840, worldZ: 3690, level: 0 });
    Object.assign(player.combat, { inCombat: true, targetType: 'npc', targetIndex: 42, lastDamageTick: 96 });
    Object.assign(ctx.sdk, { waitForCondition: async (safe: (state: unknown) => boolean) => {
        const state = ctx.sdk.getState()!;
        expect(safe(state)).toBeFalse();
        Object.assign(player.combat, { targetType: 'none', targetIndex: -1 });
        expect(safe(state)).toBeFalse();
        Object.assign(player.combat, { lastDamageTick: 91 });
        expect(safe({ ...state, player: { ...player, lifeId: 2 } })).toBeFalse();
        expect(safe(state)).toBeTrue();
        return state;
    } });
    await escapeGeneral(ctx);
});

test('unavailable Protect from Melee prevents stronghold entry', async () => {
    const { ctx, player, levels, prayer } = fixture();
    Object.assign(player, { worldX: 2876, worldZ: 3693, level: 0 });
    levels.set('Prayer', 40);
    prayer.prayerPoints = 40;
    spyOn(trollPass, 'crossThrowerTrolls').mockResolvedValue(undefined);
    spyOn(route, 'travel').mockResolvedValue(undefined);
    const cross = spyOn(route, 'crossAt').mockRejectedValue(new Error('Unsafe entry'));
    await expect(getPrisonKey(ctx, true)).rejects.toBeInstanceOf(combat.QuestFightRetreated);
    expect(cross).not.toHaveBeenCalled();
});

test('a protected entry with the key held descends before removing the overhead', async () => {
    const { ctx, inventory, player, prayer, levels } = fixture();
    Object.assign(player, { worldX: 2876, worldZ: 3693, level: 0 });
    levels.set('Prayer', 43);
    inventory.push({ name: 'Prison key', id: 3135, count: 1 });
    const overhead = PRAYER_INDICES.protect_from_melee;
    Object.assign(ctx.bot, {
        activatePrayer: async () => { prayer.activePrayers[overhead] = true; return { success: true }; },
        deactivatePrayer: async () => { prayer.activePrayers[overhead] = false; return { success: true }; },
    });
    spyOn(trollPass, 'crossThrowerTrolls').mockResolvedValue(undefined);
    const approach = spyOn(route, 'travel').mockImplementation(async (_, tile) => {
        expect(prayer.activePrayers[overhead]).toBeFalse();
        expect(tile).toEqual([2840, 3690]);
        Object.assign(player, { worldX: tile[0], worldZ: tile[1] });
    });
    const legs: number[] = [];
    spyOn(route, 'crossAt').mockImplementation(async (_, _stand, _tile, id, landed) => {
        expect(prayer.activePrayers[overhead]).toBeTrue();
        legs.push(id as number);
        Object.assign(player, id === 3771 ? { worldX: 2837, worldZ: 10090, level: 2 } :
            { worldX: 2841, worldZ: 10108, level: 1 });
        expect(landed()).toBeTrue();
    });
    await getPrisonKey(ctx, true);
    expect(legs).toEqual([3771, 3789]);
    expect(approach).toHaveBeenCalledTimes(1);
    expect(prayer.activePrayers[overhead]).toBeFalse();
});

// Latest hosted failure: same living player, Prayer 43/0, west of the
// throwers at (2876,3693), with enough food but no potion.
test('depleted eastbound retreat keeps moving, checks damage and eats urgently', async () => {
    const { ctx, player, prayer, levels, inventory } = fixture();
    Object.assign(player, { worldX: 2876, worldZ: 3693 });
    levels.set('Prayer', 43);
    prayer.prayerPoints = 0;
    for (let i = 0; i < 13; i++) inventory.push({ name: 'Shark', id: 385, count: 1 });
    spyOn(route, 'travel').mockResolvedValue(undefined);
    const legs: number[][] = [];
    let meals = 0;
    Object.assign(ctx.bot, {
        walkTo: async (x: number, z: number, tolerance: number, options: { timeout: number }) => {
            expect(tolerance).toBe(0);
            expect(options.timeout).toBe(2000);
            legs.push([x, z]);
            Object.assign(player, { worldX: x, worldZ: z, hp: player.hp - 30 });
            return { success: true };
        },
        eatFood: async (_: unknown, options: { urgent: boolean }) => {
            expect(options.urgent).toBeTrue();
            meals++;
            inventory.pop();
            player.hp = Math.min(player.hp + 20, player.maxHp);
            return { success: true };
        },
    });
    await trollPass.crossThrowerTrolls(ctx, 'east');
    expect(legs).toEqual([[2886, 3702], [2897, 3702], [2905, 3699], [2913, 3688]]);
    expect(meals).toBe(3);
    expect(player.hp).toBe(39);
    expect(player.lifeId).toBe(1);
});

test('depleted eastbound retreat refuses exposure without a food reserve', async () => {
    const { ctx, player, prayer, levels, inventory } = fixture();
    Object.assign(player, { worldX: 2876, worldZ: 3693 });
    levels.set('Prayer', 43);
    prayer.prayerPoints = 0;
    inventory.push({ name: 'Shark', id: 385, count: 1 });
    spyOn(route, 'travel').mockResolvedValue(undefined);
    await expect(trollPass.crossThrowerTrolls(ctx, 'east')).rejects.toThrow('at least eight pieces of food');
    expect(player.worldX).toBe(2876);
});

test('resume in the hut and finish a second knock before retrying Tenzing', async () => {
    const { ctx, player } = fixture();
    Object.assign(player, { worldX: 2822, worldZ: 3555 });
    const leave = spyOn(route, 'leaveTenzingHut').mockRejectedValue(new Error('already inside'));
    let door = false;
    Object.assign(ctx.sdk, {
        getDialog: () => ({ isOpen: door }),
        waitForCondition: async (check: () => boolean) => { expect(check()).toBeTrue(); },
    });
    const talk = spyOn(shared, 'talk').mockImplementation(async () => {
        expect(route.inTenzingHut(ctx)).toBeTrue();
        if (talk.mock.calls.length === 1) {
            player.worldX = 2823;
            door = true;
            throw new Error('No path to (2820, 3556) from (2823, 3555): no waypoints');
        }
    });
    const knock = spyOn(shared, 'continueDialog').mockImplementation(async () => {
        door = false;
        player.worldX = 2822;
    });
    await meetTenzing(ctx);
    expect(talk).toHaveBeenCalledTimes(2);
    expect(knock).toHaveBeenCalledTimes(1);
    expect(leave).not.toHaveBeenCalled();
});


test('lost certificate and boots require a confirmed handover before Tenzing can replace the boots', async () => {
    const { ctx, inventory } = fixture();
    inventory.push({ name: 'Iron bar', id: 2351, count: 1 });
    const visits: string[] = [];
    spyOn(route, 'reachDenulth').mockResolvedValue(undefined);
    spyOn(route, 'travel').mockResolvedValue(undefined);
    spyOn(route, 'openTenzingHut').mockResolvedValue(undefined);
    spyOn(route, 'leaveTenzingHut').mockResolvedValue(undefined);
    spyOn(toolkit, 'toolkitJournal').mockImplementation(async () => {
        visits.push('journal');
        return 'I have given Dunstan the certificate';
    });
    spyOn(shared, 'talk').mockImplementation(async (_, npc) => {
        const name = ['Denulth', 'Dunstan', 'Tenzing'].find(n => npc instanceof RegExp && npc.test(n))!;
        visits.push(name);
        if (name === 'Denulth') inventory.push({ name: 'Certificate', id: 3114, count: 1 });
        else if (name === 'Tenzing') inventory.push({ name: 'Climbing boots', id: 3105, count: 1 });
        else if (inventory.at(-1)?.id === 3114) inventory.pop();
        else {
            expect(inventory.map(i => i.id)).toEqual([2351, 3105]);
            inventory.splice(0, 2, { name: 'Spiked boots', id: 3107, count: 1 });
        }
    });
    await obtainSpikedBoots(ctx, 4);
    await obtainSpikedBoots(ctx, 5);
    expect(visits).toEqual(['Denulth', 'Dunstan', 'journal', 'Tenzing', 'Dunstan']);
    expect(inventory.map(i => i.id)).toEqual([3107]);
});

test('a missing certificate must be recovered before committing boots or iron', async () => {
    const { ctx, inventory } = fixture();
    inventory.push({ name: 'Climbing boots', id: 3105, count: 1 }, { name: 'Iron bar', id: 2351, count: 1 });
    spyOn(route, 'reachDenulth').mockResolvedValue(undefined);
    const talk = spyOn(shared, 'talk').mockResolvedValue(undefined);
    await expect(obtainSpikedBoots(ctx, 4)).rejects.toThrow('Denulth did not return');
    expect(talk).toHaveBeenCalledTimes(1);
    expect(inventory.map(i => i.id)).toEqual([3105, 2351]);
});

test('an unchanged certificate journal stops recovery before asking Tenzing for boots', async () => {
    const { ctx, inventory } = fixture();
    inventory.push({ name: 'Iron bar', id: 2351, count: 1 }, { name: 'Certificate', id: 3114, count: 1 });
    spyOn(route, 'travel').mockResolvedValue(undefined);
    const tenzing = spyOn(route, 'openTenzingHut').mockResolvedValue(undefined);
    const denulth = spyOn(route, 'reachDenulth').mockResolvedValue(undefined);
    spyOn(shared, 'talk').mockImplementation(async () => { inventory.pop(); });
    spyOn(toolkit, 'toolkitJournal').mockResolvedValue('Denulth gave me a certificate');
    await expect(obtainSpikedBoots(ctx, 4)).rejects.toThrow('Dunstan has not accepted');
    expect(tenzing).not.toHaveBeenCalled();
    expect(denulth).not.toHaveBeenCalled();
    expect(inventory.map(item => item.id)).toEqual([2351]);
});

test('the smith exchange reuses worn spiked boots instead of repeating the handover', async () => {
    const { ctx, inventory, equipment } = fixture();
    equipment.push({ name: 'Spiked boots', id: 3107, count: 1, slot: 10 });
    const talk = spyOn(shared, 'talk').mockResolvedValue(undefined);
    Object.assign(ctx.bot, { unequipItem: async () => {
        inventory.push(...equipment.splice(0));
        return { success: true };
    } });
    await obtainSpikedBoots(ctx, 5);
    expect(talk).not.toHaveBeenCalled();
    expect(inventory.map(item => item.id)).toEqual([3107]);
    expect(equipment).toHaveLength(0);
});
