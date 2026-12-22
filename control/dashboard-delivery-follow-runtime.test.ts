import { test, expect } from 'bun:test';
import { executionContext, executionWait } from '../sdk/execution-context';
import { deliveryDistance, followDelivery, sharedDeliveryLocator, type DeliveryTile } from './dashboard-delivery-follow';

const initial: DeliveryTile = { worldX: 3185, worldZ: 3438, level: 0 };
const teleported: DeliveryTile = { worldX: 2600, worldZ: 3100, level: 1 };
const success = { success: true, message: 'Arrived' };

test('retargets an active route across regions and floors, draining the old route first', async () => {
    let target = initial, current = { ...initial, worldX: 3100 };
    const routes: DeliveryTile[] = [];
    let active = 0, drained = 0;
    await followDelivery({
        locate: async () => target, ready: tile => deliveryDistance(current, tile) <= 2, pollMs: 5,
        report() {},
        async travel(tile) {
            expect(++active).toBe(1);
            routes.push(tile);
            try {
                if (routes.length === 1) {
                    target = teleported;
                    await executionWait<void>(() => () => {});
                }
                expect(drained).toBe(1);
                current = tile;
                return success;
            } finally { active--; drained++; }
        },
    });
    expect(routes).toEqual([initial, teleported]);
    expect(active).toBe(0);
});

test('a small movement within trade range does not invalidate a delivery', async () => {
    let target = initial, current = { ...initial, worldX: 3100 };
    let calls = 0;
    await followDelivery({
        locate: async () => target, ready: tile => deliveryDistance(current, tile) <= 2, pollMs: 5,
        report() {},
        async travel(tile) {
            calls++;
            target = { ...initial, worldX: initial.worldX + 1 };
            current = tile;
            return success;
        },
    });
    expect(calls).toBe(1);
});

test('a changing destination is not a permanent failure; a stable unreachable destination is retried', async () => {
    let target = initial, calls = 0;
    const routes: DeliveryTile[] = [];
    await expect(followDelivery({
        locate: async () => target, ready: () => false, pollMs: 5, attempts: 3,
        report() {},
        async travel(tile) {
            routes.push(tile);
            if (++calls === 1) target = teleported;
            return { success: false, message: 'Route blocked' };
        },
    })).rejects.toThrow('after 3 attempts');
    expect(routes).toEqual([initial, teleported, teleported, teleported]);
});

test('shared observations coalesce simultaneous donors and refresh after the interval', async () => {
    let calls = 0, target = initial;
    const locate = sharedDeliveryLocator(async () => { calls++; return target; }, 10);
    expect(await Promise.all([locate(), locate(), locate()])).toEqual([initial, initial, initial]);
    expect(calls).toBe(1);
    target = teleported;
    await Bun.sleep(15);
    expect(await locate()).toEqual(teleported);
    expect(calls).toBe(2);
});

test('explicit stop cancels the active route and does not launch another', async () => {
    const stop = new AbortController();
    let calls = 0;
    await expect(executionContext.run({ signal: stop.signal }, () => followDelivery({
        locate: async () => initial, ready: () => false, pollMs: 5, report() {},
        async travel() {
            calls++;
            stop.abort(new Error('stop requested'));
            await executionWait<void>(() => () => {});
            return success;
        },
    }))).rejects.toThrow('stop requested');
    expect(calls).toBe(1);
});
