import { expect, test } from 'bun:test';
import type { BotSDK } from '../../../sdk';
import { requestCheckpointLogout } from './logout';

function client(samples: [number, boolean, number][], success = true) {
    const calls: number[] = [];
    function read() {
        const sample = samples.shift();
        if (!sample) throw new Error('Unexpected extra observation');
        const [tick, inCombat, lastDamageTick] = sample;
        return { tick, player: { combat: { inCombat, lastDamageTick } } };
    }
    const sdk = {
        waitForReady: read,
        waitForTicks(ticks: number) { expect(ticks).toBe(1); return read(); },
        sendClickComponent(id: number) {
            expect(samples.length).toBe(0);
            calls.push(id);
            return { success, message: 'rejected' };
        },
    } as unknown as BotSDK;
    return { sdk, calls };
}

test('the Viking stall handoff waits for the combat logout lock', async () => {
    const { sdk, calls } = client([[331, true, 322], [337, false, 322], [338, false, 322]]);
    await requestCheckpointLogout(sdk);
    expect(calls).toEqual([2458]);
});

test('a new hit and a lingering target keep the checkpoint pending', async () => {
    const { sdk, calls } = client([[331, true, 322], [338, true, 336], [351, false, 336],
        [352, true, 336], [353, false, 336]]);
    await requestCheckpointLogout(sdk);
    expect(calls).toEqual([2458]);
});

test('a peaceful start does not need a warm-up', async () => {
    const { sdk, calls } = client([[4, false, -1]]);
    await requestCheckpointLogout(sdk);
    expect(calls).toEqual([2458]);
});

test('a rejected logout remains a failure', async () => {
    const { sdk, calls } = client([[12, false, -1]], false);
    await expect(requestCheckpointLogout(sdk)).rejects.toThrow('rejected');
    expect(calls).toEqual([2458]);
});
