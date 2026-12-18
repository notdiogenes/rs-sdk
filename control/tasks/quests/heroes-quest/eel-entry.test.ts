import { expect, test } from 'bun:test';
import { dungeonFixture } from './eel-dungeon-fixture';
import { continueHeroesEelEntry, eelDungeon, heroesEelDungeonStage, leaveHeroesEelDungeon, protectHeroesEelResume } from './eel-entry';

const ladder = [2884, 3397, 1759, 1], prison = [2889, 9831, 2143, 1];

test('resume the eastern bend on the jail route and leave adjacent rooms alone', () => {
    const stage = (x: number, z: number) => heroesEelDungeonStage(dungeonFixture(x, z).ctx.sdk.getState()!.player!);
    for (const [x,z] of [[2945,9798], [2951,9793], [2951,9777], [2952,9782], [2948,9774]] as const)
        expect(stage(x,z)).toBe('eel-jail');
    for (const [x,z] of [[2958,9780], [2947,9784], [2951,9805]] as const) expect(stage(x,z)).toBeUndefined();
});

test('protect a shielded Taverley resume in combat without spending a meal', async () => {
    for (const exposed of [true, false]) {
        const f = dungeonFixture(2924, exposed ? 9803 : 3403);
        f.d.active = false;
        f.player.combat.inCombat = true;
        f.player.hp = 22;
        const stock = [...f.pack];

        await protectHeroesEelResume(f.ctx, f.player.lifeId);

        expect(f.d.active).toBe(exposed);
        expect(f.pack).toEqual(stock);
        expect(f.d.scans).toBe(0);
        expect(f.clicks).toEqual([]);
        expect(f.walks).toEqual([]);
    }
});

test('break the long jail approach at the double doors and confirm both directions even after missed clicks', async () => {
    const f = dungeonFixture(2907, 9720);
    const route = await eelDungeon(f.ctx);
    const walk = f.ctx.bot.walkTo, direct = f.ctx.sdk.sendWalk;
    let closed = true, attempt = 0, miss = true;
    f.ctx.bot.walkTo = async (...args) => {
        expect(args[1] < 9698).toBe(f.player.worldZ < 9698);
        return walk(...args);
    };
    f.ctx.sdk.sendWalk = async (...args) => {
        expect(closed).toBe(false);
        if (miss) {
            miss = false;
            return { success: true, message: 'no movement' };
        }
        return direct(...args);
    };
    Object.assign(f.ctx.sdk, {
        scanNearbyLocs: async () => {
            const leaf = (id: number, x: number, z: number, text: string) => ({ id, x, z, level: 0, reachable: true,
                optionsWithIndex: [{ opIndex: 1, text }] });
            const south = f.player.worldZ < 9698;
            return [leaf(1519, 2907, 9701, 'Open'), closed ? leaf(south ? 1516 : 1519, south ? 2908 : 2907, 9698, 'Open') :
                leaf(1520, 2907, 9697, 'Close')];
        },
        sendInteractLoc: async (x: number, z: number, id: number, op: number) => {
            f.clicks.push([x,z,id,op]);
            if (++attempt > 1) closed = false;
            return { success: false, message: 'lost acknowledgement' };
        },
    });
    expect((await route.walk(2933, 9693, 3)).player.worldZ).toBe(9693);
    closed = true;
    expect((await route.walk(2924, 9803)).player.worldZ).toBe(9803);
    expect(f.clicks).toEqual([[2907,9698,1519,1], [2907,9698,1519,1], [2908,9698,1516,1]]);
    expect(f.walks).toEqual([[2907,9700,0], [2907,9696,0], [2933,9693,3], [2907,9696,0], [2907,9700,0], [2924,9803,0]]);
    expect(f.listeners.size).toBe(0);
});

test('already-open jail doors need a confirmed walk, and a changed life during the scan cancels it', async () => {
    for (const changed of [false,true]) {
        const f = dungeonFixture(2907, 9697);
        const route = await eelDungeon(f.ctx);
        if (changed) f.d.scan = () => { f.player.lifeId++; };
        if (changed) await expect(route.walk(2924, 9803)).rejects.toThrow(/changed/);
        else expect((await route.walk(2924, 9803)).player.worldZ).toBe(9803);
        expect(f.clicks).toEqual([]);
        expect(f.walks).toEqual(changed ? [] : [[2907,9700,0], [2924,9803,0]]);
    }
});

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

