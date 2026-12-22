import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { hostScheduling, summarizeMonitorHistory } from './dashboard-monitor';
import { fleetHealth } from './fleet-health';
import { fleetEncoder, fleetDecoder, type FleetStateFrame } from '../sdk/fleet-telemetry';
import { localFrames } from '../server/gateway/local-frames';

test('alert only on sustained trouble and clear with recovery', () => {
    const health = fleetHealth();
    const start = Date.now() - 60_000;
    const sample = (at: number, bad: boolean) => health.sample({
        at, processes: [{ kind: 'toolkit-planner', pid: 1, bot: null, startedAt: '', cpuPercent: bad ? 92 : 5, rssBytes: null }],
        host: { availableBytes: bad ? 120_000_000 : 900_000_000, memoryFullAvg10: 0, ioFullAvg10: null, plannerWorkers: bad ? 2 : 1 },
    });
    sample(start, true);
    health.roster(9, 5, undefined, start);
    assert.equal(health.status(), '');
    for (let offset = 500; offset <= 60_000; offset += 500) sample(start + offset, true);
    health.roster(9, 5, start - 300_000, start + 60_000);
    for (const label of ['CPU', 'memory', 'workers', 'offline', 'Deployment']) assert.ok(health.status().includes(label));
    assert.ok(health.overloaded());
    sample(start + 60_500, false);
    health.roster(0, 0, undefined, start + 60_500);
    assert.equal(health.status(), '');
    assert.equal(health.overloaded(), false);
});

test('local frames are ordered, single-use, isolated by socket and bounded', () => {
    const frames = localFrames();
    const a = {}, b = {};
    const ids = Array.from({ length: 8 }, (_, tick) => frames.stage(a, { tick })!);
    assert.equal(frames.stage(a, {}), undefined);
    ids.forEach((id, tick) => {
        assert.equal(frames.take(b, id), undefined);
        assert.deepEqual(frames.take(a, id), { tick });
        assert.equal(frames.take(a, id), undefined);
    });
    assert.ok(frames.stage(a, {}));
});

test('nine native sessions reconstruct changing fields, discard gaps and resync', () => {
    const sessions = Array.from({ length: 9 }, (_, bot) => ({
        encode: fleetEncoder(), decode: fleetDecoder(), skills: [{ name: 'Magic', experience: bot }],
    }));
    for (let tick = 1; tick <= 130; tick++) for (const { encode, decode, skills } of sessions) {
        const frame = { type: 'fleet-state', at: tick, state: {
            tick, skills, player: null, ...(tick % 2 ? { equipment: [] } : {}), inventory: [{ count: tick }],
        } } as unknown as FleetStateFrame;
        const wire = JSON.parse(JSON.stringify(encode(frame)));
        if (tick === 70) continue;
        const value = decode(wire);
        if (tick > 70 && tick < 129) assert.equal(value, undefined);
        else assert.deepEqual(value, frame);
    }
});

test('host scheduling uses eight CPU counters and skips missing or reset readings', () => {
    const sample = hostScheduling();
    assert.equal(sample('cpu  0 0 0 0 0 0 0 0 0 0'), null);
    assert.equal(sample('cpu  30 0 10 40 0 0 0 20 15 0\ncpu0 1 2 3 4'), 20);
    assert.equal(sample('cpu  1 0 0 0 0 0 0 0'), null);
    assert.equal(sample(''), null);
    assert.equal(sample('cpu  10 0 0 0 0 0 0 0'), null);
    assert.equal(sample('cpu  20 0 0 0 0 0 0 0'), 0);
    const history = [null, 0, 20].map((stealPercent, at) => ({ at, processes: [],
        host: { availableBytes: null, memoryFullAvg10: null, ioFullAvg10: null, plannerWorkers: 1, stealPercent } }));
    assert.equal(summarizeMonitorHistory(history).stealPercent?.mean, 10);
});
