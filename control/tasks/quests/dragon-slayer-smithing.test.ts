import { expect, test } from 'bun:test';
import { collectShipOre, makeShipNails } from './dragon-slayer-smithing';
import type { QuestContext } from './shared';

test.each([
    { steel: 6, iron: 0, coal: 0, casts: 0 },
    { steel: 4, iron: 2, coal: 4, casts: 2 },
])('ship nails use carried bars and ore without Mining or a pickaxe', async ({ steel, iron, coal, casts }) => {
    const inventory = new Map([['Nails', 0], ['Steel bar', steel], ['Iron ore', iron], ['Coal', coal]]);
    const player = { worldX: 2975, worldZ: 3368, level: 0, isDead: false, hp: 99, lifeId: 1 };
    let smelted = 0;
    const state = () => ({
        player, inGame: true, tick: 1, dialog: { isOpen: false }, gameMessages: [],
        inventory: [2353, 440, 453].map((id, slot) => ({
            id, slot, count: inventory.get(['Steel bar', 'Iron ore', 'Coal'][slot]!)!,
        })).filter(item => item.count > 0).concat([{ id: 1535, slot: 4, count: 1 }]),
    });
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 0,
            getSkill: (name: string) => ({ baseLevel: name === 'Smithing' ? 34 : 1, level: name === 'Smithing' ? 34 : 1 }),
            countInventoryItems: (matcher: RegExp) => Array.from(inventory)
                .reduce((total, [name, count]) => total + (matcher.test(name) ? count : 0), 0),
            findInventoryItem: (matcher: RegExp) => {
                const entry = Array.from(inventory.keys()).find(name => matcher.test(name));
                return entry && { name: entry, slot: 1 };
            },
            scanNearbyLocs: async () => [{ id: 2781, x: 2975, z: 3368 }],
            sendUseItemOnLoc: async () => {
                expect(inventory.get('Coal')).toBeGreaterThanOrEqual(2);
                expect(inventory.get('Iron ore')).toBeGreaterThanOrEqual(1);
                inventory.set('Coal', inventory.get('Coal')! - 2);
                inventory.set('Iron ore', inventory.get('Iron ore')! - 1);
                inventory.set('Steel bar', inventory.get('Steel bar')! + 1);
                smelted++;
                if (smelted === 1) return { success: false, reason: 'timeout', message: 'Timed out' };
                return { success: true };
            },
            waitForCondition: async (predicate: (s: unknown) => boolean) => { expect(predicate(state())).toBe(true); },
            waitForTicks: async () => {},
            getDialog: () => ({ isOpen: false }),
        },
        bot: {
            dismissBlockingUI: async () => {},
            walkTo: async (x: number, z: number) => {
                Object.assign(player, { worldX: x, worldZ: z });
                return { success: true };
            },
            smithAtAnvil: async (product: string) => {
                expect(product).toBe('steel nails');
                inventory.set('Steel bar', inventory.get('Steel bar')! - 1);
                inventory.set('Nails', inventory.get('Nails')! + 2);
                return { success: true };
            },
        },
    } as unknown as QuestContext;

    await makeShipNails(ctx);
    expect(smelted).toBe(casts);
    expect(inventory.get('Nails')).toBe(12);
});

test('ship kit uses the shared ore provider and stops at the carried target', async () => {
    const map = { id: 1535, count: 1 };
    const bag = [map, { id: 453, count: 1 }, { id: 1265, count: 1 }];
    const player = { worldX: 2910, worldZ: 3364, level: 0, isDead: false, lifeId: 1, hp: 99 };
    let swings = 0;
    const ctx = {
        sdk: {
            getState: () => ({ player, inGame: true, tick: 5 }), getInventory: () => bag,
            countInventoryItems: () => bag.filter(item => item.id === 453).length,
            scanNearbyLocs: async () => [{ id: 2097, x: 2911, z: 3364, reachable: true, distance: 1 }],
        },
        bot: {
            travelTo: async () => ({ success: true }),
            mineRock: async () => {
                swings++;
                bag.push({ id: 453, count: 1 });
                return { success: true };
            },
        },
    } as unknown as QuestContext;
    await collectShipOre(ctx, 'coal', 2);
    await collectShipOre(ctx, 'coal', 2);
    expect(swings).toBe(1);
    expect(bag).toContain(map);
});
