import { expect, spyOn, test } from 'bun:test';
import { BotSDK } from '../index';
import { executionContext, executionWait, gameplayNow, useSimulationClock, withExecutionDeadline } from '../execution-context';
import type { BotWorldState } from '../types';

function fixture(tickMs = 400) {
    const sdk = new BotSDK({ botUsername: 'clock', autoLaunchBrowser: false });
    const state = { tick: 100 } as BotWorldState;
    const listeners = new Set<(state: BotWorldState) => void>();
    Object.assign(sdk, { state, stateListeners: listeners });
    if (tickMs) useSimulationClock(sdk, tickMs);
    const publish = (tick: number) => {
        state.tick = tick;
        for (const receive of listeners) receive(state);
    };
    return { sdk, publish, listeners };
}

test('8.5s consumes 22 game ticks, including skipped frames but excluding repeated revisions', async () => {
    const { sdk, publish, listeners } = fixture();
    const start = gameplayNow(sdk);
    const pending = sdk.waitForCondition(() => false, 8500);
    for (let i = 0; i < 40; i++) publish(101);
    publish(121);
    expect(gameplayNow(sdk) - start).toBe(8400);
    expect(listeners.size).toBeGreaterThan(0);
    publish(122);
    await expect(pending).rejects.toThrow('waitForCondition timed out');
    expect(listeners.size).toBe(0);
});

test('a condition observed on the last tick wins and releases the deadline', async () => {
    const { sdk, publish, listeners } = fixture();
    const pending = sdk.waitForCondition(s => s.tick === 101, 400);
    publish(101);
    expect((await pending).tick).toBe(101);
    expect(listeners.size).toBe(0);
});

test('retry loops cannot renew a stalled tick indefinitely and resume on progress', () => {
    const { sdk, publish } = fixture();
    const now = spyOn(performance, 'now');
    try {
        now.mockReturnValue(0);
        expect(gameplayNow(sdk)).toBe(40000);
        now.mockReturnValue(14999);
        publish(100);
        expect(gameplayNow(sdk)).toBe(40000);
        now.mockReturnValue(15000);
        expect(() => gameplayNow(sdk)).toThrow('Simulation clock stalled');
        publish(101);
        expect(gameplayNow(sdk)).toBe(40400);
    } finally {
        now.mockRestore();
    }
});

test('simulation does not consume wall time or affect another client', async () => {
    const sim = fixture();
    const live = fixture(0);
    const pending = sim.sdk.waitForCondition(s => s.tick === 101, 5);
    const liveWait = live.sdk.waitForCondition(() => false, 5);
    await expect(liveWait).rejects.toThrow('waitForCondition timed out');
    expect(sim.listeners.size).toBeGreaterThan(0);
    sim.publish(101);
    expect((await pending).tick).toBe(101);
    expect(sim.listeners.size + live.listeners.size).toBe(0);
});

test('a parent cancellation beats both deadlines and removes both clock subscriptions', async () => {
    const { sdk, listeners } = fixture();
    const parent = new AbortController();
    const pending = executionContext.run({ signal: parent.signal }, () =>
        withExecutionDeadline(8500, () => sdk.waitForCondition(() => false, 8500), () => null, sdk));
    parent.abort(new Error('cancelled by user'));
    await expect(pending).rejects.toThrow('cancelled by user');
    expect(listeners.size).toBe(0);
});

test('a stalled dispatch consumes the same tick budget as waiting for the effect', async () => {
    const { sdk, publish, listeners } = fixture();
    let cleaned = false;
    const pending = withExecutionDeadline(8500, () =>
        executionWait<string>(() => () => { cleaned = true; }), () => 'deadline', sdk);
    publish(121);
    expect(cleaned).toBeFalse();
    publish(122);
    expect(await pending).toBe('deadline');
    expect(cleaned).toBeTrue();
    expect(listeners.size).toBe(0);
});

test('a fresh frame past the deadline cannot satisfy an expired condition', async () => {
    const { sdk, publish, listeners } = fixture();
    const pending = sdk.waitForCondition(s => s.tick === 123, 8500);
    publish(122);
    publish(123);
    await expect(pending).rejects.toThrow('waitForCondition timed out');
    expect(listeners.size).toBe(0);
});
