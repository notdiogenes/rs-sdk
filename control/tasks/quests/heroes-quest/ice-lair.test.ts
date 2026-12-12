import { expect, test } from 'bun:test';
import { executionContext } from '../../../../sdk/execution-context';
import { PRAYER_INDICES } from '../../../../sdk/types';
import type { QuestContext } from '../shared';
import { heroesIceLairStep, traverseHeroesIceLair } from './ice-lair';

const meadow = [2840, 3516] as const;
const legs = [
    [2848, 3513, 1759, 1], [2824, 9907, 1755, 1], [2827, 3510, 1759, 1],
    [2857, 9917, 1755, 1], [2859, 3519, 1759, 1],
] as const;
const landings = [[2849, 9913], [2825, 3507], [2828, 9910], [2858, 3517], [2860, 9919]] as const;
const returns = [[2845, 9916, 1755, 1], [2848, 9919, 1755, 1], [2823, 9913, 1755, 1]] as const;
const row = (id: number, slot: number) => ({ id, slot, name: 'Item ' + id, count: 1 });
const melee = PRAYER_INDICES.protect_from_melee;
const ok = { success: true, message: 'ok' };
type Tile = readonly [number, number];
type Loc = { x: number; z: number; id: number; level: number; reachable: boolean;
    optionsWithIndex: Array<{ text: string; opIndex: number }> };

function fixture([worldX, worldZ]: Tile = meadow) {
    const pack = [1265, 379, 333, 329, 2140, 1893, 1895, 2142, 361, 1579, 2149];
    const equipment: ReturnType<typeof row>[] = [];
    const player = { worldX, worldZ, level: 0, lifeId: 1, hp: 70, maxHp: 70, isDead: false,
        animId: -1, combat: { inCombat: false } };
    const clicks: (readonly number[])[] = [], walks: Tile[] = [], arrived: Tile[] = [], prayers: boolean[] = [];
    const data = { tick: 1, age: 0, questPoints: 55, journal: 'in-progress', mining: 50, prayer: 43,
        dialog: false, active: false, protect: true, listeners: 0, scans: 0, ack: true, skip: 0, delay: 1,
        afterWalk: () => {}, afterLanding: () => {}, advance: () => {}, scan: (loc: Loc) => [loc] };
    const state = () => ({ player: { ...player }, tick: data.tick, inGame: true, inventory: pack.map(row),
        equipment: [...equipment], nearbyNpcs: [], skills: [{ name: 'Mining', level: data.mining, baseLevel: 50 }],
        prayers: { prayerPoints: data.prayer, prayerLevel: 43, activePrayers: { [melee]: data.active } },
        dialog: { isOpen: data.dialog }, modalInterface: -1, questPoints: data.questPoints,
        questJournal: { 7363: data.journal } });
    const tile = (): Tile => [player.worldX, player.worldZ];
    let wait = 0;
    function advance() {
        if (++data.tick > 150) throw new Error('Unexpected extra observation');
        if (wait > 0 && --wait === 0) {
            player.worldZ += player.worldZ > 6400 ? -6400 : 6400;
            arrived.push(tile());
            data.afterLanding();
        }
        data.advance();
    }
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => data.age, isBankOpen: () => false,
            onStateUpdate: (notify: (s: ReturnType<typeof state>) => void) => {
                data.listeners++;
                advance();
                queueMicrotask(() => notify(state()));
                return () => data.listeners--;
            },
            scanNearbyLocs: async () => {
                data.scans++;
                const valid = [...legs, ...returns].find(([x, z]) => player.worldX === x + 1 && player.worldZ === z);
                if (!valid) throw new Error('Unexpected ladder approach');
                const [x, z, id] = valid;
                return data.scan({ x, z, id, level: 0, reachable: true,
                    optionsWithIndex: [{ text: id === 1759 ? 'Climb-Down' : 'Climb-up', opIndex: 1 }] });
            },
            sendInteractLoc: async (...args: number[]) => {
                clicks.push(args);
                if (clicks.length > data.skip) wait = data.delay;
                return { ...ok, success: data.ack };
            },
        },
        bot: {
            closeInterface: async () => { data.dialog = false; return ok; },
            activatePrayer: async (id: number) => {
                if (id !== melee) throw new Error('Unexpected prayer');
                prayers.push(true);
                data.active = data.protect;
                return ok;
            },
            deactivatePrayer: async () => { prayers.push(false); data.active = false; return ok; },
            walkTo: async (x: number, z: number, tolerance: number) => {
                if (tolerance !== 0 || Math.max(Math.abs(x - player.worldX), Math.abs(z - player.worldZ)) > 12)
                    throw new Error('Unverified walking leg');
                walks.push([x, z]);
                Object.assign(player, { worldX: x, worldZ: z });
                advance();
                data.afterWalk();
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, player, pack, equipment, clicks, arrived, prayers, data, walks };
}

