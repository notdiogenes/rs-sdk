import { expect, test } from 'bun:test';
import { executionContext } from '../../../../sdk/execution-context';
import { dungeonFixture } from './eel-dungeon-fixture';
import { continueHeroesEelJail } from './eel-jail';

const cell = [2931, 9690, 2631, 1591];
test('the credited Jailer drop and the south crossing require actual observations after lost acknowledgements', async () => {
    const f = dungeonFixture(2933, 9693);
    f.d.ack = false;
    f.d.refusals = 1;
    expect(await continueHeroesEelJail(f.ctx)).toMatchObject({ next: 'eel-key', source: 'jailer', count: 1,
        itemId: 1591, position: { x: 2931, z: 9689, level: 0 } });
    expect(f.attacks).toHaveLength(1);
    expect(f.pickups).toEqual([[2933, 9693, 1591]]);
    expect(f.clicks).toEqual([cell, cell]);
    expect(f.listeners.size).toBe(0);
});

test('held, withdrawn and dusty keys bypass unnecessary combat', async () => {
    for (const source of ['held', 'bank']) {
        const f = dungeonFixture(2933, 9693);
        f.pack.push(1591);
        expect((await continueHeroesEelJail(f.ctx, source)).source).toBe(source);
        expect(f.attacks).toHaveLength(0);
        expect(f.clicks).toEqual([cell]);
    }
    const f = dungeonFixture(2933, 9693);
    f.pack.push(1590);
    expect((await continueHeroesEelJail(f.ctx)).next).toBe('eel-gate');
    expect(f.attacks).toHaveLength(0);
    expect(f.clicks).toHaveLength(0);
});

test('after the first pile expires require another credited Jailer and pickup', async () => {
    const f = dungeonFixture(2933, 9693);
    f.d.miss = 1;
    f.d.advance = () => { if (f.d.tick === 105) f.d.jailer = true; };
    expect((await continueHeroesEelJail(f.ctx)).source).toBe('jailer-reissue');
    expect(f.attacks).toHaveLength(2);
    expect(f.pickups).toHaveLength(2);
    expect(f.clicks).toEqual([cell]);
});

test('loss before the cell prompts a real reissue', async () => {
    const f = dungeonFixture(2933, 9693);
    f.pack.push(1591);
    f.d.use = () => { if (f.clicks.length === 1) f.pack.pop(); };
    expect((await continueHeroesEelJail(f.ctx)).source).toBe('jailer-reissue');
    expect(f.attacks).toHaveLength(1);
    expect(f.clicks).toEqual([cell, cell]);
});

test('a different NPC credit cannot authorize the pickup, and cancellation releases the combat listener', async () => {
    const f = dungeonFixture(2933, 9693);
    const controller = new AbortController();
    f.d.attack = () => f.kill(86);
    f.d.advance = () => { if (f.d.tick === 5) controller.abort(new Error('cancel jail')); };
    await expect(executionContext.run({ signal: controller.signal }, () => continueHeroesEelJail(f.ctx)))
        .rejects.toThrow('cancel jail');
    expect(f.pickups).toHaveLength(0);
    expect(f.listeners.size).toBe(0);
});
