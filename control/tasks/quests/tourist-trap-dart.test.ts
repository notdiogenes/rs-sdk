import { expect, test } from 'bun:test';
import { fletchPrototypeDart, recordAnvilAttempt } from './tourist-trap-dart';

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
