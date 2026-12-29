import { expect, test } from 'bun:test';
import { crossesDoor } from '../pathfinding-doors';
import { ActionHelpers } from '../actions-helpers';
import type { BotSDK } from '../index';
import type { BotWorldState, NearbyLoc } from '../types';

const open = [{ text: 'Open', opIndex: 1 }];

function fixture(worldX: number, doors: NearbyLoc[]) {
    const state = {
        player: { worldX, worldZ: 3299, level: 0 },
        nearbyLocs: doors,
        gameMessages: [],
    };
    const clicks: number[] = [];
    const sdk = {
        getState: () => ({ ...state, player: { ...state.player } }),
        getNearbyLocs: () => state.nearbyLocs,
        sendInteractLoc: async (_x: number, _z: number, id: number) => { clicks.push(id); },
        waitForCondition: async (predicate: (state: BotWorldState) => boolean) => {
            if (!predicate(state as unknown as BotWorldState)) throw new Error('Observation timed out');
        },
    };
    return { helpers: new ActionHelpers(sdk as unknown as BotSDK), sdk, state, clicks };
}

function door(id: number, x: number, distance: number): NearbyLoc {
    return { id, x, z: 3299, level: 0, distance, name: 'Door', reachable: true, optionsWithIndex: open, options: ['Open'] };
}

test('door recovery ignores the nearest door behind the player', async () => {
    const { helpers, sdk, state, clicks } = fixture(2559, [door(2048, 2558, 1), door(100, 2561, 2)]);
    sdk.sendInteractLoc = async (_x, _z, id) => {
        clicks.push(id);
        state.nearbyLocs = state.nearbyLocs.filter(loc => loc.id !== id);
    };
    expect(await helpers.tryOpenBlockingDoor({ x: 2563, z: 3299 })).toBe(true);
    expect(clicks).toEqual([100]);
});

test('a scripted crossing replans even when Open remains visible', async () => {
    const { helpers, sdk, state, clicks } = fixture(2556, [door(2049, 2557, 1)]);
    sdk.sendInteractLoc = async (_x, _z, id) => {
        clicks.push(id);
        state.player.worldX = 2559;
    };
    expect(await helpers.openDoorAt(2557, 3299)).toBe('reroute');
    expect(clicks).toEqual([2049]);
});

test('repositioning rechecks the door before clicking again', async () => {
    const { helpers, state, clicks } = fixture(2559, [door(100, 2561, 2)]);
    helpers.walkAdjacentTo = async () => {
        state.nearbyLocs = [];
        return true;
    };
    expect(await helpers.openDoorAt(2561, 3299)).toBe('already_open');
    expect(clicks).toEqual([100]);
});

for (const [angle, dx, dz] of [[0,-1,0], [1,0,1], [2,1,0], [3,0,-1]] as const) {
    test(`wall angle ${angle} opens across the edge, never approaching or leaving on the same side`, () => {
        const wall = { level: 0, x: 100, z: 100, angle, shape: 0, blockrange: false };
        const at = (i: number) => ({ x: wall.x + i * dx, z: wall.z + i * dz });
        expect(crossesDoor(wall, at(-4), at(0))).toBe(false);
        expect(crossesDoor(wall, at(0), at(3))).toBe(true);
        expect(crossesDoor(wall, at(3), at(0))).toBe(true);
        expect(crossesDoor(wall, at(1), at(4))).toBe(false);
        expect(crossesDoor(wall, at(0), { x: wall.x + dz, z: wall.z + dx })).toBe(false);
    });
}

test('a gate that closes behind the walker is never opened back toward the approach', async () => {
    const wall = { level: 0, x: 3431, z: 3299, angle: 2, shape: 0, blockrange: false };
    const { helpers, sdk, state, clicks } = fixture(3430, [door(100, wall.x, 1)]);
    sdk.sendInteractLoc = async (_x, _z, id) => {
        clicks.push(id);
        state.player.worldX = 3432;
    };
    expect(await helpers.openDoorAt(wall.x, wall.z, wall)).toBe('reroute');
    expect(await helpers.tryOpenBlockingDoor({ x: 3437, z: 3299 }, 15, [wall])).toBe(false);
    expect(clicks).toEqual([100]);
});
