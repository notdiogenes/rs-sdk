import { expect, test } from 'bun:test';
import { BotActions } from '../actions';
import { BotSDK } from '../index';
import type { BotWorldState } from '../types';

// Two gates on the Falador farm route. From the southern gate the northern
// gate is 17 tiles away, beyond the recovery helper's 15-tile search.
function crossing({ start = 3283, gate = 3300, changeLife = false, refusedOnce = false, rejection = 'client_rejected' } = {}) {
    let z = start, tick = 1269, lifeId = 2, closed = true;
    let landing: number | undefined;
    const walks: number[] = [];
    const opened: number[] = [];
    const sdk = new BotSDK({ botUsername: 'test' });
    const nearby = () => closed && Math.abs(z - gate) <= 15 ? [{
        id: gate === 3283 ? 1553 : 1551, name: 'Gate', x: 3053, z: gate, level: 0,
        distance: Math.abs(z - gate), reachable: true,
        optionsWithIndex: [{ text: 'Open', opIndex: 1 }], options: ['Open'],
    }] : [];
    const state = () => ({
        tick, inGame: true, player: { worldX: 3053, worldZ: z, level: 0, lifeId, isDead: false },
        nearbyLocs: nearby(), gameMessages: [], inventory: [], dialog: { isOpen: false, options: [] },
        shop: { isOpen: false }, interface: { isOpen: false }, bank: { isOpen: false },
    } as unknown as BotWorldState);
    Object.assign(sdk, {
        getState: state,
        getNearbyLocs: nearby,
        waitForTicks: async (count: number) => { tick += count; return state(); },
        sendFindPath: async () => ({
            success: true, reachedDestination: true,
            waypoints: [{ x: 3053, z: 3302, level: 0 }],
            doors: [{ x: 3053, z: gate, level: 0, shape: 0, angle: gate === 3283 ? 1 : 3, blockrange: false }],
        }),
        sendWalk: async (x: number, destZ: number) => {
            expect(x).toBe(3053);
            walks.push(destZ);
            if (walks.length > 6) throw Error('Repeated a rejected route without reaching the gate');
            if (refusedOnce && walks.length === 1) {
                closed = false;
                return { success: false, reason: 'timeout', phase: 'dispatch', message: 'Action timed out' };
            }
            if (closed && destZ >= gate) {
                return { success: false, phase: 'validation', reason: rejection, message: 'Failed to walk' };
            }
            landing = destZ;
            return { success: true, message: 'Walking' };
        },
        sendInteractLoc: async (x: number, atZ: number, id: number, op: number) => {
            expect([x, atZ, id, op]).toEqual([3053, gate, gate === 3283 ? 1553 : 1551, 1]);
            expect(Math.abs(z - atZ)).toBeLessThanOrEqual(15);
            opened.push(atZ);
            closed = false;
            return { success: true, message: 'Opening gate' };
        },
        waitForCondition: async (predicate: (s: BotWorldState) => boolean) => {
            expect(predicate(state())).toBe(true);
            return state();
        },
        onStateUpdate: (callback: (s: BotWorldState) => void) => {
            let active = true;
            queueMicrotask(() => {
                if (!active) return;
                // Emit one movement update, or advance past the retry backoff.
                tick += landing === undefined ? 129 : 1;
                if (landing !== undefined) {
                    z = landing;
                    landing = undefined;
                    if (changeLife) lifeId++;
                }
                callback(state());
            });
            return () => { active = false; };
        },
    });
    const bot = new BotActions(sdk);
    return { walk: () => bot.walkTo(3053, 3302, 0), walks, opened, z: () => z };
}

test.each(['client_rejected', 'out_of_range'])('%s on a distant leg tries a closer tile and verifies arrival', async rejection => {
    const trip = crossing({ rejection });
    expect((await trip.walk()).success).toBe(true);
    expect(trip.walks.slice(0, 2)).toEqual([3302, 3292]);
    expect(trip.opened).toEqual([3300]);
    expect(trip.z()).toBe(3302);
});

test('a life change during the approach prevents the gate click and further travel', async () => {
    const trip = crossing({ changeLife: true });
    expect((await trip.walk()).success).toBe(false);
    expect(trip.walks).toEqual([3302, 3292]);
    expect(trip.opened).toEqual([]);
});

test('a visible gate is opened without an intermediate walk', async () => {
    const trip = crossing({ start: 3287 });
    expect((await trip.walk()).success).toBe(true);
    expect(trip.opened).toEqual([3300]);
    expect(trip.walks).toEqual([3302]);
});

test('a closed gate can lie on the player tile', async () => {
    const trip = crossing({ gate: 3283 });
    expect((await trip.walk()).success).toBe(true);
    expect(trip.opened).toEqual([3283]);
    expect(trip.z()).toBe(3302);
});

test('a timed-out walk is observed before another movement is attempted', async () => {
    const trip = crossing({ refusedOnce: true });
    expect((await trip.walk()).success).toBe(true);
    expect(trip.walks).toEqual([3302, 3302]);
    expect(trip.opened).toEqual([]);
});
