import { expect, test } from 'bun:test';
import type { QuestContext } from './shared';
import { effect } from './underground-pass-route';

test('a forced bridge crossing waits for the landing across gaps in tick updates', async () => {
    const player = { lifeId: 1, worldX: 2446, worldZ: 9721 };
    const state = { player };
    const ctx = {
        sdk: {
            getState: () => state,
            async waitForCondition(predicate: () => boolean, timeout: number) {
                expect(timeout).toBeGreaterThan(6_000);
                expect(predicate()).toBe(false);
                player.worldX = 2447;
                player.worldZ = 9716;
                expect(predicate()).toBe(false);
                player.worldX = 2442;
                expect(predicate()).toBe(true);
            },
            async waitForTicks() {
                throw new Error('waitForTicks(1) safety timeout - no state updates received');
            },
        },
    } as unknown as QuestContext;
    let shots = 0;

    const crossed = await effect(ctx, 'fire-at-bridge', {}, async () => {
        shots++;
        return { success: true, message: 'Fired' };
    }, () => player.worldX === 2442 && player.worldZ === 9716, { timeout: 40_000 });

    expect(crossed).toBe(true);
    expect(shots).toBe(1);
});
