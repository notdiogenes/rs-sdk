import { expect, test } from 'bun:test';
import { BotSDK } from '../index';
import { BotActions } from '../actions';
import type { BotWorldState, InventoryItem } from '../types';

function fixture() {
    const sdk = new BotSDK({ botUsername: 'food-recovery-test' });
    const shark = { id: 385, name: 'Shark', slot: 1, count: 2,
        optionsWithIndex: [{ text: 'Eat', opIndex: 1 }] } as InventoryItem;
    const state = {
        inGame: true, tick: 100, player: { hp: 49, maxHp: 99, lifeId: 1, isDead: false },
        inventory: [shark], dialog: { isOpen: false, options: [] }, interface: { isOpen: false },
    } as unknown as BotWorldState;
    const calls: number[] = [];
    const timeouts: number[] = [];
    const hooks = { send: () => {}, wait: () => {} };
    Object.assign(sdk, {
        state,
        async sendUseItem(slot: number) {
            calls.push(slot);
            hooks.send();
            return { success: true, message: 'Sent' };
        },
        async waitForCondition(ready: (s: BotWorldState) => boolean, timeout: number) {
            timeouts.push(timeout);
            if (!ready(state)) { state.tick += 4; hooks.wait(); }
            if (!ready(state)) throw new Error('waitForCondition timed out');
            return state;
        },
    });
    return { action: new BotActions(sdk), sdk, state, shark, calls, hooks, timeouts };
}

test('ignored food dispatch retries against the live slot and confirms item loss', async () => {
    const f = fixture();
    f.hooks.wait = () => { f.shark.slot = 4; };
    f.hooks.send = () => { if (f.calls.length === 2) f.shark.count--; };
    const result = await f.action.eatFood({ ...f.shark });
    expect(result.success).toBeTrue();
    expect(f.calls).toEqual([1, 4]);
    expect(f.shark.count).toBe(1);
});

test('a late receipt during retry delay does not consume another food', async () => {
    const f = fixture();
    let waits = 0;
    f.hooks.wait = () => {
        if (++waits === 2) { f.shark.count--; f.state.player!.hp += 20; }
    };
    expect(await f.action.eatFood()).toEqual({ success: true, hpGained: 20, message: 'Ate Shark' });
    expect(f.calls).toEqual([1]);
});

test('natural regeneration without a consumption receipt is not success', async () => {
    const f = fixture();
    f.hooks.wait = () => { f.state.player!.hp++; };
    expect((await f.action.eatFood()).success).toBeFalse();
    expect(f.calls).toHaveLength(3);
    expect(f.shark.count).toBe(2);
});

test('a life change stops a pending food retry', async () => {
    const f = fixture();
    f.hooks.wait = () => { f.state.player!.lifeId++; };
    expect((await f.action.eatFood()).success).toBeFalse();
    expect(f.calls).toHaveLength(1);
});

test('urgent combat food returns after one short unconfirmed dispatch', async () => {
    const f = fixture();
    expect((await f.action.eatFood(f.shark, { urgent: true })).success).toBeFalse();
    expect(f.calls).toEqual([1]);
    expect(f.timeouts).toEqual([1200]);
    expect(f.shark.count).toBe(2);
});

test('urgent combat food confirms consumption even when a hit offsets healing', async () => {
    const f = fixture();
    f.hooks.wait = () => { f.shark.count--; };
    expect(await f.action.eatFood(f.shark, { urgent: true }))
        .toEqual({ success: true, hpGained: 0, message: 'Ate Shark' });
    expect(f.calls).toEqual([1]);
});


test('urgent food bounds a dispatch that never acknowledges', async () => {
    const f = fixture();
    const { executionWait } = await import('../execution-context');
    let released = false;
    const { sdk } = f;
    sdk.sendUseItem = () => executionWait<Awaited<ReturnType<BotSDK['sendUseItem']>>>(() => () => { released = true; });
    const began = performance.now();
    const result = await f.action.eatFood(f.shark, { urgent: true });
    expect(result.success).toBeFalse();
    expect(result.message).toContain('Urgent food deadline');
    expect(performance.now() - began).toBeLessThan(3000);
    expect(released).toBeTrue();
    expect(f.shark.count).toBe(2);
});

test('urgent food credits consumption even if the dispatch acknowledgment vanishes', async () => {
    const f = fixture();
    const { executionWait } = await import('../execution-context');
    const { sdk } = f;
    sdk.sendUseItem = () => {
        f.shark.count--;
        return executionWait<Awaited<ReturnType<BotSDK['sendUseItem']>>>(() => () => {});
    };
    expect((await f.action.eatFood(f.shark, { urgent: true })).success).toBeTrue();
    expect(f.shark.count).toBe(1);
});
