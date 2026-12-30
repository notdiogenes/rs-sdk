import { expect, spyOn, test } from 'bun:test';
import * as audit from '../../../sdk/audit-trace';
import { executionContext, executionWait } from '../../../sdk/execution-context';
import type { BotWorldState } from '../../../sdk/types';
import { barrows } from '../barrows';
import { care } from './combat';
import type { BarrowsContext } from './context';
import * as crypts from './crypts';
import * as preparation from './preparation';
import { prepareTrip, recoverExpedition } from './recovery';
import * as tunnels from './tunnels';

const item = (id: number, slot: number) => ({ id, slot, count: 1, name: 'item-' + id, optionsWithIndex: [] });
const equipment = [item(1163, 0), item(4151, 3), item(1127, 4)];

function fixture() {
    const listeners = new Set<(s: BotWorldState) => void>();
    const events: string[] = [];
    let state = {
        tick: 10, inGame: true, player: { lifeId: 1, hp: 99, isDead: false, worldX: 3253, worldZ: 3420 },
        dialog: { isOpen: false }, bank: { isOpen: false }, questJournal: { 8115: 'complete' },
        inventory: [item(952, 0)], equipment, barrows: { layout: 4, kills: 59 | (541 << 6) | (5 << 17) },
    } as unknown as BotWorldState;
    const ctx = {
        log: (event: string) => events.push(event),
        sdk: {
            getState: () => state, getStateAge: () => 0, waitForReady: async () => state,
            getEquipment: () => state.equipment, getInventory: () => state.inventory,
            onStateUpdate(callback: (s: BotWorldState) => void) {
                listeners.add(callback);
                return () => listeners.delete(callback);
            },
            onConnectionStateChange: () => () => {},
        },
    } as unknown as BarrowsContext;
    function update(tick: number, lifeId: number, dead = false, updates: Partial<BotWorldState> = {}) {
        state = { ...state, tick, ...updates, player: { ...state.player!, lifeId, isDead: dead, hp: dead ? 0 : 99 } };
        for (const listener of [...listeners]) listener(state);
    }
    async function publish(tick: number, lifeId: number, dead = false) {
        update(tick, lifeId, dead);
        await Bun.sleep(0);
    }
    return { ctx, events, publish, update, listeners };
}

test('two deaths cancel outstanding work and resume from saved crypt credit after advancing living ticks', async () => {
    const { ctx, events, listeners, publish } = fixture();
    const attempts: number[] = [];
    let cancelled = 0;
    const run = recoverExpedition(ctx, async life => {
        const state = ctx.sdk.getState()!;
        attempts.push(state.tick);
        expect(state.barrows!.kills & 63).toBe(59);
        expect(state.questJournal?.[8115]).toBe('complete');
        if (life < 3) await executionWait<void>(() => () => { cancelled++; });
    });
    await Bun.sleep(0);
    for (const life of [1, 2]) {
        const tick = 10 * life;
        await publish(tick + 1, life, true);
        await publish(tick + 2, life);
        await publish(tick + 3, life + 1);
        await publish(tick + 3, life + 1);
        expect(attempts).toHaveLength(life);
        await publish(tick + 4, life + 1);
    }
    await run;
    expect(cancelled).toBe(2);
    expect(attempts).toEqual([10, 14, 24]);
    expect(events).toEqual(['start', 'resume', 'resume']);
    expect(listeners.size).toBe(0);
});

test.each(['partial', 'total'])('a %s kit loss at the bank invalidates the prepared handoff', async mode => {
    const { ctx, events, publish, update } = fixture();
    let loads = 0;
    const prepare = spyOn(preparation, 'prepare').mockImplementation(async attempt => {
        if (++loads === 1) {
            update(11, 1, false, { inventory: [], equipment: mode === 'partial' ? equipment.slice(1) : [] });
            if (mode === 'total') throw new Error('Interrupted withdrawal');
        } else {
            update(14, 1, false, { inventory: [item(952, 0)], equipment });
        }
        attempt.log('barrows-ready', { source: 'bank' });
    });
    try {
        const run = recoverExpedition(ctx, () => prepareTrip(ctx));
        await Bun.sleep(0);
        await publish(12, 1);
        await publish(13, 1);
        await run;
        expect(events).toEqual(['start', 'kit-loss', 'resume', 'barrows-ready']);
        expect(loads).toBe(2);
    } finally {
        prepare.mockRestore();
    }
});

test('without evidence of an interruption a failed prerequisite is preserved', async () => {
    const { ctx, events } = fixture();
    const prepare = spyOn(preparation, 'prepare').mockRejectedValue(new Error('Unavailable prerequisite'));
    try {
        await expect(recoverExpedition(ctx, () => prepareTrip(ctx))).rejects.toThrow('Unavailable prerequisite');
        expect(events).toEqual(['start']);
        expect(prepare).toHaveBeenCalledTimes(1);
    } finally {
        prepare.mockRestore();
    }
});

