import { expect, test } from 'bun:test';
import { dungeonFixture } from './eel-dungeon-fixture';
import { continueHeroesEelEntry, eelDungeon, leaveHeroesEelDungeon } from './eel-entry';

const ladder = [2884, 3397, 1759, 1], prison = [2889, 9831, 2143, 1];

test('confirm the +6400 landing and both armour interruptions before marking the east side', async () => {
    const f = dungeonFixture(2885, 3397);
    f.d.ack = false;
    f.d.armour = 2;
    f.d.delay = 4;
    f.d.active = false;
    expect(await continueHeroesEelEntry(f.ctx)).toMatchObject({ next: 'eel-jail', shield: 1540, protected: true,
        keySource: 'missing', rod: 1, bait: 1, position: { x: 2889, z: 9831, level: 0 } });
    expect(f.clicks).toEqual([ladder, prison, prison, prison]);
    expect(f.listeners.size).toBe(0);
});

test('withdraw a higher-priority dusty key before travel and skip the jailer', async () => {
    const f = dungeonFixture(3048, 3234);
    f.pack.push(1591);
    f.bank.push(1590);
    expect(await continueHeroesEelEntry(f.ctx)).toMatchObject({ next: 'eel-gate', keySource: 'bank', dusty: 1, jail: 1 });
    expect(f.bank).toEqual([]);
    expect(f.d.open).toBe(false);
    expect(f.clicks).toEqual([ladder, prison]);
});

test('resume underground, discard a stale door scan and recheck the remaining path', async () => {
    const f = dungeonFixture(2885, 9797);
    f.d.scan = () => { if (f.d.scans === 1) f.d.age = 3000; };
    f.d.advance = () => { f.d.age = 0; };
    await continueHeroesEelEntry(f.ctx);
    expect(f.clicks).toEqual([prison]);
    expect(f.d.scans).toBe(2);
    expect(f.listeners.size).toBe(0);
});

test('exit with a raw eel after the final bait, without losing protected items', async () => {
    const f = dungeonFixture(2924, 9803);
    f.pack.splice(f.pack.indexOf(313), 1, 2148);
    f.pack.push(1590);
    const before = [...f.pack];
    expect((await leaveHeroesEelDungeon(f.ctx)).player).toMatchObject({ worldX: 2885, worldZ: 3397 });
    expect(f.pack).toEqual(before);
    expect(f.clicks).toEqual([prison, [2884, 9797, 1755, 1]]);
});

test('reject a changed life, journal, missing shield, rod, bait or earlier objective after walking', async () => {
    for (const change of ['life', 'journal', 'shield', 'rod', 'bait', 'feather']) {
        const f = dungeonFixture(2885, 9797);
        f.d.walk = () => {
            if (change === 'life') f.player.lifeId++;
            else if (change === 'journal') f.journal[7363] = 'complete';
            else if (change === 'shield') f.equipment.length = 0;
            else f.pack.splice(f.pack.indexOf(change === 'rod' ? 1585 : change === 'bait' ? 313 : 1583), 1);
        };
        await expect(continueHeroesEelEntry(f.ctx)).rejects.toThrow(/changed|needs|protected/);
        expect(f.clicks).toEqual([]);
    }
});

test('food and Prayer maintenance leave the cooked quest item untouched', async () => {
    const f = dungeonFixture(2933, 9693);
    f.pack.unshift(2149);
    f.player.hp = 39;
    f.d.active = false;
    const route = await eelDungeon(f.ctx);
    expect((await route.maintain()).player.hp).toBe(51);
    expect(f.pack[0]).toBe(2149);
    expect(f.d.active).toBe(true);
});
