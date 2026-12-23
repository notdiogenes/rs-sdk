import { expect, test } from 'bun:test';
import { workerProfile, useSmallHeap } from './runtime-profile';
import { fleetHealth } from './fleet-health';
import { named, byField, quantity } from '../sdk/state-lookups';

test('thread measurements reset each interval and outer operations span nested calls', () => {
    let cpu = 0, wall = 0;
    const profile = workerProfile('cook', 'small', () => cpu, () => wall);
    profile.observe('tick', 1);
    profile.observe('tick', 1);
    profile.observe('intent', 'fish');
    cpu = 2;
    profile.observe('intent', 'walk');
    profile.observe('result', 'walk');
    profile.observe('tick', 2);
    cpu = 8; wall = 200;
    profile.observe('result', 'fish');
    expect(profile.sample()).toMatchObject({ cpuPercent: 4, cpuMsPerTick: 4, ticks: 2, operations: 2, operationCpuMs: 8 });
    wall += 100;
    expect(profile.sample()).toMatchObject({ ticks: 0, operations: 0, cpuPercent: 0 });
});

test('standard heap trials require available memory and stay bounded', () => {
    const ample = 1024 ** 3;
    expect(useSmallHeap(undefined, 0, 0)).toBe(true);
    expect(useSmallHeap(undefined, 0, 512 * 1024 ** 2)).toBe(true);
    expect(useSmallHeap('small', 0, ample)).toBe(true);
    expect(useSmallHeap(undefined, 2, ample)).toBe(true);
    expect(useSmallHeap(undefined, 1, ample)).toBe(true);
    expect(useSmallHeap('paired', 1, ample)).toBe(false);
    expect(useSmallHeap('paired', 2, ample)).toBe(true);
    expect(useSmallHeap('paired', 0, 0)).toBe(true);
});

test('high aggregate CPU defers maintenance independently of the planner', () => {
    const health = fleetHealth();
    const sample = (cpuPercent: number) => health.sample({ at: Date.now(), processes: [{ cpuPercent, kind: 'task' }] } as any);
    sample(95);
    expect(health.deferMaintenance()).toBe(true);
    expect(health.overloaded()).toBe(false);
    sample(30);
    expect(health.deferMaintenance()).toBe(false);
});

test('lookup indexes follow replaced fields, preserve first matches and isolate sessions', () => {
    const a = [{ slot: 2, name: 'Raw shark', count: 2 }, { slot: 3, name: 'Shark', count: 5 }];
    const b = [{ slot: 2, name: 'Bread', count: 1 }];
    expect(named(a, /shark/i)).toBe(a[1]!);
    expect(named(a, /shark/i)).toBe(a[1]!);
    expect(quantity(a, /shark/gi)).toBe(7);
    expect(quantity(b, /shark/gi)).toBe(0);
    expect(byField(a, 'slot', 2)).toBe(a[0]!);
    expect(byField(b, 'slot', 2)).toBe(b[0]!);
    expect(named(b, 'shark')).toBeNull();
});

test('SDK stage totals reset independently and ignore invalid measurements', () => {
    const worker = workerProfile('test', 'small');
    worker.observe('frames', 2);
    worker.observe('parseMs', 1);
    worker.observe('parseMs', 0.5);
    worker.observe('parseMs', NaN);
    worker.observe('postMs', -1);
    worker.observe('constructor', 10);
    const first = worker.sample();
    expect(worker.sample().sdkStages).toMatchObject({ frames: 0, parseMs: 0 });
    expect(first.sdkStages).toMatchObject({ frames: 2, parseMs: 1.5, postMs: 0 });
});
