import { expect, test } from 'bun:test';
import { fletchPrototypeDart, forgePrototypeDartTip, recordAnvilAttempt } from './tourist-trap-dart';

test('a wasted batch allows a retry with a new feather supply and the original tip', async () => {
    const state = { feathers: 10, tip: true, dart: false };
    let attempts = 0, restocks = 0;
    await fletchPrototypeDart(() => ({...state}), async () => {
        restocks++;
        state.feathers += 10;
    }, async () => {
        attempts++;
        state.feathers -= 10;
        if (attempts === 2) Object.assign(state,{tip:false,dart:true});
    });
    expect([attempts,restocks,state.dart]).toEqual([2,1,true]);
});

test.each([[0,true],[9,true],[10,false]] as const)('no blind retry on loss %i, tip %s', async (loss,tip) => {
    const state = { feathers: 50, tip: true, dart: false };
    let tries = 0;
    await expect(fletchPrototypeDart(() => ({...state}), async () => {}, async () => {
        tries++;
        state.feathers -= loss;
        state.tip = tip;
    })).rejects.toThrow('Unconfirmed');
    expect(tries).toBe(1);
});

test('missed anvil interactions are bounded separately from failed Smithing rolls', () => {
    let misses = recordAnvilAttempt(3,3,0);
    expect(misses).toBe(1);
    misses = recordAnvilAttempt(3,3,misses);
    expect(misses).toBe(2);
    expect(() => recordAnvilAttempt(3,3,misses)).toThrow('Three consecutive');
    expect(recordAnvilAttempt(3,2,misses)).toBe(0);
    expect(() => recordAnvilAttempt(3,1,0)).toThrow('Unexpected');
});

test('fourteen single bar losses can be restocked before a successful forge', async () => {
    const state = { bars: 0, hammer: true, plans: true, tip: false };
    let attempts = 0;
    const failures: number[] = [];
    await forgePrototypeDartTip(() => ({ ...state }), async () => {
        expect(state.bars).toBe(0);
        state.bars++;
    }, async () => {
        state.bars--;
        if (++attempts === 15) state.tip = true;
    }, e => failures.push(e.rolls));
    expect(failures).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    expect([attempts, state.tip]).toEqual([15, true]);
});

test('fourteen lost batches keep the tip and replenish exactly ten feathers each time', async () => {
    const state = { feathers: 0, tip: true, dart: false };
    let attempts = 0, losses = 0;
    await fletchPrototypeDart(() => ({ ...state }), async () => {
        expect(state.feathers).toBe(0);
        state.feathers += 10;
    }, async () => {
        state.feathers -= 10;
        if (++attempts === 15) Object.assign(state, { tip: false, dart: true });
    }, left => { expect(left).toBe(0); losses++; });
    expect([attempts, losses, state.dart]).toEqual([15, 14, true]);
});

test.each([[0, 3], [2, 1], [-1, 1]])('unconfirmed bar loss %i does not permit ongoing rolls', async (delta, limit) => {
    const state = { bars: 2, hammer: true, plans: true, tip: false };
    let attempts = 0;
    await expect(forgePrototypeDartTip(() => ({ ...state }), async () => {}, async () => {
        attempts++;
        state.bars -= delta;
    }, () => {})).rejects.toThrow(delta ? 'Unexpected' : 'Three consecutive');
    expect(attempts).toBe(limit);
});

test.each(['hammer', 'plans', 'bars'])('missing %s after preparation blocks dispatch', async field => {
    const state = { bars: field === 'bars' ? 0 : 1, hammer: field !== 'hammer', plans: field !== 'plans', tip: false };
    let attempted = false;
    await expect(forgePrototypeDartTip(() => state, async () => {}, async () => {
        attempted = true;
    }, () => {})).rejects.toThrow('requires');
    expect(attempted).toBe(false);
});

test('a tip observed after returning to the anvil prevents another attempt', async () => {
    const state = { bars: 1, hammer: true, plans: true, tip: false };
    let attempts = 0;
    await forgePrototypeDartTip(() => ({ ...state }), async () => {
        if (attempts) state.tip = true;
    }, async () => { attempts++; state.bars--; }, () => {});
    expect(attempts).toBe(1);
});

test('a completed dart observed after restocking is not fletched again', async () => {
    const state = { feathers: 0, tip: true, dart: false };
    await fletchPrototypeDart(() => ({ ...state }), async () => {
        Object.assign(state, { tip: false, dart: true });
    }, async () => { throw new Error('Duplicate fletching'); });
    expect(state.dart).toBe(true);
});

test('a consumed bar without the retained plans cannot authorize another trip', async () => {
    const state = { bars: 1, hammer: true, plans: true, tip: false };
    let trips = 0;
    await expect(forgePrototypeDartTip(() => ({ ...state }), async () => { trips++; }, async () => {
        state.bars--;
        state.plans = false;
    }, () => {})).rejects.toThrow('Lost plans');
    expect(trips).toBe(1);
});

test('a loss followed by interrupted preparation never issues another smithing action', async () => {
    const state = { bars: 1, hammer: true, plans: true, tip: false };
    let attempts = 0;
    await expect(forgePrototypeDartTip(() => ({ ...state }), async () => {
        if (!state.bars) throw new Error('Interrupted');
    }, async () => { attempts++; state.bars--; }, () => {})).rejects.toThrow('Interrupted');
    expect(attempts).toBe(1);
});

test('a missing tip cannot trigger a feather purchase', async () => {
    const state = { feathers: 0, tip: false, dart: false };
    let orders = 0;
    await expect(fletchPrototypeDart(() => state, async () => { orders++; }, async () => {}))
        .rejects.toThrow('A dart tip');
    expect(orders).toBe(0);
});
