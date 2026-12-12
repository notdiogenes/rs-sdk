import { expect, test } from 'bun:test';
import { executionContext } from '../../../../sdk/execution-context';
import type { QuestContext } from '../shared';
import { crossHeroesRockslide, heroesRockslideSide } from './rockslide';

const rock = { id: 2634, x: 2838, z: 3517, level: 0, reachable: true, optionsWithIndex: [{ opIndex: 2, text: 'Mine' }] };
const landing = { worldX: 2840, worldZ: 3516 };
const row = (id: number, slot: number) => ({ id, slot, name: 'Item ' + id, count: 1 });
const ok = { success: true, message: 'ok' };

function fixture() {
    const pack = [1265, 379, 333, 329, 2140, 1893, 1895, 2142, 361, 1579, 2149];
    const equipment: ReturnType<typeof row>[] = [], bank: number[] = [], calls: string[] = [];
    const player = { worldX: 2837, worldZ: 3517, level: 0, lifeId: 1, hp: 70, maxHp: 70, isDead: false, animId: -1 };
    const data = { tick: 1, age: 0, questPoints: 55, journal: 'in-progress', mining: 50, prayer: 43, dialog: false,
        open: false, listeners: 0, scans: 0, clicks: 0, moved: 0, ack: true, skip: 0, delay: 0,
        scan: () => [rock], step: () => {} };
    const inventory = () => pack.map(row);
    const state = () => ({ player: { ...player }, tick: data.tick, inGame: true, inventory: inventory(),
        equipment: [...equipment], nearbyNpcs: [], skills: [{ name: 'Mining', level: data.mining, baseLevel: 50 }],
        prayers: { prayerPoints: data.prayer, prayerLevel: 43, activePrayers: Array(15).fill(false) },
        dialog: { isOpen: data.dialog }, modalInterface: -1, questPoints: data.questPoints,
        questJournal: { 7363: data.journal }, openQuestJournal: { title: "Heroes' Quest",
            text: '1) An Entranan firebird feather. I should check where I can find an Entrana firebird.' } });
    function advance() {
        if (++data.tick > 80) throw new Error('Unexpected extra observation');
        if (data.clicks > data.skip && data.delay-- <= 0) {
            if (++data.moved < 3) player.worldX++;
            else Object.assign(player, landing);
        }
        data.step();
    }
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => data.age, getInventory: inventory,
            isBankOpen: () => data.open, getBankItems: () => bank.map(row),
            sendClickComponent: async (id: number) => { calls.push('page-' + id); advance(); return ok; },
            waitForCondition: async (matches: (s: ReturnType<typeof state>) => boolean) => {
                if (!matches(state())) throw new Error('No matching observation');
                return state();
            },
            waitForTicks: async () => { advance(); return state(); },
            onStateUpdate: (notify: (s: ReturnType<typeof state>) => void) => {
                data.listeners++;
                advance();
                queueMicrotask(() => notify(state()));
                return () => data.listeners--;
            },
            scanNearbyLocs: async () => { data.scans++; return data.scan(); },
            sendInteractLoc: async (...args: number[]) => {
                data.clicks++;
                calls.push(args.join(','));
                return { success: data.ack, message: 'packet' };
            },
        },
        bot: {
            closeInterface: async () => { data.dialog = false; return ok; },
            openBank: async () => { data.open = true; calls.push('bank'); return ok; },
            closeBank: async () => { data.open = false; return ok; },
            withdrawItem: async ({ id }: { id: number }) => {
                pack.push(...bank.splice(bank.indexOf(id), 1));
                calls.push('take-' + id);
                return ok;
            },
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                Object.assign(player, { worldX: x, worldZ: z });
                calls.push('walk-' + x + ',' + z);
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, pack, bank, calls, equipment, player, data };
}

