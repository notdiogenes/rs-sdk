import { expect, test } from 'bun:test';
import { insideLucienHouse, leaveTemple } from './temple-of-ikov';
import { finishWarriorKit, stockWarriorFood, stockWarriorKit } from './temple-of-ikov-supplies';
import type { QuestContext } from './shared';

test('Ikov resumes on the whole Lucien floor and approaches from the exterior', async () => {
    const map = await Bun.file(new URL('../../../server/content/maps/m49_54.jm2', import.meta.url)).text();
    const floor = new Set((map.split('==== LOC ====')[0] ?? '').split('\n')
        .filter(row => row.split(' ').includes('f4')).map(row => row.split(':')[0]));
    expect(insideLucienHouse(3172, 3478, 0)).toBe(true);
    expect(insideLucienHouse(3176, 3473, 0)).toBe(false);
    expect(insideLucienHouse(3176, 3476, 1)).toBe(false);
    for (let x = 35; x <= 46; x++) {
        for (let z = 17; z <= 25; z++) {
            expect(insideLucienHouse(49 * 64 + x, 54 * 64 + z, 0)).toBe(floor.has(`0 ${x} ${z}`));
        }
    }
});

test.each([
    ['east of the bridge', 2651],
    ['west of the bridge', 2647],
])('Ikov exits from %s after the fear gate moves the player during a failed approach walk', async (_side, x) => {
    const player = { worldX: x, worldZ: 9828, level: 0, isDead: false, runWeight: -4 };
    const west = x === 2647;
    const walks: [number, number][] = [];
    const interactions: number[] = [];
    let bridgeSettled = false;
    const ctx = {
        bot: {
            walkTo: async (x: number, z: number) => {
                walks.push([x, z]);
                if (x === 2662 && z === 9817) {
                    expect(bridgeSettled).toBe(west);
                    Object.assign(player, { worldX: 2662, worldZ: 9814 });
                    return { success: false, message: 'The same route made no lasting progress.' };
                }
                Object.assign(player, { worldX: x, worldZ: z });
                return { success: true, message: 'Arrived' };
            },
        },
        sdk: {
            getState: () => ({ player }),
            getInventory: () => [],
            getEquipment: () => [],
            sendWalk: async (x: number, z: number, running: boolean) => {
                expect([x, z, running]).toEqual([2648, 9828, false]);
                Object.assign(player, { worldX: 2651, worldZ: 9828 });
                return { success: true };
            },
            waitForTicks: async () => { bridgeSettled = true; },
            scanNearbyLocs: async () => player.worldZ === 9805 ? [{ id: 1755, x: 2677, z: 9805, level: 0 }] : [],
            sendInteractLoc: async (_x: number, _z: number, id: number) => {
                interactions.push(id);
                Object.assign(player, { worldX: 2676, worldZ: 3405 });
                return { success: true };
            },
        },
    } as unknown as QuestContext;

    await leaveTemple(ctx);

    expect(walks).toEqual(west ? [[2647, 9828], [2662, 9817], [2677, 9805]] : [[2662, 9817], [2677, 9805]]);
    expect(interactions).toEqual([1755]);
    expect(player.worldZ).toBe(3405);
});

test.each([
    [true, 33],
    [false, 225],
])('Ikov restocks at the bank from A Wanderer’s loadout with boots ready %s', async (bootsReady, depositId) => {
    const inventory = [
        ...Array.from({ length: 20 }, () => ({ id: 225, name: 'Limpwurt root', count: 1 })),
        ...Array.from({ length: 3 }, () => ({ id: 385, name: 'Shark', count: 1 })),
        { id: 864, name: 'Bronze knife', count: 122 },
        { id: 78, name: 'Ice arrows', count: 4 },
        { id: 946, name: 'Knife', count: 1 },
        { id: 33, name: 'Lit candle', count: 1 },
    ].map((item, slot) => ({ ...item, slot, optionsWithIndex: [] }));
    const deposits: number[] = [];
    let open = false;
    let visits = 0;
    const ctx = {
        sdk: {
            getState: () => ({ player: { hp: 99, maxHp: 99, lifeId: 1, isDead: false } }),
            getInventory: () => inventory,
            getEquipment: () => bootsReady ? [{ id: 89, count: 1 }] : [],
            isBankOpen: () => open,
            getBankItems: () => [{ id: 385, count: 50 }],
        },
        bot: {
            openBank: async () => { visits++; open = true; return { success: true }; },
            closeBank: async () => { open = false; return { success: true }; },
            depositItem: async (item: typeof inventory[number]) => {
                deposits.push(item.id);
                inventory.splice(inventory.indexOf(item), 1);
                return { success: true };
            },
            withdrawItem: async (item: { id: number }, amount: number) => {
                expect([item.id, amount]).toEqual([385, 1]);
                inventory.push({ id: 385, name: 'Shark', count: 1, slot: 27, optionsWithIndex: [] });
                return { success: true };
            },
        },
    } as unknown as QuestContext;

    await stockWarriorFood(ctx, false, true);

    expect(deposits).toEqual([depositId]);
    expect(inventory.filter(item => item.id === 385)).toHaveLength(4);
    expect(inventory.filter(item => item.id === 225)).toHaveLength(bootsReady ? 20 : 19);
    expect(visits).toBe(1);
    expect(open).toBe(false);
});

