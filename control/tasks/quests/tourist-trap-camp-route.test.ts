import { expect, test } from 'bun:test';
import type { QuestContext } from './shared';
import { travelToTouristTrapCamp } from './tourist-trap-camp-route';

function fixture(x: number, z: number, blocked?: () => void) {
    const player = { worldX: x, worldZ: z, level: 0, lifeId: 1, isDead: false };
    const walk: number[][] = [];
    const travel: number[][] = [];
    const success = { success: true, message: 'Arrived' };
    const sdk = { getState: () => ({ player }) };
    const bot = {
        async walkTo(x: number, z: number) {
            walk.push([x, z]);
            if (blocked && x === 3298 && z === 3063) {
                blocked();
                return { success: false, message: 'Blocked' };
            }
            Object.assign(player, { worldX: x, worldZ: z });
            return success;
        },
        async travelTo({ x, z, level }: { x: number; z: number; level: number }, { tolerance }: { tolerance: number }) {
            travel.push([x, z, level, tolerance]);
            return success;
        },
    };
    return { ctx: { bot, sdk } as unknown as QuestContext, player, walk, travel };
}

test('resuming at the recorded stall uses short legs and reaches the captain approach', async () => {
    const { ctx, walk, travel } = fixture(3299, 3075);
    await travelToTouristTrapCamp(ctx, 3270, 3029, 2);

    expect(walk).toEqual([[3298, 3063], [3285, 3060], [3273, 3054]]);
    expect(travel).toEqual([[3270, 3029, 0, 2]]);
});

test('a blocked south approach takes the west route before reaching the camp gate', async () => {
    const { ctx, walk, travel } = fixture(3299, 3075, () => {});
    await travelToTouristTrapCamp(ctx, 3271, 3029, 1);

    expect(walk).toEqual([[3298, 3063], [3289, 3074], [3280, 3064], [3278, 3054], [3264, 3050]]);
    expect(travel).toEqual([[3271, 3029, 0, 1]]);
});

test('a changed life cannot continue on a fallback route', async () => {
    const { ctx, player, walk, travel } = fixture(3299, 3075, () => { player.lifeId++; });
    await expect(travelToTouristTrapCamp(ctx, 3271, 3029, 1)).rejects.toThrow('Player state changed');

    expect(walk).toEqual([[3298, 3063]]);
    expect(travel).toEqual([]);
});

test('approaching from the oasis keeps direct travel to the gate', async () => {
    const { ctx, walk, travel } = fixture(3171, 3025);
    await travelToTouristTrapCamp(ctx, 3271, 3029, 1);

    expect(walk).toEqual([]);
    expect(travel).toEqual([[3271, 3029, 0, 1]]);
});