test('all five east-face ladder dispatches verify the player offset before the protected approach', async () => {
    const f = fixture();
    f.data.dialog = true;
    f.player.combat.inCombat = true;
    f.data.afterWalk = () => { f.player.combat.inCombat = false; };
    expect(await traverseHeroesIceLair(f.ctx)).toMatchObject({ next: 'ice-gloves', lifeId: 1,
        pickaxe: 1265, protected: true, position: { x: 2866, z: 9954, level: 0 }, meals: 8 });
    expect(f.clicks).toEqual([...legs]);
    expect(f.arrived).toEqual([...landings]);
    expect(f.prayers).toEqual([true, false, true]);
    expect(f.data.dialog).toBe(false);
    expect(f.data.listeners).toBe(0);
});

test('resume from each confirmed landing, a distant point of the long tunnel, and the cavern', async () => {
    const cases: [Tile, number][] = landings.map((t, i) => [t, i + 1]);
    cases.push([[2891, 9949], 3], [[2866, 9954], 5]);
    for (const [tile, done] of cases) {
        const f = fixture(tile);
        f.pack.shift();
        f.equipment.push(row(1275, 3));
        expect(await traverseHeroesIceLair(f.ctx)).toMatchObject({ next: 'ice-gloves', pickaxe: 1275 });
        expect(f.clicks).toEqual(legs.slice(done));
    }
});

test('return by the right ladder from each wrong branch before rejoining the route', async () => {
    for (const [i, back] of returns.entries()) {
        const f = fixture([back[0] + 1, back[1]]);
        expect(heroesIceLairStep(f.ctx.sdk.getState())?.returning).toBe(true);
        await traverseHeroesIceLair(f.ctx);
        expect(f.clicks).toEqual([back, ...legs.slice(i === 2 ? 2 : 0)]);
    }
});

test('ignore the wrong ID, tile, floor, indexed option, direction and an unreachable or hidden ladder', async () => {
    const f = fixture();
    f.data.scan = loc => f.data.scans === 1 ? [{ ...loc, id: 1755 }, { ...loc, x: 2845 },
        { ...loc, z: 3519 }, { ...loc, level: 1 }, { ...loc, reachable: false },
        { ...loc, optionsWithIndex: [{ text: 'Climb-down', opIndex: 2 }] },
        { ...loc, optionsWithIndex: [{ text: 'Climb-up', opIndex: 1 }] }] : f.data.scans === 2 ? [] : [loc];
    await traverseHeroesIceLair(f.ctx);
    expect(f.data.scans).toBe(7);
    expect(f.clicks).toEqual([...legs]);
});

test('rescan a suppressed click, then observe the actual landing despite a negative acknowledgement', async () => {
    const f = fixture();
    f.data.skip = 1;
    f.data.ack = false;
    f.data.delay = 3;
    await traverseHeroesIceLair(f.ctx);
    expect(f.clicks).toEqual([legs[0], ...legs]);
    expect(f.arrived).toEqual([...landings]);
});

test('a late transition during a rescan cannot cause a second climb', async () => {
    const f = fixture();
    f.data.skip = 1;
    f.data.scan = loc => {
        if (f.data.scans === 2) {
            f.player.worldZ = 9913;
            f.data.tick++;
        }
        return [loc];
    };
    await traverseHeroesIceLair(f.ctx);
    expect(f.clicks).toEqual([...legs]);
});

