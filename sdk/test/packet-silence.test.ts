import { expect, test } from 'bun:test';
import { executionContext } from '../execution-context';
import { BotSDK } from '../index';
import type { BotWorldState } from '../types';

test('managed waits suspend on missing game ticks, resume on state, and remain cancellable', async () => {
    const previous = process.env.RS_PLANNED;
    process.env.RS_PLANNED = '1';
    const sdk = Object.create(BotSDK.prototype) as BotSDK;
    const listeners = new Set<(state: BotWorldState) => void>();
    sdk.onStateUpdate = listener => { listeners.add(listener); return () => { listeners.delete(listener); }; };
    const update = (tick: number) => {
        for (const listener of listeners) listener({ tick } as BotWorldState);
    };
    try {
        const waiting = sdk.waitForCondition(state => state.tick === 2, 5);
        await Bun.sleep(35);
        update(2);
        expect((await waiting).tick).toBe(2);
        const controller = new AbortController();
        const cancelled = executionContext.run({ signal: controller.signal }, () => sdk.waitForStateChange(5));
        controller.abort(new Error('plan paused'));
        await expect(cancelled).rejects.toThrow('plan paused');
        expect(listeners.size).toBe(0);
    } finally {
        if (previous === undefined) delete process.env.RS_PLANNED;
        else process.env.RS_PLANNED = previous;
    }
});
