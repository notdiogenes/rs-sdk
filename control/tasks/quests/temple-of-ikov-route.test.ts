import { expect, test } from 'bun:test';
import { leaveTemple } from './temple-of-ikov';
import { stockWarriorFood } from './temple-of-ikov-supplies';
import type { QuestContext } from './shared';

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
