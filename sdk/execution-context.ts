import { AsyncLocalStorage } from 'node:async_hooks';

/** A scope belongs to one execution, never to the lifetime of a bot connection. */
export interface ExecutionContext {
    signal: AbortSignal;
    /** Per-account telemetry channel for a task hosted in the local adapter. */
    fleet?: {
        env: Readonly<Record<string, string | undefined>>;
        cwd?: string;
        /** Local to this adapter, including tasks loaded from separate pinned snapshots. */
        npcClaims?: Map<string, AbortSignal>;
        /** Supplied by the embedded gateway when a pinned SDK has its own module registry. */
        offerFrames?: typeof import('./local-sdk-frames').offerLocalFrames;
        send(message: object): boolean;
        subscribe(listener: (message: unknown) => void): () => void;
    };
    log?: (level: 'log' | 'warn' | 'error', args: unknown[]) => void;
    /** A null socket disables the local planner for this execution. */
    toolkitPlannerSocket?: string | null;
    /** Verified completions for this single-account travel command, never a replacement game frame. */
    travelCompletions?: ReadonlySet<number>;
}

export const executionContext = new AsyncLocalStorage<ExecutionContext>();

interface TickSource {
    getState(): { tick: number } | null;
    onStateUpdate(listener: (state: { tick: number }) => void): () => void;
}

// A simulated client can share a process with live clients. Never scale process timers.
const simulatedTicks = new WeakMap<TickSource, { tickMs: number; tick?: number; advancedAt: number }>();
const TICK_SILENCE_MS = 15_000;

export function useSimulationClock(client: TickSource, tickMs: number): void {
    if (!Number.isFinite(tickMs) || tickMs <= 0) throw new Error('Invalid simulation tick duration');
    simulatedTicks.set(client, { tickMs, advancedAt: 0 });
}

export function simulationTickMs(client: TickSource): number | undefined {
    return simulatedTicks.get(client)?.tickMs;
}

/** Elapsed-time arithmetic for gameplay loops must use the same clock as their waits. */
export function gameplayNow(client: TickSource): number {
    const clock = simulatedTicks.get(client);
    if (!clock) return Date.now();
    const tick = client.getState()?.tick ?? 0;
    // Some loops catch a short observation timeout and poll again. They must
    // not renew the silence watchdog indefinitely while the same tick is held.
    const now = performance.now();
    if (clock.tick === undefined || tick > clock.tick) {
        clock.tick = tick;
        clock.advancedAt = now;
    } else if (now - clock.advancedAt >= TICK_SILENCE_MS) {
        throw new Error('Simulation clock stalled for 15 seconds');
    }
    return clock.tick * clock.tickMs;
}

/** A gameplay deadline counts elapsed ticks under acceleration. Silence stays on real time. */
export function scheduleGameTimeout(client: TickSource | undefined, ms: number, expire: () => void): () => void {
    if (ms === Infinity) return () => {};
    const tickMs = client && simulationTickMs(client);
    if (!client || !tickMs || !(ms > 0)) {
        const timer = setTimeout(expire, ms);
        return () => clearTimeout(timer);
    }
    let remaining = Math.ceil(ms / tickMs);
    let previous = client.getState()?.tick;
    let silence = setTimeout(expire, TICK_SILENCE_MS);
    let boundary: ReturnType<typeof setImmediate> | undefined;
    const unsubscribe = client.onStateUpdate(({ tick }) => {
        if (previous !== undefined && tick <= previous) return;
        if (previous !== undefined) remaining -= tick - previous;
        previous = tick;
        clearTimeout(silence);
        // Let the final frame and its promise continuations deliver a receipt.
        // A later frame must never extend the budget, even in the same event loop turn.
        if (remaining < 0) expire();
        else if (remaining === 0) boundary = setImmediate(expire);
        else silence = setTimeout(expire, TICK_SILENCE_MS);
    });
    return () => {
        clearTimeout(silence);
        if (boundary) clearImmediate(boundary);
        unsubscribe();
    };
}

function abortError(signal: AbortSignal): Error {
    return signal.reason instanceof Error ? signal.reason : new Error(String(signal.reason ?? 'Execution cancelled'));
}

export function throwIfExecutionAborted(): void {
    const signal = executionContext.getStore()?.signal;
    if (signal?.aborted) throw abortError(signal);
}

/** Cancel a pending observation/dispatch and release its listeners and timers. */
export function executionWait<T>(
    setup: (resolve: (value: T) => void, reject: (error: unknown) => void) => () => void,
    signal: AbortSignal | undefined = executionContext.getStore()?.signal,
): Promise<T> {
    if (signal?.aborted) return Promise.reject(abortError(signal));
    return new Promise<T>((resolve, reject) => {
        let settled = false;
        let cleanup: (() => void) | undefined;
        const finish = (complete: () => void) => {
            if (settled) return;
            settled = true;
            signal?.removeEventListener('abort', abort);
            cleanup?.();
            complete();
        };
        const abort = () => finish(() => reject(abortError(signal!)));
        signal?.addEventListener('abort', abort, { once: true });
        try {
            cleanup = setup(value => finish(() => resolve(value)), error => finish(() => reject(error)));
            if (settled) cleanup();
            else if (signal?.aborted) abort();
        } catch (error) {
            finish(() => reject(error));
        }
    });
}

/** Settle with `promise`, or reject as soon as `signal` aborts. */
export function abortable<T>(promise: Promise<T>, signal = executionContext.getStore()?.signal): Promise<T> {
    promise.catch(() => {}); // nobody awaits a rejection that lands after cancellation
    return executionWait<T>((resolve, reject) => { promise.then(resolve, reject); return () => {}; }, signal);
}

export class ActionDeadlineError extends Error {}

/** Bound the whole action, including nested attempts. A parent cancellation still throws. */
export async function withExecutionDeadline<T>(timeout: number, work: () => Promise<T>, onTimeout: () => T,
    client?: TickSource): Promise<T> {
    throwIfExecutionAborted();
    const parent = executionContext.getStore();
    const controller = new AbortController();
    const timedOut = new ActionDeadlineError('Deadline exceeded');
    const abort = () => controller.abort(parent?.signal.reason);
    parent?.signal.addEventListener('abort', abort, { once: true });
    const cancelTimer = scheduleGameTimeout(client, timeout, () => controller.abort(timedOut));
    try {
        return await executionContext.run({ ...parent, signal: controller.signal }, () => abortable(work()));
    } catch (error) {
        if (error === timedOut) return onTimeout();
        throw error;
    } finally {
        cancelTimer();
        parent?.signal.removeEventListener('abort', abort);
        if (!controller.signal.aborted) controller.abort(new Error('Action finished'));
    }
}