test('resume a stale surface approach after a fresh frame on the same life', async () => {
    const f = dungeonFixture(2887, 3393);
    const travel = f.ctx.bot.travelTo;
    let attempts = 0;
    f.d.advance = () => { f.d.age = 0; };
    f.ctx.bot.travelTo = async (...args) => {
        expect(f.d.age).toBe(0);
        if (++attempts === 1) {
            f.d.age = 11_000;
            return { success: false, reason: 'stale_state', message: 'no fresh world state' };
        }
        return travel(...args);
    };
    expect(await continueHeroesEelEntry(f.ctx)).toMatchObject({
        lifeId: 1, next: 'eel-jail', position: { x: 2889, z: 9831, level: 0 },
    });
    expect(attempts).toBe(2);
    expect(f.clicks).toEqual([ladder, prison]);
    expect(f.listeners.size).toBe(0);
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

test('approach the prison from the west without letting the route walker open it', async () => {
    const f = dungeonFixture(2885, 9797);
    const walk = f.ctx.bot.walkTo;
    f.ctx.bot.walkTo = async (x, z, tolerance) => {
        expect([x, z]).toEqual([2885, 9829]);
        return walk(x, z, tolerance);
    };
    await continueHeroesEelEntry(f.ctx);
    expect(f.walks).toEqual([[2885, 9829, 0], [2888, 9831, 0]]);
    expect(f.clicks).toEqual([prison]);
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

test('damage during a dungeon meal does not erase the observed bite or spend a second meal', async () => {
    for (const [food, next] of [[1891, 1893], [1893, 1895], [1895, 0], [379, 0]] as const) {
        const f = dungeonFixture(2933, 9693);
        f.player.hp = 40;
        f.pack.unshift(2149, food);
        let bites = 0;
        f.ctx.bot.eatFood = async item => {
            expect(item).toMatchObject({ id: food, slot: 1 });
            bites++;
            f.pack.splice(1, 1, ...next ? [next] : []);
            f.player.hp--;
            return { success: false, message: 'lost reply', hpGained: 0 };
        };
        const route = await eelDungeon(f.ctx);
        expect((await route.maintain()).player.hp).toBe(39);
        expect(bites).toBe(1);
        expect(f.pack.slice(0, 2)).toEqual([2149, next || 1583]);
    }
});

test('a health increase alone cannot confirm a meal or a missing cake portion', async () => {
    for (const missing of [false, true]) {
        const f = dungeonFixture(2933, 9693);
        f.player.hp = 40;
        f.pack.unshift(1891);
        f.ctx.bot.eatFood = async () => {
            if (missing) f.pack.shift();
            f.player.hp++;
            return { success: true, message: 'positive HP delta', hpGained: 1 };
        };
        const route = await eelDungeon(f.ctx);
        await expect(route.maintain()).rejects.toThrow('Unconfirmed meal');
    }
});

test('Prayer running out during activation does not strand the player underground', async () => {
    const f = dungeonFixture(2885, 9797);
    f.d.prayer = 1;
    f.d.active = false;
    f.ctx.bot.activatePrayer = async () => {
        f.d.prayer = 0;
        return { success: false, message: 'out of Prayer' };
    };
    expect((await leaveHeroesEelDungeon(f.ctx)).player.worldZ).toBe(3397);
    expect(f.clicks).toEqual([[2884, 9797, 1755, 1]]);
});

test('loss in the cell or passage returns to the surface and retrieves only the missing fishing supply', async () => {
    const { continueHeroesEelRoute } = await import('./eel-route');
    for (const missing of [1585, 313]) {
        const cell = missing === 1585;
        const f = cell ? dungeonFixture(2931, 9686) : dungeonFixture(2889, 9831);
        f.pack.push(1591);
        f.bank.push(missing);
        const lose = () => {
            f.pack.splice(f.pack.indexOf(missing), 1);
            f.d.walk = () => {};
        };
        let reads = 0, closed = 0;
        if (cell) {
            lose();
            f.d.menu = 1;
            f.ctx.sdk.sendCloseModal = async () => {
                f.d.menu = -1;
                closed++;
                return { success: true, message: 'left Velrak dialogue' };
            };
        } else f.d.walk = lose;
        Object.assign(f.ctx.sdk, {
            sendClickComponent: async (id: number) => {
                expect(id).toBe(7363);
                expect(f.player.worldZ).toBe(3397);
                reads++;
                f.d.tick++;
                return { success: true };
            },
            waitForCondition: async (condition: (s: unknown) => boolean) => {
                const page = { ...f.ctx.sdk.getState(), openQuestJournal: { title: "Heroes' Quest",
                    text: 'An Entranan firebird feather - I now have one! I can catch a lava eel with my oily fishing rod.' } };
                expect(condition(page)).toBe(true);
                return page;
            },
        });
        expect(await continueHeroesEelRoute(f.ctx, 'eel-rod')).toMatchObject({ next: 'eel-entry', itemId: 1585, bait: 1 });
        expect(f.bank).toHaveLength(0);
        expect(f.pack.filter(id => id === missing)).toEqual([missing]);
        expect(f.pack).toContain(1591);
        expect(f.attacks).toHaveLength(0);
        expect(f.talks).toHaveLength(0);
        expect(f.selected).toEqual([]);
        expect(closed).toBe(Number(cell));
        expect(reads).toBe(2);
        expect(f.clicks).toEqual([...(cell ? [[2931, 9690, 2631, 1]] : []), prison, [2884, 9797, 1755, 1]]);
    }
});
