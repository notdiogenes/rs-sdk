import { expect, test } from 'bun:test';
import type { ScriptContext } from '../../sdk/runner';
import { gatherOre } from './gather-ore';

// #209, cast-g1/death-empty. The second scan resolved on the same tick
// as the lethal hit. Checking the tick alone cannot authorize the click.
for (const mutation of [{ hp: 0, isDead: true }, { hp: 0 }, { lifeId: 3 }]) {
    test('coal refuses a stale scan after ' + JSON.stringify(mutation), async () => {
        const player = { worldX: 3303, worldZ: 3300, level: 0, hp: 1, lifeId: 2, isDead: false };
        const scans: number[] = [];
        let clicked = false;
        const ctx = {
            sdk: {
                getState: () => ({ tick: 1177, inGame: true, player }),
                getInventory: () => [],
                scanNearbyLocs: async (radius: number) => {
                    scans.push(radius);
                    if (radius === 5) Object.assign(player, mutation);
                    return [{ id: 2097, x: 3304, z: 3300, distance: 1, reachable: true }];
                },
            },
            bot: {
                travelTo: async () => ({ success: true }),
                mineRock: async () => { clicked = true; throw new Error('stale mining dispatch'); },
            },
        } as unknown as ScriptContext;
        await expect(gatherOre(ctx, 'coal')).rejects.toThrow('Lost player');
        expect(scans).toEqual([10, 5]);
        expect(clicked).toBeFalse();
    });
}
