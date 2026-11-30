import { expect, test } from 'bun:test';
import { BotSDK } from '../index';
import { BotActions } from '../actions';
import { confirmsTravelLanding, planTravelRoute, type TravelTile } from '../travel-route';
import type { BotWorldState, NearbyLoc } from '../types';

const tile = (level: number, x: number, z: number): TravelTile => ({ level, x, z });
const lumbridge = tile(0, 3222, 3218);
const upstairs = tile(1, 3212, 3220);
const walker = (sdk: BotSDK) => (from: TravelTile, to: TravelTile) => sdk.canRouteToTile(from.level, from.x, from.z, to.x, to.z, 500);

test('routes through a staircase and a second flight using collision-valid walking legs', async () => {
    const sdk = new BotSDK({ botUsername: 'route-test' });
    const route = await planTravelRoute(lumbridge, tile(2, 3208, 3220), walker(sdk));
    expect(route?.map(leg => [leg.approach.level, leg.portal.kind === 'fixed' && leg.portal.landing.level])).toEqual([[0, 1], [1, 2]]);
});

test('uses the Dwarven annex endpoints that correspond to the selected approach', async () => {
    const sdk = new BotSDK({ botUsername: 'route-test' });
    const falador = tile(0, 3038, 3341);
    const coal = tile(0, 3041, 9769);
    for (const [from, to, locId, delta] of [
        [falador, coal, 1570, 6400], [tile(0, 3019, 9849), tile(0, 3019, 3449), 1755, -6400],
    ] as const) {
        const route = await planTravelRoute(from, to, walker(sdk));
        expect(route).toHaveLength(1);
        const { portal, approach } = route![0]!;
        expect(portal.locId).toBe(locId);
        expect(portal).toMatchObject({ kind: 'fixed', landing: tile(0, approach.x, approach.z + delta) });
    }
});

test('plans only to the mine exit before observing an onward starting tile', async () => {
    const sdk = new BotSDK({ botUsername: 'route-test' });
    const from = tile(0, 2912, 4833);
    const route = await planTravelRoute(from, tile(2, 3208, 3220), async (start, end) => {
        expect(start).toEqual(from);
        expect(end.z).toBeGreaterThan(4800);
        return walker(sdk)(start, end);
    });
    expect(route).toHaveLength(1);
    const leg = route![0]!;
    expect(leg.portal).toMatchObject({ kind: 'observed', locId: 2492 });
    for (const [x, z] of [[3255, 3403], [3104, 9570], [2589, 3088], [2392, 9812], [2686, 3324]] as const) {
        expect(confirmsTravelLanding(leg, tile(0, x, z))).toBe(true);
    }
    expect(confirmsTravelLanding(leg, leg.approach)).toBe(false);
    expect(confirmsTravelLanding(leg, tile(0, 2687, 3322))).toBe(false);
    expect(confirmsTravelLanding(leg, tile(1, 2684, 3322))).toBe(false);
});

test('routes from Brimstail through the cave ladder and outbound Stronghold gate', async () => {
    const sdk = new BotSDK({ botUsername: 'route-test' });
    const route = await planTravelRoute(tile(0, 2390, 9810), tile(0, 3092, 3243), walker(sdk));
    expect(route?.map(leg => leg.portal.locId)).toEqual([195, 190]);
    expect(route?.[1]?.approach).toEqual(tile(0, 2461, 3385));
    expect(route?.[1]?.portal).toMatchObject({ kind: 'fixed', landing: tile(0, 2461, 3382) });
});

function travelFixture(lands: boolean) {
    const player = { worldX: lumbridge.x, worldZ: lumbridge.z, level: 0, lifeId: 1 };
    const stair = { id: 1738, name: 'Staircase', x: 3204, z: 3207, level: 0, reachable: true,
        optionsWithIndex: [{ text: 'Climb-up', opIndex: 1 }] } as NearbyLoc;
    const state = { inGame: true, player, nearbyLocs: [stair] } as BotWorldState;
    const sdk = new BotSDK({ botUsername: 'route-test' });
    const bot = new BotActions(sdk);
    const walks: TravelTile[] = [];
    const interactions: number[][] = [];
    Object.assign(sdk, {
        getState: () => state,
        getStateAge: () => 0,
        scanNearbyLocs: async () => [stair],
        sendFindPath: async (x: number, z: number) => ({ success: true, reachedDestination: true, waypoints: [tile(player.level, x, z)] }),
        sendInteractLoc: async (x: number, z: number, id: number, op: number) => {
            interactions.push([x, z, id, op]);
            Object.assign(player, { worldX: 3205, worldZ: 3209, level: lands ? 1 : 0 });
            return { success: true, message: 'dispatched' };
        },
        waitForCondition: async (predicate: (state: BotWorldState) => boolean) => {
            if (!predicate(state)) throw new Error('waitForCondition timed out');
            return state;
        },
    });
    bot.dismissBlockingUI = async () => {};
    const { helpers } = bot as unknown as { helpers: {
        walkStepToward: (x: number, z: number) => Promise<{ status: string; pos: { x: number; z: number } }>;
    } };
    helpers.walkStepToward = async (x, z) => {
        walks.push(tile(player.level, x, z));
        Object.assign(player, { worldX: x, worldZ: z });
        return { status: 'arrived', pos: { x, z } };
    };
    return { bot, walks, interactions };
}

test('travel walks to the approach, climbs, and walks on the confirmed new floor', async () => {
    const { bot, walks, interactions } = travelFixture(true);
    expect(await bot.travelTo(upstairs)).toMatchObject({ success: true });
    expect(walks).toEqual([tile(0, 3206, 3208), upstairs]);
    expect(interactions).toEqual([[3204, 3207, 1738, 1]]);
});

test('travel stops when a transition reaches the matching coordinates on the wrong floor', async () => {
    const { bot, walks, interactions } = travelFixture(false);
    expect(await bot.travelTo(upstairs)).toMatchObject({ success: false, reason: 'unconfirmed_transition' });
    expect(walks).toHaveLength(1);
    expect(interactions).toHaveLength(1);
});
