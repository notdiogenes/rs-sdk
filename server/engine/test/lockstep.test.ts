import { expect, test } from 'bun:test';
import { barrier, mix, randomStream } from '../tools/lockstep/clock.js';

test('lockstep needs a new input from every connected participant, even with queued bytes', () => {
    const first = { available: 3, state: 1 };
    const second = { available: 0, state: 1 };
    const ready = barrier([first, second]);
    expect(ready()).toBe(false);
    second.available++;
    expect(ready()).toBe(false);
    first.available++;
    expect(ready()).toBe(true);
    const next = barrier([first, second]);
    expect(next()).toBe(false);
    first.available++;
    second.state = -1;
    expect(next()).toBe(true);
    expect(barrier([])()).toBe(true);
});

test('case seeds use both halves and reseeding a tick isolates unrelated draws', () => {
    const sample = (seed: number, tick: number) => randomStream(mix(mix(seed, Math.floor(seed / 2 ** 32)), tick));
    const a = sample(100, 6);
    const b = sample(100, 6);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    a();
    expect(sample(100, 7)()).toBe(sample(100, 7)());
    expect(sample(100, 7)()).not.toBe(sample(100 + 2 ** 32, 7)());
    expect(sample(100, 7)()).not.toBe(sample(101, 7)());
    expect(sample(100, 7)()).not.toBe(sample(100, 6)());
});

test('offline rolls repeat per frame and track mining draw positions', async () => {
    const { seedRolls, simulationRoll, rollIndex, endRolls } = await import('../tools/lockstep/rolls.js');
    try {
        seedRolls(123, 9);
        const pair = [simulationRoll(), simulationRoll()];
        expect(rollIndex()).toBe(2);
        seedRolls(123, 9);
        expect(rollIndex()).toBe(0);
        expect([simulationRoll(), simulationRoll()]).toEqual(pair);
        seedRolls(123, 10);
        expect(simulationRoll()).not.toBe(pair[0]);
    } finally {
        endRolls();
    }
});
