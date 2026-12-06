import { expect, test } from 'bun:test';
import { leaveTemple } from './temple-of-ikov';
import type { QuestContext } from './shared';

test.each([
    ['east of the bridge', 2651],
    ['west of the bridge', 2647],
])('Ikov exits from %s after the fear gate moves the player during a failed approach walk', async (_side, x) => {
    const player = { worldX: x, worldZ: 9828, level: 0, isDead: false };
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
