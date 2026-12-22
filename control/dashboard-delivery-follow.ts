import { abortable, executionContext, executionWait, throwIfExecutionAborted } from '../sdk/execution-context';

export type DeliveryTile = { worldX: number; worldZ: number; level: number };
export type DeliveryLocator = () => Promise<DeliveryTile | null>;
type TravelResult = { success: boolean; message: string; reason?: string };

export const deliveryDistance = (a: DeliveryTile, b: DeliveryTile) =>
    a.level === b.level ? Math.max(Math.abs(a.worldX - b.worldX), Math.abs(a.worldZ - b.worldZ)) : Infinity;
const pause = (ms: number, signal?: AbortSignal) => executionWait<void>(resolve => {
    const timer = setTimeout(resolve, ms);
    return () => clearTimeout(timer);
}, signal);

/** Share fresh observations across the parallel donors without a second control connection. */
export function sharedDeliveryLocator(read: DeliveryLocator, interval = 1000): DeliveryLocator {
    let pending: Promise<DeliveryTile | null> | undefined;
    let last: DeliveryTile | null = null;
    let observedAt = -Infinity;
    return () => {
        if (pending) return pending;
        if (Date.now() - observedAt < interval) return Promise.resolve(last);
        pending = Promise.resolve().then(read).catch(() => null).then(tile => {
            last = tile && { ...tile };
            observedAt = Date.now();
            return last;
        }).finally(() => { pending = undefined; });
        return pending;
    };
}

/** A route owns its SDK execution scope: cancel and drain it before planning a replacement. */
export async function followDelivery({ locate, ready, travel, report, pollMs = 1000, rerouteDistance = 12,
    unavailableMs = 90_000, attempts = 3 }: {
    locate: DeliveryLocator;
    ready: (target: DeliveryTile) => boolean;
    travel: (target: DeliveryTile) => Promise<TravelResult>;
    report: (message: string) => void;
    pollMs?: number; rerouteDistance?: number; unavailableMs?: number; attempts?: number;
}): Promise<void> {
    let unavailableSince: number | undefined;
    let failedAt: DeliveryTile | undefined;
    let failures = 0;
    for (;;) {
        throwIfExecutionAborted();
        const target = await abortable(locate());
        if (!target) {
            if (unavailableSince === undefined) {
                unavailableSince = Date.now();
                report('Waiting for a fresh recipient location.');
            }
            if (Date.now() - unavailableSince >= unavailableMs) throw new Error('Recipient location remained unavailable.');
            await pause(pollMs);
            continue;
        }
        unavailableSince = undefined;
        if (ready(target)) return;
        if (!failedAt || deliveryDistance(failedAt, target) > 0) failures = 0;

        const parent = executionContext.getStore();
        const route = new AbortController();
        const watch = new AbortController();
        const signal = parent ? AbortSignal.any([parent.signal, route.signal]) : route.signal;
        const watchSignal = parent ? AbortSignal.any([parent.signal, watch.signal]) : watch.signal;
        const moved = new Error('Recipient moved: replan delivery');
        let next: DeliveryTile | undefined;
        report(`Following recipient at (${target.worldX}, ${target.worldZ}) on floor ${target.level}.`);
        const monitor = (async () => {
            try {
                for (;;) {
                    await pause(pollMs, watchSignal);
                    const current = await abortable(locate(), watchSignal);
                    if (current && deliveryDistance(target, current) > rerouteDistance) {
                        next = current;
                        route.abort(moved);
                        return;
                    }
                }
            } catch (error) {
                if (!watchSignal.aborted) throw error;
            }
        })();
        let result: TravelResult | undefined;
        try {
            result = await executionContext.run({ ...parent, signal }, () => travel(target));
        } catch (error) {
            if (!route.signal.aborted || parent?.signal.aborted) throw error;
        } finally {
            watch.abort();
            await monitor;
        }
        throwIfExecutionAborted();
        if (next) {
            report(`Recipient moved to (${next.worldX}, ${next.worldZ}) on floor ${next.level}; rerouting.`);
            continue;
        }
        const latest = await abortable(locate());
        if (!latest || deliveryDistance(target, latest) > 0) continue;
        if (ready(latest)) return;
        if (result?.reason === 'stale_state') throw new Error(result.message);
        failedAt = latest;
        if (++failures >= attempts) throw new Error(`Could not reach the recipient after ${failures} attempts. ${result?.message ?? ''}`);
        report('Recipient is not yet reachable; retrying the approach.');
        await pause(pollMs);
    }
}
