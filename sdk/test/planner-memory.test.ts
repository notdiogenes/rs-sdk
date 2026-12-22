import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { plannerBlock, plannerMemory } from '../planner-memory';

const MiB = 1024 ** 2;

test('Linux guard reads MemAvailable and fails closed on missing telemetry', () => {
    assert.deepEqual(plannerMemory('MemTotal: 2048 kB\nMemFree: 31 kB\nMemAvailable: 512 kB\n'),
        { total: 2 * MiB, available: MiB / 2 });
    for (const bad of ['', 'MemFree: 31 kB', 'MemTotal: 2048 kB\nMemAvailable: ?']) {
        assert.ok(plannerBlock('private', plannerMemory(bad)));
        assert.ok(plannerBlock('compatibility', plannerMemory(bad)));
    }
});

test('small fleet hosts never fan out private planners even with simultaneous cold starts', () => {
    for (const available of [1500 * MiB, 691290112, 525312000, 505958400, 213520384]) {
        for (let bot = 0; bot < 9; bot++) {
            assert.ok(plannerBlock('private', { total: 2048 * MiB, available }));
        }
    }
});

test('only allow cold starts at or above each reserve', () => {
    const total = 4096 * MiB;
    for (const kind of ['private', 'compatibility'] as const) {
        const floor = (kind === 'private' ? 768 : 512) * MiB;
        assert.ok(plannerBlock(kind, { total, available: floor - 1 }));
        assert.equal(plannerBlock(kind, { total, available: floor }), undefined);
    }
});
