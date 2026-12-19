import { expect, test } from 'bun:test';
import { BotActions } from '../actions';
import type { BotSDK } from '../index';
import type { BotWorldState } from '../types';

const frame = (tick: number, revision: number, modal = true, bank = true, bars = 2) => ({
    tick, revision, interface: { isOpen: modal },
    bank: { isOpen: bank, items: bars ? [{ id: 2353, count: bars }] : [] },
}) as unknown as BotWorldState;

function fixture(windows: BotWorldState[][], initial: BotWorldState | null = frame(16, 18)) {
    let state = initial;
    const closes: number[] = [];
    const sdk = {
        getState: () => state,
        sendCloseModal: async () => { closes.push(state!.tick); return { success: true }; },
        waitForCondition: async (closed: (s: BotWorldState) => boolean, timeout: number) => {
            expect(timeout).toBe(5000);
            for (const next of windows.shift()!) {
                state = next;
                if (closed(next)) return next;
            }
            throw new Error('waitForCondition timed out');
        },
        waitForTicks: async () => { state = windows[0]!.shift()!; },
    };
    return { close: () => new BotActions(sdk as unknown as BotSDK).closeBank(), closes, state: sdk.getState };
}

test('second bank close waits through an empty stock frame until both UI flags clear', async () => {
    // #209 deposit--finish: the retry was dispatched at 28. Tick 30
    // revision 33 cleared stock, but only revision 34 closed the bank.
    const f = fixture([[frame(28, 30)], [
        frame(29, 31), frame(30, 33, true, true, 0), frame(30, 34, false, false, 0),
    ]]);
    expect((await f.close()).success).toBe(true);
    expect(f.closes).toEqual([16, 28]);
    expect(f.state()?.revision).toBe(34);
});

for (const [modal, bank] of [[true,true], [false,true], [true,false]] as const) {
    test('the retry times out when either flag stays open ' + [modal,bank], async () => {
        const f = fixture([[frame(28, 30)], [frame(29, 31, modal, bank, 0)]]);
        const result = await f.close();
        expect(result.success).toBe(false);
        expect(result.message).toStartWith('Bank close timeout');
        expect(f.closes).toEqual([16,28]);
    });
}

test('a confirmed close does not dispatch twice', async () => {
    const f = fixture([[frame(17, 20, false, true), frame(18, 21, false, false, 0)]]);
    expect((await f.close()).success).toBe(true);
    expect(f.closes).toEqual([16]);
});

test('a missing bank observation cannot confirm a close', async () => {
    const f = fixture([], null);
    expect((await f.close()).success).toBe(false);
    expect(f.closes).toEqual([]);
});
