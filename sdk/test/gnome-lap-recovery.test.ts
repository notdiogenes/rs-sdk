import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { interruptedGnomeLap } from '../../control/gnome-agility-course';

test('a parent skill can recover from a restart at each stage of an unfinished lap', () => {
    const steps = [
        [2474, 3427, 0, 'first-net'], [2474, 3422, 1, 'tree-up'],
        [2473, 3420, 2, 'rope'], [2485, 3420, 2, 'tree-down'],
        [2485, 3425, 0, 'second-net'], [2484, 3430, 0, 'pipe'],
    ] as const;
    for (const [worldX, worldZ, level, expected] of steps)
        assert.equal(interruptedGnomeLap({ worldX, worldZ, level })?.name, expected);
});

test('do not start another lap or divert unrelated travel', () => {
    assert.equal(interruptedGnomeLap(null), undefined);
    for (const [worldX, worldZ, level] of [[2484, 3437, 0], [2474, 3436, 0], [2473, 3420, 0],
        [3012, 3355, 0], [3012, 3355, 2], [2484, 3421, 3]] as const)
        assert.equal(interruptedGnomeLap({ worldX, worldZ, level }), undefined);
});