test('reject the other side of the slide, blocked source tiles, other floors and unrelated tunnels', async () => {
    expect(heroesIceLairStep(null)).toBeUndefined();
    for (const tile of [[2837, 3517], [2839, 3517], [2848, 3513], [2840, 3516], [2857, 9917], [3200, 9900]] as const) {
        const f = fixture(tile);
        if (tile[0] === 2840) f.player.level = 1;
        expect(heroesIceLairStep(f.ctx.sdk.getState())).toBeUndefined();
        await expect(traverseHeroesIceLair(f.ctx)).rejects.toThrow();
        expect(f.walks).toEqual([]);
        expect(f.clicks).toEqual([]);
    }
});

test('stop before another ladder on the wrong same-room landing, wrong plane or untouched tunnel', async () => {
    for (const fault of ['tile', 'plane', 'branch']) {
        const f = fixture();
        f.data.afterLanding = () => {
            if (fault === 'tile') f.player.worldZ++;
            if (fault === 'plane') f.player.level++;
            if (fault === 'branch') f.player.worldZ = 9919;
        };
        await expect(traverseHeroesIceLair(f.ctx)).rejects.toThrow('Heroes’ ice lair');
        expect(f.clicks).toEqual([legs[0]]);
    }
});

test('recheck the living player, objectives and kit after every scan', async () => {
    for (const fault of ['life', 'hp', 'death', 'journal', 'points', 'gloves', 'feather', 'mining',
        'food', 'pick', 'slots', 'prayer', 'walk', 'quest-item']) {
        const f = fixture();
        f.data.scan = loc => {
            if (fault === 'life') f.player.lifeId++;
            if (fault === 'hp') f.player.hp = 20;
            if (fault === 'death') f.player.isDead = true;
            if (fault === 'journal') f.data.journal = 'complete';
            if (fault === 'points') f.data.questPoints++;
            if (fault === 'gloves') f.equipment.push(row(1580, 9));
            if (fault === 'feather') f.pack.push(1583);
            if (fault === 'mining') f.data.mining--;
            if (fault === 'food') f.pack.splice(2, 1);
            if (fault === 'pick') f.pack.shift();
            if (fault === 'quest-item') f.pack.pop();
            if (fault === 'slots') while (f.pack.length < 28) f.pack.push(100);
            if (fault === 'prayer') f.data.prayer = 0;
            if (fault === 'walk') f.player.worldZ = 9919;
            return [loc];
        };
        await expect(traverseHeroesIceLair(f.ctx)).rejects.toThrow();
        expect(f.clicks).toEqual([]);
    }
});

test('require observed protection before the last descent or a resumed encounter', async () => {
    for (const tile of [landings[3], landings[4]]) {
        const f = fixture(tile);
        f.data.protect = false;
        await expect(traverseHeroesIceLair(f.ctx)).rejects.toThrow('Unconfirmed Protect');
        expect(f.clicks).toEqual([]);
    }
});

test('discard a stale scene and repeat the scan before dispatch', async () => {
    const f = fixture([2849, 3513]);
    f.data.scan = loc => {
        if (f.data.scans === 1) f.data.age = 2500;
        return [loc];
    };
    f.data.advance = () => { f.data.age = 0; };
    await traverseHeroesIceLair(f.ctx);
    expect(f.data.scans).toBe(6);
    expect(f.clicks).toEqual([...legs]);
});

test('a successful walk receipt still requires the exact stand tile', async () => {
    const f = fixture();
    f.data.afterWalk = () => { if (f.walks.length === 1) f.player.worldZ++; };
    await traverseHeroesIceLair(f.ctx);
    expect(f.walks.slice(0, 2)).toEqual([[2849, 3513], [2849, 3513]]);
    expect(f.clicks).toEqual([...legs]);
});

test('cancel the listener after a death during the first climb', async () => {
    const f = fixture([2849, 3513]);
    const attempt = new AbortController();
    f.data.delay = 4;
    f.data.advance = () => queueMicrotask(() => attempt.abort(new Error('life ended')));
    await expect(executionContext.run({ signal: attempt.signal }, () => traverseHeroesIceLair(f.ctx))).rejects.toThrow('life ended');
    expect(f.clicks).toEqual([legs[0]]);
    expect(f.data.listeners).toBe(0);
});
