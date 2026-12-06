import { expect, test } from 'bun:test';
import { leaveTemple } from './temple-of-ikov';
import type { QuestContext } from './shared';

test('Ikov continues to the ladder after the fear gate moves the player during a failed approach walk', async () => {
    const player = { worldX: 2651, worldZ: 9828, level: 0, isDead: false };
    const walks: [number, number][] = [];
    const interactions: number[] = [];
    const ctx = {
        bot: {
            walkTo: async (x: number, z: number) => {
                walks.push([x, z]);
                if (x === 2662 && z === 9817) {
                    Object.assign(player, { worldX: 2662, worldZ: 9814 });
                    return { success: false, message: 'The same route made no lasting progress.' };
                }
                Object.assign(player, { worldX: x, worldZ: z });
                return { success: true, message: 'Arrived' };
            },
        },
        sdk: {
            getState: () => ({ player }),
            scanNearbyLocs: async () => player.worldZ === 9805 ? [{ id: 1755, x: 2677, z: 9805, level: 0 }] : [],
            sendInteractLoc: async (_x: number, _z: number, id: number) => {
                interactions.push(id);
                Object.assign(player, { worldX: 2676, worldZ: 3405 });
                return { success: true };
            },
        },
    } as unknown as QuestContext;

    await leaveTemple(ctx);

    expect(walks).toEqual([[2662, 9817], [2677, 9805]]);
    expect(interactions).toEqual([1755]);
    expect(player.worldZ).toBe(3405);
});
