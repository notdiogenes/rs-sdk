import { expect, test } from 'bun:test';
import { executionContext } from '../../../sdk/execution-context';
import type { BotWorldState } from '../../../sdk/types';
import { distractJoe, princeAliGuardDrunk } from './prince-ali-joe';
import type { QuestContext } from './shared';

type Handoff = 'interrupted' | 'partial' | 'complete';

function fixture(handoffs: readonly Handoff[], journalFault?: 'stale' | 'unreadable' | 'old-stage' | 'unreadable-long' | 'earlier-stage',
    approachFailures = 0, onRetreat?: (count: number) => void) {
    const guard = 'Before I can free Prince Ali, I need to deal with the Guard.';
    const keli = 'The last thing I need to do is deal with Lady Keli.';
    const npc = { id: 916, name: 'Joe', index: 310, x: 3123, z: 3245, reachable: true };
    const player = { level: 0, hp: 99, isDead: false, combat: { lastDamageTick: -1, inCombat: false } };
    let state = { tick: 10, revision: 10, player, nearbyNpcs: [npc], questJournal: { 7342: 'in-progress' } } as unknown as BotWorldState;
    let stage = journalFault === 'earlier-stage' ? 'I need to speak to Leela.' : guard;
    let dialog = false;
    let beers = 3;
    let offers = 0;
    let retreats = 0;
    let bankOpen = false;
    let reads = 0;
    let restored = 0;
    const withdrawals: number[] = [];
    const observations: BotWorldState[] = [];
    const rejectedJournals: string[] = [];
    const journal = (text: string) => ({ title: 'The Rescue Of Prince Ali', text });
    const ctx = {
        bot: {
            closeInterface: async () => { state = { ...state, openQuestJournal: undefined }; dialog = false; },
            useItemOnNpc: async (item: { id: number }, target: { id: number }) => {
                expect(item.id).toBe(1917);
                expect(target.id).toBe(916);
                offers++;
                dialog = true;
                return { success: true };
            },
            travelTo: async () => ({ success: true }),
            openBank: async () => { bankOpen = true; return { success: true }; },
            closeBank: async () => { bankOpen = false; },
            withdrawItem: async (_item: unknown, amount: number) => {
                withdrawals.push(amount);
                beers += amount;
                return { success: true };
            },
        },
        sdk: {
            getState: () => state,
            waitForTicks: async (ticks: number) => {
                state = { ...state, tick: state.tick + ticks, revision: state.revision! + ticks };
                return state;
            },
            waitForCondition: async (predicate: (s: BotWorldState) => boolean) => {
                if (predicate(state)) return state;
                for (const next of observations.splice(0)) {
                    state = next;
                    if (predicate(state)) return state;
                    if (next.openQuestJournal) rejectedJournals.push(next.openQuestJournal.text);
                }
                throw new Error('waitForCondition timed out');
            },
            findNearbyNpc: () => npc,
            getDialog: () => dialog ? { isOpen: true, options: [{ text: 'Click here to continue' }] } : null,
            clickDialogByText: async () => {
                const handoff = handoffs[offers - 1];
                if (handoff === 'partial') beers--;
                if (handoff === 'complete') {
                    beers -= 3;
                    stage = keli;
                }
                dialog = false;
                return { success: true };
            },
            sendClickComponent: async () => {
                reads++;
                if (reads === 2 && journalFault === 'unreadable') return { success: true };
                if (reads >= 2 && reads <= 4 && journalFault === 'unreadable-long') return { success: true };
                if (reads === 2 && journalFault === 'stale') {
                    // The title is valid and the tick matches, but this older publication predates the transfer.
                    observations.push({ ...state, revision: state.revision! - 1, openQuestJournal: journal(guard) });
                }
                const text = reads === 2 && journalFault === 'old-stage' ? guard : stage;
                observations.push({ ...state, tick: state.tick + 1, revision: state.revision! + 1, openQuestJournal: journal(text) });
                return { success: true };
            },
            getInventory: () => Array.from({ length: beers }, () => ({ id: 1917, name: 'Beer', count: 1 })),
            getBankItems: () => [{ id: 1917, name: 'Beer', count: 3 }],
            isBankOpen: () => bankOpen,
        },
    } as unknown as QuestContext;

    return {
        run: () => distractJoe(ctx, {}, async () => {
            if (approachFailures-- > 0) throw new Error('The door did not confirm close.');
        }, async () => { retreats++; onRetreat?.(retreats); }, async () => { restored++; stage = guard; }),
        results: () => ({ offers, retreats, beers, withdrawals, reads, rejectedJournals, restored }),
        guard,
    };
}

