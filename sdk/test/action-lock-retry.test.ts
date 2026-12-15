import { expect, test } from 'bun:test';
import { BotActions } from '../actions';
import { BotSDK } from '../index';
import type { BotWorldState } from '../types';

function fixture() {
    const sdk = new BotSDK({ botUsername: 'test' });
    const listeners = new Set<(state: BotWorldState) => void>();
    const loc = { id: 2472, name: 'Portal', x: 2464, z: 4829, level: 0, distance: 1, optionsWithIndex: [{ opIndex: 1, text: 'Use' }] };
    const npc = { id: 1, index: 4, name: 'Guide', x: 2464, z: 4829, distance: 1, optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }] };
    let state = {
        inGame: true, tick: 300, player: { x: 2464, z: 4830, worldX: 2464, worldZ: 4830, level: 0, lifeId: 1, animId: -1 },
        dialog: { isOpen: false }, interface: { isOpen: false }, nearbyLocs: [loc], nearbyNpcs: [npc], gameMessages: [],
        opFeedback: { mapFlagUnsetCount: 4, lastMapFlagUnsetTick: 296, opRejectedCount: 4, lastOpRejectedTick: 296 },
    } as unknown as BotWorldState;
    const walks: number[] = [];
    const clicks: number[] = [];
    const dispatched = { success: true, message: 'Dispatched' };
    Object.assign(sdk, {
        state,
        onStateUpdate(listener: (state: BotWorldState) => void) {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
        },
        sendFindPath: async () => ({ success: true, reachedDestination: true, waypoints: [{ x: 2464, z: 4818, level: 0 }] }),
        sendWalk: async () => { walks.push(state.tick); return dispatched; },
        sendInteractLoc: async () => { clicks.push(state.tick); return dispatched; },
        sendInteractNpc: async () => { clicks.push(state.tick); return dispatched; },
    });
    function update(tick: number, options: { rejected?: number; position?: { worldX: number; worldZ: number }; dialog?: boolean;
        patch?: Partial<BotWorldState> } = {}) {
        const previous = state.opFeedback!;
        state = {
            ...state, tick, player: { ...state.player!, ...options.position },
            dialog: { ...state.dialog, isOpen: options.dialog ?? state.dialog.isOpen },
            opFeedback: options.rejected === undefined ? previous : {
                mapFlagUnsetCount: options.rejected, lastMapFlagUnsetTick: tick,
                opRejectedCount: options.rejected, lastOpRejectedTick: tick,
            }, ...options.patch,
        };
        Object.assign(sdk, { state });
        for (const listener of listeners) listener(state);
    }
    const bot = new BotActions(sdk);
    Object.assign(bot, { dismissBlockingUI: async () => {} });
    return { sdk, bot, update, walks, clicks };
}

test('walkTo retries a fresh lock rejection after the cooldown', async () => {
    const { bot, update, walks } = fixture();
    const walk = bot.walkTo(2464, 4817, 4);
    await Bun.sleep(0);
    update(301, { rejected: 5 });
    update(303);
    await Bun.sleep(0);
    expect(walks).toEqual([300]);
    update(305);
    await Bun.sleep(0);
    expect(walks).toEqual([300, 305]);
    update(306, { position: { worldX: 2464, worldZ: 4818 } });
    await expect(walk).resolves.toMatchObject({ success: true });
});

test('walkTo watches for delayed arrival without replaying a stationary command', async () => {
    const { bot, update, walks } = fixture();
    const walk = bot.walkTo(2464, 4817, 4);
    await Bun.sleep(0);
    update(303);
    await Bun.sleep(0);
    update(306, { position: { worldX: 2464, worldZ: 4818 } });
    await expect(walk).resolves.toMatchObject({ success: true });
    expect(walks).toEqual([300]);
});