const mine = '2838,3517,2634,2';
test.each([false, true])('wait for both force moves with a packed or wielded pick, worn=%s', async worn => {
    const f = fixture();
    if (worn) f.equipment.push(row(1275, 3));
    f.data.dialog = true;
    expect(await crossHeroesRockslide(f.ctx)).toMatchObject({ next: 'ice-lair', lifeId: 1, tick: 4,
        source: 'mine', itemId: worn ? 1275 : 1265, meals: 8, prayer: 43, position: { x: 2840, z: 3516, level: 0 } });
    expect(f.data.dialog).toBe(false);
    expect(f.calls).toEqual([mine]);
    expect(f.data.listeners).toBe(0);
});

test.each([2838, 2839, 2840])('resume inside or east without clicking back from x=%i', async x => {
    const f = fixture();
    Object.assign(f.player, { worldX: x, worldZ: x === 2840 ? 3516 : 3517 });
    expect(heroesRockslideSide(f.ctx.sdk.getState()!)).toBe(x === 2840 ? 'east' : 'crossing');
    f.data.step = () => Object.assign(f.player, landing);
    expect(await crossHeroesRockslide(f.ctx)).toMatchObject({ next: 'ice-lair', source: 'east' });
    expect(f.data.scans).toBe(0);
    expect(f.calls).toEqual([]);
});

test('wait for the exact reachable Mine op to return after a reset', async () => {
    const f = fixture();
    const decoys = [{ ...rock, x: 2839 }, { ...rock, z: 3518 }, { ...rock, level: 1 }, { ...rock, id: 474 },
        { ...rock, reachable: false }, { ...rock, optionsWithIndex: [{ text: 'Mine', opIndex: 1 }] },
        { ...rock, optionsWithIndex: [{ text: 'Examine', opIndex: 2 }] }];
    f.data.scan = () => f.data.scans === 1 ? [] : f.data.scans === 2 ? decoys : [...decoys, rock];
    await crossHeroesRockslide(f.ctx);
    expect(f.data.scans).toBe(3);
    expect(f.calls).toEqual([mine]);
});

test('a late landing during the rescan supersedes an unsuccessful dispatch', async () => {
    const f = fixture();
    f.data.ack = false;
    f.data.delay = 30;
    f.data.scan = () => {
        if (f.data.scans === 2) Object.assign(f.player, landing);
        return [rock];
    };
    expect((await crossHeroesRockslide(f.ctx)).tick).toBe(11);
    expect(f.calls).toEqual([mine]);
});

test.each([false, true])('retry a suppressed click only after observing the slide again, ack=%s', async ack => {
    const f = fixture();
    f.data.ack = ack;
    f.data.skip = 1;
    f.data.scan = () => f.data.scans === 2 ? [] : [rock];
    expect((await crossHeroesRockslide(f.ctx)).tick).toBe(15);
    expect(f.data.scans).toBe(3);
    expect(f.calls).toEqual([mine, mine]);
});

test('restore a pick lost during scan and normalize the other approach through the real kit helper', async () => {
    const f = fixture();
    f.player.worldZ++;
    f.data.scan = () => {
        if (f.data.scans === 1) f.pack.shift();
        return [rock];
    };
    f.bank.push(1267);
    expect(await crossHeroesRockslide(f.ctx)).toMatchObject({ next: 'ice-lair', pickaxe: 1267 });
    expect(f.calls).toEqual(['page-7363', 'walk-2837,3517', 'page-7363', 'bank', 'take-1267', mine]);
    expect(f.pack).toContain(2149);
});

test('reconcile stale state and a crossing committed while scanning before clicking', async () => {
    const f = fixture();
    f.data.age = 2500;
    f.data.step = () => { f.data.age = 0; };
    f.data.scan = () => { Object.assign(f.player, landing); return [rock]; };
    expect(await crossHeroesRockslide(f.ctx)).toMatchObject({ source: 'east', tick: 2 });
    expect(f.calls).toEqual([]);
});