test('Joe keeps cycling after the former four-attempt cutoff and a retreat timeout', async () => {
    const testRun = fixture(['interrupted', 'interrupted', 'interrupted', 'interrupted', 'interrupted', 'complete'],
        undefined, 0, count => { if (count === 4) throw new Error('The retreat route timed out.'); });
    expect(princeAliGuardDrunk.test(await testRun.run())).toBe(true);
    expect(testRun.results()).toMatchObject({ offers: 6, retreats: 6, beers: 0, withdrawals: [] });
});

test('Joe replaces only the beer consumed in a partial handoff', async () => {
    const testRun = fixture(['partial', 'complete']);
    expect(princeAliGuardDrunk.test(await testRun.run())).toBe(true);
    expect(testRun.results()).toMatchObject({ offers: 2, beers: 0, withdrawals: [1] });
});

test('Joe ignores an older journal publication after all three beers were transferred', async () => {
    const testRun = fixture(['complete'], 'stale');
    expect(princeAliGuardDrunk.test(await testRun.run())).toBe(true);
    expect(testRun.results()).toMatchObject({ offers: 1, beers: 0, withdrawals: [], rejectedJournals: [testRun.guard] });
});

test('Joe reopens an interrupted journal before making a retry or resupply decision', async () => {
    const testRun = fixture(['complete'], 'unreadable');
    expect(princeAliGuardDrunk.test(await testRun.run())).toBe(true);
    expect(testRun.results()).toMatchObject({ offers: 1, retreats: 1, beers: 0, withdrawals: [], reads: 3 });
});

test('Joe stops promptly when cancellation interrupts the retry cycle', async () => {
    const controller = new AbortController();
    const testRun = fixture([], undefined, 0, count => {
        if (count === 8) controller.abort(new Error('Task cancelled'));
    });
    await expect(executionContext.run({ signal: controller.signal }, testRun.run)).rejects.toThrow('Task cancelled');
    expect(testRun.results()).toMatchObject({ offers: 8, retreats: 8, beers: 3, withdrawals: [] });
});

test('Joe reconciles a completed transfer after all initial journal reads are interrupted', async () => {
    const testRun = fixture(['complete'], 'unreadable-long');
    expect(princeAliGuardDrunk.test(await testRun.run())).toBe(true);
    expect(testRun.results()).toMatchObject({ offers: 1, retreats: 3, beers: 0, withdrawals: [], reads: 5 });
});

test('Joe restores the guard stage when the journal points back to Leela', async () => {
    const testRun = fixture(['complete'], 'earlier-stage');
    expect(princeAliGuardDrunk.test(await testRun.run())).toBe(true);
    expect(testRun.results()).toMatchObject({ restored: 1, offers: 1, beers: 0 });
});

test('Joe verifies a fresh scroll that still shows the guard after three beers disappeared', async () => {
    const testRun = fixture(['complete'], 'old-stage');
    expect(princeAliGuardDrunk.test(await testRun.run())).toBe(true);
    expect(testRun.results()).toMatchObject({ offers: 1, beers: 0, withdrawals: [], reads: 3 });
});

test('Joe receives beer only after the jail approach confirms isolation', async () => {
    const testRun = fixture(['complete'], undefined, 1);
    expect(princeAliGuardDrunk.test(await testRun.run())).toBe(true);
    expect(testRun.results()).toMatchObject({ offers: 1, retreats: 1, beers: 0, withdrawals: [], reads: 2 });
});