test('walkTo replans after the lock retry if that command still stalls', async () => {
    const { bot, update, walks } = fixture();
    const walk = bot.walkTo(2464, 4817, 4);
    await Bun.sleep(0);
    update(301, { rejected: 5 });
    update(303);
    await Bun.sleep(0);
    update(305);
    await Bun.sleep(0);
    update(306, { rejected: 6 });
    update(308);
    await Bun.sleep(0);
    expect(walks).toEqual([300, 305]);
    update(312);
    await Bun.sleep(0);
    expect(walks).toEqual([300, 305, 312]);
    update(313, { position: { worldX: 2464, worldZ: 4818 } });
    await expect(walk).resolves.toMatchObject({ success: true });
});

test.each([false, true])('interaction verifies arrival without replaying a completed action (early effect: %s)', async early => {
    const { sdk, update, clicks } = fixture();
    const outside = { worldX: 2858, worldZ: 3378 };
    const landing = sdk.interactUntil(() => sdk.sendInteractLoc(2464, 4817, 2472),
        state => state.player?.worldX === outside.worldX && state.player.worldZ === outside.worldZ);
    await Bun.sleep(0);
    update(301, { rejected: 6 });
    await Bun.sleep(0);
    if (!early) {
        update(305);
        await Bun.sleep(0);
    }
    update(306, { position: outside });
    await expect(landing).resolves.toMatchObject({ player: outside });
    expect(clicks).toEqual(early ? [300] : [300, 305]);
});

test('an unconfirmed interaction without fresh rejection is never replayed', async () => {
    const { sdk, clicks } = fixture();
    await expect(sdk.interactUntil(() => sdk.sendInteractLoc(2464, 4817, 2472), () => false, 25)).rejects.toThrow('timeout');
    expect(clicks).toEqual([300]);
});

test.each(['loc', 'npc'] as const)('the standard %s interaction retries when the same target is still visible', async kind => {
    const { bot, update, clicks } = fixture();
    const pending = kind === 'loc' ? bot.interactLoc(/^Portal$/) : bot.interactNpc(/^Guide$/);
    await Bun.sleep(0);
    update(301, { rejected: 6 });
    update(302);
    await Bun.sleep(0);
    expect(clicks).toEqual([300]);
    update(305);
    await Bun.sleep(0);
    expect(clicks).toEqual([300, 305]);
    update(306, { dialog: true });
    await expect(pending).resolves.toMatchObject({ success: true });
});

test('smithAtAnvil can reopen the interface after a previous bar’s delay', async () => {
    const { sdk, bot, update, clicks } = fixture();
    const anvil = { ...sdk.getState()!.nearbyLocs[0]!, id: 2783, name: 'Anvil' };
    const smithing = { name: 'Smithing', level: 10, baseLevel: 10, experience: 1200 };
    update(300, { patch: { nearbyLocs: [anvil], skills: [smithing] } });
    const hammer = { id: 2347, name: 'Hammer', slot: 0 };
    const bar = { id: 2349, name: 'Bronze bar', slot: 1 };
    Object.assign(sdk, {
        findInventoryItem: (pattern: RegExp) => [hammer, bar].find(item => pattern.test(item.name)) ?? null,
        async sendUseItemOnLoc() { clicks.push(sdk.getState()!.tick); return { success: true, message: 'Dispatched' }; },
        async sendClickComponentWithOption() {
            update(307, { patch: { skills: [{ ...smithing, experience: 1212 }] } });
            return { success: true, message: 'Dispatched' };
        },
    });
    const pending = bot.smithAtAnvil('bronze dagger');
    await Bun.sleep(0);
    update(301, { rejected: 5 });
    await Bun.sleep(0);
    update(305);
    await Bun.sleep(0);
    expect(clicks).toEqual([300, 305]);
    update(306, { patch: { interface: { isOpen: true, interfaceId: 994 } as BotWorldState['interface'] } });
    await expect(pending).resolves.toMatchObject({ success: true, xpGained: 12 });
});