function warriorRestock(worn: number, carried: number, loseOnFood = false) {
    const inventory = Array.from({ length: 19 }, () => ({ id: 2309, count: 1, name: 'Bread' }));
    if (carried) inventory.push({ id: 864, count: carried, name: 'Bronze knife' });
    const equipment = [{ id: 78, count: 3 }, { id: 89, count: 1 }];
    if (worn) equipment.push({ id: 864, count: worn });
    const transfers: number[][] = [];
    const player = { lifeId: 1, isDead: false, combat: { inCombat: false }, hp: 99, maxHp: 99 };
    let bank = false;
    const ctx = {
        sdk: {
            getState: () => ({ inGame: true, player }), getStateAge: () => 0,
            getInventory: () => inventory, getEquipment: () => equipment, isBankOpen: () => bank,
            getBankItems: () => [{ id: 2309, count: 20 }, { id: 864, count: 200 }],
        },
        bot: {
            openBank: async () => { bank = true; return { success: true }; },
            closeBank: async () => { bank = false; return { success: true }; },
            withdrawItem: async ({ id }: { id: number }, amount: number) => {
                expect(bank).toBe(true);
                transfers.push([id, amount]);
                if (loseOnFood && id === 2309) equipment.splice(2);
                if (id === 864) inventory.push({ id, count: amount, name: 'Bronze knife' });
                else for (let i = 0; i < amount; i++) inventory.push({ id, count: 1, name: 'Bread' });
                return { success: true };
            },
        },
    } as unknown as QuestContext;
    return { ctx, transfers, inventory, player, equipment, bank: () => bank };
}

test('Ikov replaces knives lost while obtaining food before returning to the Warrior', async () => {
    const run = warriorRestock(16, 0, true);
    await stockWarriorKit(run.ctx, true, 'knives');
    expect(run.transfers).toEqual([[2309, 1], [864, 200]]);
    expect(run.equipment.map(i => i.id)).toEqual([78, 89]);
    expect(run.bank()).toBe(false);
});

test('Ikov counts both worn and carried knives and only withdraws the deficit', async () => {
    const run = warriorRestock(9, 7);
    await stockWarriorKit(run.ctx, true, 'knives');
    expect(run.transfers).toEqual([[2309, 1], [864, 184]]);
});

test('Ikov keeps a sufficient equipped reserve and skips knives entirely on the bow route', async () => {
    for (const style of ['knives', 'bow'] as const) {
        const run = warriorRestock(style === 'bow' ? 0 : 20, 0);
        await stockWarriorKit(run.ctx, true, style);
        expect(run.transfers).toEqual([[2309, 1]]);
    }
});

test('Ikov refuses a changed life before replenishing knives', async () => {
    const run = warriorRestock(0, 0);
    const close = run.ctx.bot.closeBank;
    run.ctx.bot.closeBank = async () => { run.player.lifeId++; return close(); };
    await expect(stockWarriorKit(run.ctx, true, 'knives')).rejects.toThrow('same living player');
    expect(run.transfers).toEqual([[2309, 1]]);
});

test('Ikov stops after two incomplete resupply passes instead of cycling back into the Warrior', async () => {
    const run = warriorRestock(0, 0);
    // Repeatedly lose six meals during the weapon check after food resupply.
    const equipment = run.ctx.sdk.getEquipment;
    run.ctx.sdk.getEquipment = () => {
        if (run.transfers.length >= 2 && run.inventory.length === 21) run.inventory.splice(0, 6);
        return equipment();
    };
    await expect(stockWarriorKit(run.ctx, true, 'knives')).rejects.toThrow('two resupply passes');
    expect(run.transfers).toEqual([[2309, 1], [864, 200], [2309, 6]]);
});

test('Ikov retreats before healing damage taken while collecting meals and rechecks ammunition', async () => {
    const run = warriorRestock(96, 0);
    run.inventory.push({ id: 2309, count: 1, name: 'Bread' });
    Object.assign(run.player, { hp: 85, worldX: 2653, worldZ: 3308, level: 0 });
    run.player.combat.inCombat = true;
    const events: string[] = [];
    Object.assign(run.ctx.bot, {
        dismissBlockingUI: async () => {},
        travelTo: async () => {
            events.push('retreat');
            run.player.combat.inCombat = false;
            return { success: true };
        },
        eatFood: async () => {
            events.push('eat');
            run.inventory.pop();
            run.player.hp += 5;
            return { success: true };
        },
    });
    Object.assign(run.ctx.sdk, { waitForTicks: async () => {} });
    expect(await finishWarriorKit(run.ctx, true, 'knives')).toEqual({
        ready: true, hp: 90, knives: 96, meals: 19, missing: [],
    });
    expect(events).toEqual(['retreat', 'eat']);
});

test('Ikov reports the HP deficit without eating the last departure meal', async () => {
    const run = warriorRestock(96, 0);
    run.inventory.length = 15;
    run.player.hp = 85;
    expect(await finishWarriorKit(run.ctx, true, 'knives')).toEqual({
        ready: false, hp: 85, knives: 96, meals: 15, missing: ['HP 85/90'],
    });
});
