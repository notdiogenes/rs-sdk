import { expect, test } from 'bun:test';
import type { QuestContext } from './shared';
import { crossTouristTrapMineDoor } from './tourist-trap-mine-door';

const success = { success: true, message: 'Dispatched' };
const absent = { success: false, message: 'The original tile is no longer in the walking region.' };

test('a route that opened the mine entrance finishes at the observed landing', async () => {
    const player = { worldX: 3299, worldZ: 3027, level: 0, lifeId: 1, isDead: false };
    const sdk = {
        getState: () => ({ player }),
        sendWalk: async () => absent,
        waitForCondition: async () => { throw new Error('Approach timed out'); },
        scanNearbyLocs: async () => { throw new Error('Would scan for a surface door after entering'); },
    };
    const bot = {
        async walkTo() {
            Object.assign(player, { worldX: 3278, worldZ: 9426 });
            return absent;
        },
    };

    await expect(crossTouristTrapMineDoor({ bot, sdk } as unknown as QuestContext, 'enter')).resolves.toBeUndefined();
});

test('a late exit landing prevents retrying a door even after a dispatch failure', async () => {
    const player = { worldX: 3278, worldZ: 9426, level: 0, lifeId: 1, isDead: false };
    const interactions: number[] = [];
    const sdk = {
        getState: () => ({ player }),
        scanNearbyLocs: async () => [{ id: 2690, x: 3278, z: 9426, level: 0, reachable: true,
            optionsWithIndex: [{ text: 'Open', opIndex: 1 }] }],
        async sendInteractLoc(_x: number, _z: number, id: number) {
            interactions.push(id);
            return absent;
        },
        async waitForCondition(condition: () => boolean) {
            Object.assign(player, { worldX: 3301, worldZ: 3036 });
            expect(condition()).toBe(true);
        },
    };

    await crossTouristTrapMineDoor({ bot: {}, sdk } as unknown as QuestContext, 'exit');
    expect(interactions).toEqual([2690]);
});

test('mine entry uses the other door leaf after a stalled interaction', async () => {
    const player = { worldX: 3301, worldZ: 3033, level: 0, lifeId: 1, isDead: false };
    const interactions: number[] = [];
    const sdk = {
        getState: () => ({ player }),
        scanNearbyLocs: async () => [2675, 2676].map((id, index) => ({ id, x: 3301 + index, z: 3036, level: 0,
            reachable: true, optionsWithIndex: [{ text: 'Open', opIndex: 1 }] })),
        async sendInteractLoc(_x: number, _z: number, id: number) {
            interactions.push(id);
            if (id === 2676) Object.assign(player, { worldX: 3278, worldZ: 9426 });
            return success;
        },
        waitForCondition: async () => { throw new Error('Door response timed out'); },
    };

    await crossTouristTrapMineDoor({ bot: {}, sdk } as unknown as QuestContext, 'enter');
    expect(interactions).toEqual([2675, 2676]);
});

test('the mine exit uses the north bend when the guard room cannot reach the approach directly', async () => {
    const player = { worldX: 3279, worldZ: 9416, level: 0, lifeId: 1, isDead: false };
    const walked: number[][] = [];
    const bot = {
        async walkTo(x: number, z: number, tolerance: number) {
            walked.push([x, z, tolerance]);
            Object.assign(player, { worldX: x, worldZ: z });
            return success;
        },
    };
    const sdk = {
        getState: () => ({ player }),
        sendWalk: async () => absent,
        waitForCondition: async () => { throw new Error('Direct approach not reachable'); },
        scanNearbyLocs: async () => [{ id: 2690, x: 3278, z: 9426, level: 0, reachable: true,
            optionsWithIndex: [{ text: 'Open', opIndex: 1 }] }],
        async sendInteractLoc() {
            Object.assign(player, { worldX: 3301, worldZ: 3036 });
            return success;
        },
    };

    await crossTouristTrapMineDoor({ bot, sdk } as unknown as QuestContext, 'exit');
    expect(walked).toEqual([[3278, 9458, 0], [3278, 9428, 1]]);
});
