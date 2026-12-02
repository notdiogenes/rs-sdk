import { expect, test } from 'bun:test';
import { minePrinceOre } from './prince-ali-ore';
import type { QuestContext } from './shared';

function tinFixture(rockTiles: [number, number][], availableAt: number) {
    const player = { worldX: 2984, worldZ: 3237, level: 0, lifeId: 1, isDead: false };
    const rocks = rockTiles.map(([x, z], distance) => ({ id: 2094, x, z, reachable: true, distance }));
    const attempts: number[] = [];
    const visited: number[] = [];
    let tick = 0;
    let tin = false;
    const ctx = {
        sdk: {
            getState: () => ({ tick, player }),
            getInventory: () => tin ? [{ id: 438, count: 1 }] : [],
            scanNearbyLocs: async () => (visited.at(-1) ?? -1) >= availableAt ? rocks : [],
            canRouteToTile: async () => true,
            waitForTicks: async (ticks: number) => { tick += ticks; },
        },
        bot: {
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                visited.push(x);
                Object.assign(player, { worldX: x, worldZ: z });
                return { success: true };
            },
            walkTo: async (x: number, z: number) => {
                Object.assign(player, { worldX: x, worldZ: z });
                return { success: true };
            },
            mineRock: async (rock: { x: number }) => {
                attempts.push(rock.x);
                tin = rock.x === rocks.at(-1)?.x;
                return { success: tin, message: tin ? 'Mined tin' : 'Another miner got the tin first' };
            },
        },
    } as unknown as QuestContext;
    return { ctx, attempts, visited, tick: () => tick };
}

test('tries every reachable tin rock before repeating a contested rock', async () => {
    const { ctx, attempts } = tinFixture([[2984, 3237], [2986, 3235], [2989, 3236]], 2984);
    await minePrinceOre(ctx, 'tin');
    expect(attempts).toEqual([2984, 2986, 2989]);
});

test('waits through depletion at Rimmington and moves to another tin site', async () => {
    const { ctx, visited, attempts, tick } = tinFixture([[3284, 3365]], 3285);
    await minePrinceOre(ctx, 'tin');
    expect(visited).toEqual([2984, 3285]);
    expect(tick()).toBeGreaterThanOrEqual(120);
    expect(attempts).toEqual([3284]);
});
