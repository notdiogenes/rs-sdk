import { expect, test } from 'bun:test';
import { executionContext, executionWait, throwIfExecutionAborted } from '../../../sdk/execution-context';
import type { ScriptContext } from '../../../sdk/runner';
import type { BotWorldState } from '../../../sdk/types';
import { recoverQuestLife } from './recover-life';

function fixture() {
    const frame = (tick: number, lifeId: number, dead: boolean) => ({
        tick, inGame: true, dialog: { isOpen: false },
        player: { lifeId, hp: dead ? 0 : 99, isDead: dead },
    }) as BotWorldState;
    let state = frame(10, 1, false);
    const listeners = new Set<(s: BotWorldState) => void>();
    const sdk = {
        waitForReady: async () => state,
        getState: () => state,
        onStateUpdate(cb: (s: BotWorldState) => void) {
            listeners.add(cb);
            return () => listeners.delete(cb);
        },
        onConnectionStateChange: () => () => {},
    };
    return {
        ctx: { sdk } as unknown as ScriptContext, listeners,
        async publish(tick: number, lifeId: number, dead = false) {
            state = frame(tick, lifeId, dead);
            for (const listener of [...listeners]) listener(state);
            await Bun.sleep(0);
        },
    };
}

const pending = () => executionWait<void>(() => () => {});

test('cancel the interrupted action and require two distinct living ticks before resuming', async () => {
    const {ctx, publish, listeners} = fixture();
    const dispatches: number[] = [];
    const result = recoverQuestLife(ctx, async () => {
        dispatches.push(ctx.sdk.getState()!.tick);
        if (dispatches.length === 1) await pending();
    });
    await Bun.sleep(0);
    await publish(11, 1, true);
    await publish(12, 1);
    await publish(13, 2);
    await publish(13, 2);
    expect(dispatches).toEqual([10]);
    await publish(14, 2);
    await result;
    expect(dispatches).toEqual([10,14]);
    expect(listeners.size).toBe(0);
});

test('a replacement client may reset ticks without changing the life ID', async () => {
    const {ctx, publish, listeners} = fixture();
    let attempts = 0;
    const result = recoverQuestLife(ctx, async () => {
        if (++attempts === 1) await pending();
    });
    await Bun.sleep(0);
    await publish(1, 1);
    await publish(2, 1);
    await result;
    expect(attempts).toBe(2);
    expect(listeners.size).toBe(0);
});

test('owner cancellation while awaiting a new life cancels the entire quest', async () => {
    const {ctx, publish, listeners} = fixture();
    const owner = new AbortController();
    const result = executionContext.run({signal: owner.signal}, () => recoverQuestLife(ctx, pending));
    await Bun.sleep(0);
    await publish(11, 1, true);
    owner.abort(new Error('Cancelled by owner'));
    await expect(result).rejects.toThrow('Cancelled by owner');
    expect(listeners.size).toBe(0);
});

test('waiting longer than 900,000 game milliseconds does not cancel a valid handoff', async () => {
    const {ctx, publish} = fixture();
    const result = recoverQuestLife(ctx, async () => {
        await executionWait<void>(resolve => ctx.sdk.onStateUpdate(s => {
            if (s.tick > 2260) resolve();
        }));
        throwIfExecutionAborted();
    });
    await Bun.sleep(0);
    await publish(2261, 1);
    await result;
});

test('a stale receipt waits for fresh ticks and replans without duplicating a purchased item', async () => {
    const { resolveItemSupply } = await import('../supply-sources');
    const {ctx, publish, listeners} = fixture();
    let age = 0, purchases = 0, attempts = 0;
    ctx.sdk.getStateAge = () => age;
    const work = recoverQuestLife(ctx, async () => {
        attempts++;
        await resolveItemSupply(ctx, { name: 'Rope', itemId: 954, target: 1, count: () => purchases,
            sources: [{ id: 'shop', async acquire() {
                purchases++;
                age = 10_001;
            } }] });
    });
    await Bun.sleep(0);
    await publish(11, 1);
    age = 0;
    await publish(12, 1);
    await publish(12, 1);
    expect(attempts).toBe(1);
    await publish(13, 1);
    await work;
    expect([attempts, purchases, listeners.size]).toEqual([2, 1, 0]);
});
