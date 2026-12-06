import { expect, test } from 'bun:test';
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
