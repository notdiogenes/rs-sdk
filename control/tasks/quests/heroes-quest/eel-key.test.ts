import { expect, test } from 'bun:test';
import { componentAt } from '../../../../sdk/navgrid/reach';
import { dungeonFixture } from './eel-dungeon-fixture';
import { continueHeroesEelKey, recoverHeroesDustyKey } from './eel-key';

const open = [2931, 9690, 2631, 1];
test('ask Velrak about exploration, accept and leave by Open with both keys', async () => {
    const f = dungeonFixture(2931, 9689);
    f.pack.push(1591);
    expect(await continueHeroesEelKey(f.ctx)).toMatchObject({ next: 'eel-gate', itemId: 1590, count: 1,
        source: 'velrak', jail: 1, dusty: 1, position: { x: 2931, z: 9690, level: 0 } });
    expect(f.talks).toEqual([9]);
    expect(f.selected).toEqual(['So... do you know anywhere good to explore?', 'Yes please!']);
    expect(f.clicks).toEqual([open]);
});

test('a saved dialogue resumes at its current page without talking twice', async () => {
    const f = dungeonFixture(2931, 9686);
    f.d.menu = 1;
    await continueHeroesEelKey(f.ctx);
    expect(f.talks).toHaveLength(0);
    expect(f.selected).toEqual(['Yes please!']);
});

test('a key already held inside the cell requires only an exit', async () => {
    const f = dungeonFixture(2931, 9685);
    f.pack.push(1590);
    expect((await continueHeroesEelKey(f.ctx, 'bank')).source).toBe('bank');
    expect(f.talks).toHaveLength(0);
    expect(f.clicks).toEqual([open]);
});

test('a lost dusty key reopens the cell and repeats the correct dialogue', async () => {
    const f = dungeonFixture(2931, 9689);
    f.pack.push(1591);
    f.d.exit = () => { if (f.clicks.length === 1) f.pack.pop(); };
    expect((await continueHeroesEelKey(f.ctx)).source).toBe('velrak-reissue');
    expect(f.talks).toEqual([9, 9]);
    expect(f.clicks).toEqual([open, [2931, 9690, 2631, 1591], open]);
    expect(f.attacks).toHaveLength(0);
});

test('avoid claiming a key with a full inventory', async () => {
    const f = dungeonFixture(2931, 9689);
    while (f.pack.length < 28) f.pack.push(1584);
    await expect(continueHeroesEelKey(f.ctx)).rejects.toThrow('one free slot');
    expect(f.talks).toHaveLength(0);
});

// Load the collision grid once during fixture setup, outside the action under test.
const spawnComponent = componentAt(0, 2900, 9766);
test('only the reachable dragon-side spawn can replace a lost dusty key', async () => {
    expect(spawnComponent).toBeGreaterThan(0);
    expect(componentAt(0, 2923, 9803)).toBe(spawnComponent);
    expect(componentAt(0, 2924, 9803)).not.toBe(spawnComponent);
    const east = dungeonFixture(2924, 9803);
    expect(await recoverHeroesDustyKey(east.ctx)).toBe(false);
    expect(east.walks).toHaveLength(0);
    const west = dungeonFixture(2900, 9766);
    west.d.advance = () => { if (west.d.tick === 4) west.d.pile = 1590; };
    expect(await recoverHeroesDustyKey(west.ctx)).toBe(true);
    expect(west.pickups).toEqual([[2900, 9766, 1590]]);
});

test('the quest resumes in the cell with its key and exits without a repeated handout', async () => {
    const { runHeroesObjectives } = await import('../heroes-quest');
    const f = dungeonFixture(2931, 9689);
    f.pack.push(1590);
    const result = await runHeroesObjectives(f.ctx, 'An Entranan firebird feather - I now have one!', 'eel-key');
    expect(result).toMatchObject({ next: 'eel-gate', itemId: 1590 });
    expect(f.talks).toEqual([]);
    expect(f.clicks).toEqual([open]);
    expect(f.pack.filter(id => id === 1590)).toHaveLength(1);
});

test('approach the cell exit without letting the pathfinder open the door in advance', async () => {
    const f = dungeonFixture(2932, 9686);
    f.pack.push(1590);
    f.ctx.bot.walkTo = async () => { throw new Error('Unexpected automatic door handling'); };
    expect(await continueHeroesEelKey(f.ctx)).toMatchObject({ itemId: 1590, next: 'eel-gate' });
    expect(f.walks).toEqual([[2931, 9689, 0]]);
    expect(f.clicks).toEqual([open]);
});
