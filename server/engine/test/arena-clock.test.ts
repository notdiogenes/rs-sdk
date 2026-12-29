import { expect, test } from 'bun:test';
import { arenaClock } from '../tools/lockstep/arena-clock.js';

test('a parked duel only advances on wake and cannot double-start a fight', async () => {
    const clock = arenaClock();
    let ticks = 0;
    let pulses = 0;
    const pulse = () => {
        pulses++;
        return true;
    };
    clock.park(() => ticks++, pulse, 5);
    expect(() => clock.park(() => ticks++, pulse, 5)).toThrow();
    await Bun.sleep(25);
    expect(pulses).toBeGreaterThan(0);
    expect(ticks).toBe(0);
    clock.wake();
    clock.wake();
    expect(ticks).toBe(0);
    const stopped = pulses;
    await Bun.sleep(25);
    expect(ticks).toBe(1);
    expect(pulses).toBe(stopped);
});

test('login can wake a parked world which can then park again for Ready', async () => {
    const clock = arenaClock();
    let ticks = 0;
    await new Promise<void>(resolve => {
        clock.park(() => {
            ticks++;
            clock.park(() => ticks++);
            resolve();
        });
        clock.wake();
    });
    expect(ticks).toBe(1);
    clock.wake();
    await Bun.sleep(15);
    expect(ticks).toBe(2);
});