test('reject stale lives, changed journals, wrong planes and expired Mining before dispatch', async () => {
    for (const fault of ['life', 'dead', 'journal', 'level', 'mining', 'tile']) {
        const f = fixture();
        f.data.scan = () => {
            if (fault === 'life') f.player.lifeId++;
            if (fault === 'dead') f.player.isDead = true;
            if (fault === 'journal') f.data.journal = 'complete';
            if (fault === 'level') f.player.level++;
            if (fault === 'mining') f.data.mining--;
            if (fault === 'tile') f.player.worldX = 2904;
            return [rock];
        };
        await expect(crossHeroesRockslide(f.ctx)).rejects.toThrow();
        expect(f.data.clicks).toBe(0);
    }
});

test('require the confirmed landing, same pickaxe, supplies, quest points and living player', async () => {
    for (const fault of ['tile', 'pick', 'item', 'points', 'death', 'prayer']) {
        const f = fixture();
        f.data.step = () => {
            if (f.data.moved !== 3) return;
            if (fault === 'tile') f.player.worldZ++;
            if (fault === 'pick') f.pack[0] = 1267;
            if (fault === 'item') f.pack.pop();
            if (fault === 'points') f.data.questPoints++;
            if (fault === 'death') f.player.hp = 0;
            if (fault === 'prayer') f.data.prayer--;
        };
        await expect(crossHeroesRockslide(f.ctx)).rejects.toThrow();
        expect(f.calls).toEqual([mine]);
    }
});

test('cancel the pending observation at death and release the old life listener', async () => {
    const f = fixture();
    const attempt = new AbortController();
    f.data.step = () => { f.player.isDead = true; queueMicrotask(() => attempt.abort(new Error('died'))); };
    await expect(executionContext.run({ signal: attempt.signal }, () => crossHeroesRockslide(f.ctx))).rejects.toThrow('died');
    expect(f.calls).toEqual([mine]);
    expect(f.data.listeners).toBe(0);
});

test('an existing objective on a saved east tile supersedes the ice lair', async () => {
    for (const item of [1580, 1583]) {
        const f = fixture();
        Object.assign(f.player, landing);
        f.pack.push(item);
        expect(await crossHeroesRockslide(f.ctx)).toMatchObject({
            next: item === 1580 ? 'entrana' : 'eel-kit', itemId: item,
        });
        expect(f.data.scans).toBe(0);
        expect(f.data.clicks).toBe(0);
    }
});

test('a stale reading during the scan invalidates the loc and requires a fresh observation', async () => {
    const f = fixture();
    f.data.scan = () => {
        if (f.data.scans === 1) f.data.age = 2000;
        return [rock];
    };
    f.data.step = () => { f.data.age = 0; };
    expect((await crossHeroesRockslide(f.ctx)).tick).toBe(5);
    expect(f.data.scans).toBe(2);
    expect(f.calls).toEqual([mine]);
});

test('wait through missing and stale state before choosing an east resume', async () => {
    const f = fixture();
    expect(heroesRockslideSide(null)).toBeUndefined();
    expect(heroesRockslideSide(undefined)).toBeUndefined();
    const get = f.ctx.sdk.getState;
    f.ctx.sdk.getState = () => f.data.tick === 1 ? null : get();
    f.data.age = 3000;
    f.data.step = () => {
        if (f.data.tick === 3) {
            Object.assign(f.player, landing);
            f.data.age = 0;
        }
    };
    expect(await crossHeroesRockslide(f.ctx)).toMatchObject({ source: 'east', tick: 3 });
    expect(f.data.listeners).toBe(0);
    expect(f.calls).toEqual([]);
});

test('normalize a nearby saved east tile without mining, and reject a failed approach', async () => {
    for (const moved of [true, false]) {
        const f = fixture();
        Object.assign(f.player, { worldX: 2840, worldZ: 3518 });
        f.ctx.bot.walkTo = async (x, z, tolerance) => {
            f.calls.push([x, z, tolerance].join(','));
            if (moved) Object.assign(f.player, landing);
            return ok;
        };
        const result = crossHeroesRockslide(f.ctx);
        if (moved) expect(await result).toMatchObject({ source: 'east', position: { x: 2840, z: 3516, level: 0 } });
        else await expect(result).rejects.toThrow('east landing');
        expect(f.calls).toEqual(['2840,3516,0']);
    }
});
