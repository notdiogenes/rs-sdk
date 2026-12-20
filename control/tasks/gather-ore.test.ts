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

// #216. A swing timed out locally, then the ore arrived during a retry.
for (const delivery of ['scan', 'route', 'walk', 'rescan']) {
    test(`a late copper award during ${delivery} cancels the next mining click`, async () => {
        const player = { worldX: 3285, worldZ: 3365, level: 0, hp: 10, lifeId: 1, isDead: false };
        let clicks = 0;
        const bag: { id: number; count: number }[] = [];
        function deliver(step: string) {
            if (clicks === 1 && step === delivery) bag.push({ id: 436, count: 1 });
        }
        const ctx = {
            sdk: {
                getState: () => ({ tick: 86, inGame: true, player }),
                getInventory: () => bag,
                waitForTicks: async () => {},
                scanNearbyLocs: async (radius: number) => {
                    deliver(radius === 10 ? 'scan' : 'rescan');
                    return [{ id: 2090, x: 3287, z: 3365, distance: 2, reachable: true }];
                },
                canRouteToTile: async () => { deliver('route'); return true; },
            },
            bot: {
                travelTo: async () => ({ success: true }),
                walkTo: async () => { deliver('walk'); return { success: true }; },
                mineRock: async () => {
                    if (++clicks > 1) throw new Error('Duplicate mining dispatch');
                    return { success: false, reason: 'timeout', message: 'Still mining' };
                },
            },
        } as unknown as ScriptContext;
        await gatherOre(ctx, 'copper', 1, () => false, {});
        expect(clicks).toBe(1);
        expect(bag).toEqual([{ id: 436, count: 1 }]);
    });
}

// #216. A healthy vein can take more than 120 ticks to fill a load.
// The SDK's success flag alone cannot establish inventory progress.
for (const productive of [true, false]) {
    test(productive ? 'stay at a productive site across slow awards' : 'leave a site with no inventory gains', async () => {
        const player = { worldX: 3285, worldZ: 3365, level: 0, hp: 10, lifeId: 1 };
        let tick = 10, visits = 0, swings = 0;
        const bag: { id: number; count: number }[] = [];
        const ctx = {
            sdk: {
                getState: () => ({ player, tick }),
                getInventory: () => bag,
                waitForTicks: async (ticks: number) => { tick += ticks; },
                scanNearbyLocs: async () => [{ id: 2090, x: 3286, z: 3365, distance: 1 }],
            },
            bot: {
                travelTo: async () => { visits++; return { success: true }; },
                mineRock: async () => {
                    tick += 65;
                    if (++swings > 6) throw new Error('Did not fall back');
                    if (productive || visits > 1) bag.push({ id: 436, count: 1 });
                    return { success: true, message: 'Mining' };
                },
            },
        } as unknown as ScriptContext;
        await gatherOre(ctx, 'copper', 4);
        expect(bag.length).toBe(4);
        expect(visits).toBe(productive ? 1 : 2);
        expect(swings).toBe(productive ? 4 : 6);
    });
}
