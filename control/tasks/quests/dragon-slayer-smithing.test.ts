import { expect, test } from 'bun:test';
import { makeShipNails } from './dragon-slayer-smithing';
import type { QuestContext } from './shared';

test.each([
    { steel: 6, iron: 0, coal: 0, casts: 0 },
    { steel: 4, iron: 2, coal: 4, casts: 2 },
])('ship nails use carried bars and ore without Mining or a pickaxe', async ({ steel, iron, coal, casts }) => {
    const inventory = new Map([['Nails', 0], ['Steel bar', steel], ['Iron ore', iron], ['Coal', coal]]);
    const player = { worldX: 2975, worldZ: 3368, level: 0, isDead: false };
    let smelted = 0;
    const ctx = {
        sdk: {
            getState: () => ({ player }),
            getSkill: (name: string) => ({ baseLevel: name === 'Smithing' ? 34 : 1 }),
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
                return { success: true };
            },
            waitForCondition: async (predicate: () => boolean) => { expect(predicate()).toBe(true); },
            waitForTicks: async () => {},
            getDialog: () => ({ isOpen: false }),
        },
        bot: {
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
