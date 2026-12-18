import { expect, test } from 'bun:test';
import { observeGamePacketSend, readGamePacketProbe, startGamePacketProbe } from '../src/web/game-packet-probe.js';

test('reports packet send outcomes only for the opaque game session', async () => {
    const key = crypto.randomUUID();
    const sample = startGamePacketProbe(key)!;
    expect(startGamePacketProbe(key)).toBeUndefined();
    expect(startGamePacketProbe('not a session ID')).toBeUndefined();
    observeGamePacketSend(sample, 24);
    observeGamePacketSend(sample, -1);
    observeGamePacketSend(sample, 0);
    const response = readGamePacketProbe(key, 42);
    expect(await response.json()).toMatchObject({
        version: 1, tick: 42, attempted: 3, accepted: 1, queued: 1, dropped: 1,
        lastAcceptedAt: expect.any(Number),
    });
    expect(readGamePacketProbe(null, 42).status).toBe(404);
    expect(readGamePacketProbe(crypto.randomUUID(), 42).status).toBe(404);
});