test('out of prayer doses in the tunnels retreats and prepares again with the same crypt credit', async () => {
    const { ctx } = fixture();
    const state = ctx.sdk.getState()!;
    Object.assign(state.player!, { worldX: 3566, worldZ: 9712, level: 0 });
    state.prayers = { prayerLevel: 43, prayerPoints: 4, activePrayers: [] };
    const saved = { ...state.barrows! };
    const run = spyOn(tunnels, 'runTunnels').mockImplementation(async () => {
        await care(ctx, 2);
        throw new Error('Unexpected tunnel continuation without protection.');
    });
    const escape = spyOn(preparation, 'escape').mockImplementation(async () => {
        Object.assign(state.player!, { worldX: 3253, worldZ: 3420 });
    });
    const prepare = spyOn(preparation, 'prepare').mockImplementation(async attempt => {
        expect(state.barrows).toEqual(saved);
        state.inventory.push(item(2434, 1));
        attempt.log('barrows-ready', { source: 'bank' });
    });
    try {
        const env = { SERVER: '127.0.0.1:1', GATEWAY_URL: 'ws://127.0.0.1:1', BOT_USERNAME: 'sp123456789',
            RS_BENCH_STOP: 'prepare' };
        await executionContext.run({ signal: new AbortController().signal,
            fleet: { env, send: () => true, subscribe: () => () => {} } }, () => barrows(ctx));
        expect(run).toHaveBeenCalledTimes(1);
        expect(escape).toHaveBeenCalledTimes(1);
        expect(prepare).toHaveBeenCalledTimes(1);
    } finally {
        for (const spy of [prepare, escape, run]) spy.mockRestore();
    }
});

test('a death during deposit discards the previous reward and only credits the next verified chest', async () => {
    const { ctx, publish } = fixture();
    const receipts: object[] = [];
    const proof = spyOn(audit, 'auditEvent').mockImplementation((kind, name, data = {}) => {
        if (kind === 'milestone' && name === 'barrows-chest-banked') receipts.push(data);
    });
    const prepare = spyOn(preparation, 'prepare').mockImplementation(async attempt => attempt.log('barrows-ready', {}));
    const travel = spyOn(preparation, 'travel').mockResolvedValue(undefined);
    const enter = spyOn(crypts, 'enterTunnels').mockResolvedValue(undefined);
    const loot = spyOn(tunnels, 'runTunnels').mockImplementation(async () => {
        ctx.sdk.getState()!.barrows = { layout: 1 << 26, kills: 63 | (1000 << 6) };
        return new Map([[995, ctx.sdk.getState()!.player!.lifeId * 100]]);
    });
    const escape = spyOn(preparation, 'escape').mockImplementation(async () => {
        ctx.sdk.getState()!.barrows = { layout: 0, kills: 0 };
    });
    const bank = spyOn(preparation, 'bankRewards').mockImplementation(async (_, gains) => {
        if (gains.get(995) === 100) await executionWait<void>(() => () => {});
    });
    try {
        const run = barrows(ctx);
        await Bun.sleep(0);
        expect(bank).toHaveBeenCalledTimes(1);
        await publish(11, 1, true);
        await publish(12, 2);
        expect(receipts).toEqual([]);
        await publish(13, 2);
        await run;
        expect(bank).toHaveBeenCalledTimes(2);
        expect(receipts).toEqual([{ brothers: 6, potential: 1012, loot: { 995: 200 }, lifeId: 2, tick: 13 }]);
    } finally {
        for (const spy of [bank, escape, loot, enter, travel, prepare, proof]) spy.mockRestore();
    }
});

test('a standalone recovery keeps witnessed kills but must recheck the drain on the new life', async () => {
    const { ctx, publish, events, listeners } = fixture();
    const s = ctx.sdk.getState()!;
    delete s.barrows;
    delete s.questJournal;
    Object.assign(s, { combatTargetTelemetryVersion: 2, prayers: {
        prayerPoints: 43, prayerLevel: 43, activePrayers: Array(15).fill(false),
    } });
    const run = recoverExpedition(ctx, async life => {
        const evidence = ctx.standalone!;
        expect(evidence.sixConfirmed).toBe(false);
        if (life === 1) {
            for (let id = 2025; id <= 2030; id++) evidence.credit(id);
            evidence.sixConfirmed = true;
            await executionWait<void>(() => () => {});
        } else expect(evidence.read()).toMatchObject({ kills: 63, brothers: 6, looted: false });
    });
    await Bun.sleep(0);
    await publish(11, 1, true);
    await publish(12, 2);
    await publish(13, 2);
    await run;
    expect(events).toEqual(['start', 'resume']);
    expect(listeners.size).toBe(0);
});
