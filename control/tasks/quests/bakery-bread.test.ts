import { expect, test } from 'bun:test';
import { collectBakeryBread } from './bakery-bread';
import type { QuestContext } from './shared';

function bakery(loaves: number, loot: number[]) {
    const bag = Array.from({ length: loaves }, () => ({ id: 2309, count: 1 }));
    const ctx = {
        sdk: {
            getState: () => null,
            getInventory: () => bag,
            scanNearbyLocs: async () => [{ id: 2561, x: 2667, z: 3310 }],
            sendInteractLoc: async () => {
                const id = loot.shift();
                if (!id) throw new Error('Unexpected extra attempt');
                bag.push({ id, count: 1 });
                return { success: true };
            },
            waitForCondition: async (ready: () => boolean) => ready(),
        },
        bot: {
            walkTo: async () => ({ success: true }),
            dismissBlockingUI: async () => {},
            dropItem: async (item: typeof bag[number]) => {
                bag.splice(bag.indexOf(item), 1);
                return { success: true };
            },
        },
    } as unknown as QuestContext;
    return { ctx, bag };
}

test('Merlin needs one loaf, not cake or chocolate', async () => {
    const { ctx, bag } = bakery(0, [1891, 1901, 2309]);
    await collectBakeryBread(ctx, 1);
    expect(bag.map(item => item.id)).toEqual([2309]);
    await collectBakeryBread(ctx, 1);
});

test('Death Plateau tops up existing bread to ten', async () => {
    const { ctx, bag } = bakery(8, [2309, 2309]);
    await collectBakeryBread(ctx, 10);
    expect(bag.length).toBe(10);
});
