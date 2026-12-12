import { expect, test } from 'bun:test';
import { executionContext } from '../../../../sdk/execution-context';
import { PRAYER_INDICES } from '../../../../sdk/types';
import { runHeroesIceRoute } from '../heroes-quest';
import type { QuestContext } from '../shared';
import { heroesIceLairStep, traverseHeroesIceLair } from './ice-lair';

const meadow = [2840, 3516] as const;
const legs = [
    [2848, 3513, 1759, 1], [2824, 9907, 1755, 1], [2827, 3510, 1759, 1],
    [2857, 9917, 1755, 1], [2859, 3519, 1759, 1],
] as const;
const landings = [[2849, 9913], [2825, 3507], [2828, 9910], [2858, 3517], [2860, 9919]] as const;
const returns = [[2845, 9916, 1755, 1], [2848, 9919, 1755, 1], [2823, 9913, 1755, 1]] as const;
const reverse = [
    [2859, 9919, 1755, 1], [2857, 3517, 1759, 1], [2827, 9910, 1755, 1],
    [2824, 3507, 1759, 1], [2848, 9913, 1755, 1],
] as const;
const mine = [2838, 3517, 2634, 2] as const;
const west = [2837, 3517] as const;
const page = '1) An Entranan firebird feather. I should check where I can find an Entrana firebird.';
const row = (id: number, slot: number) => ({ id, slot, name: 'Item ' + id, count: 1 });
const melee = PRAYER_INDICES.protect_from_melee;
const ok = { success: true, message: 'ok' };
type Tile = readonly [number, number];
type Loc = { x: number; z: number; id: number; level: number; reachable: boolean;
    optionsWithIndex: Array<{ text: string; opIndex: number }> };

function fixture([worldX, worldZ]: Tile = meadow) {
    const pack = [1265, 379, 333, 329, 2140, 1893, 1895, 2142, 361, 1579, 2149];
    const bank: number[] = [], supplies: string[] = [], slideFrom: Tile[] = [];
    const equipment: ReturnType<typeof row>[] = [];
    const player = { worldX, worldZ, level: 0, lifeId: 1, hp: 70, maxHp: 70, isDead: false,
        animId: -1, combat: { inCombat: false } };
    const clicks: (readonly number[])[] = [], walks: Tile[] = [], arrived: Tile[] = [], prayers: boolean[] = [];
    const data = { tick: 1, age: 0, questPoints: 55, journal: 'in-progress', mining: 50, prayer: 43, prayerLevel: 43,
        attacker: false,
        open: false, ground: 0, westZ: 3518, allowTravel: true,
        dialog: false, active: false, protect: true, listeners: 0, scans: 0, ack: true, skip: 0, delay: 1,
        afterWalk: () => {}, afterLanding: () => {}, advance: () => {}, scan: (loc: Loc) => [loc] };
    const state = () => ({ player: { ...player }, tick: data.tick, inGame: true, inventory: pack.map(row),
        equipment: [...equipment], nearbyNpcs: data.attacker ? [{ inCombat: true, distance: 3, hp: 40 }] : [],
        skills: [{ name: 'Mining', level: data.mining, baseLevel: 50 }],
        prayers: { prayerPoints: data.prayer, prayerLevel: data.prayerLevel, activePrayers: [...Array(14).fill(false), data.active] },
        dialog: { isOpen: data.dialog }, modalInterface: -1, questPoints: data.questPoints,
        questJournal: { 7363: data.journal }, openQuestJournal: { title: "Heroes' Quest", text: page } });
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
            getState: state, getStateAge: () => data.age, isBankOpen: () => data.open,
            getInventory: () => pack.map(row), getBankItems: () => bank.map(row),
            sendClickComponent: async () => { advance(); return ok; },
            waitForCondition: async (matches: (s: ReturnType<typeof state>) => boolean) => {
                if (!matches(state())) throw new Error('Unconfirmed observation');
                return state();
            },
            waitForTicks: async (ticks: number) => { for (let i = 0; i < ticks; i++) advance(); return state(); },
            scanGroundItems: async () => data.ground ? [{ id: data.ground, reachable: true }] : [],
            onStateUpdate: (notify: (s: ReturnType<typeof state>) => void) => {
                data.listeners++;
                advance();
                queueMicrotask(() => notify(state()));
                return () => data.listeners--;
            },
            scanNearbyLocs: async () => {
                data.scans++;
                if (player.worldX === 2925) return [{ id: 410, x: 2925, z: 3483, level: 0, reachable: true,
                    optionsWithIndex: [{ opIndex: 1, text: 'Pray-at' }] }];
                if ((player.worldX === 2840 || player.worldX === 2837) && player.worldZ === 3517)
                    return data.scan({ id: 2634, x: 2838, z: 3517, level: 0, reachable: true,
                        optionsWithIndex: [{ text: 'Mine', opIndex: 2 }] });
                const valid = [...legs, ...returns, ...reverse].find(([x, z]) => player.worldX === x + 1 && player.worldZ === z);
                if (!valid) throw new Error('Unexpected ladder approach');
                const [x, z, id] = valid;
                return data.scan({ x, z, id, level: 0, reachable: true,
                    optionsWithIndex: [{ text: id === 1759 ? 'Climb-Down' : 'Climb-up', opIndex: 1 }] });
            },
            sendInteractLoc: async (...args: number[]) => {
                clicks.push(args);
                if (args[2] === 2634) {
                    slideFrom.push(tile());
                    const back = player.worldX === 2840;
                    Object.assign(player, { worldX: back ? 2837 : 2840, worldZ: back ? data.westZ : 3516 });
                    advance();
                } else if (clicks.length > data.skip) wait = data.delay;
                return { ...ok, success: data.ack };
            },
        },
        bot: {
            closeInterface: async () => { data.dialog = false; return ok; },
            openBank: async () => { data.open = true; return ok; },
            closeBank: async () => { data.open = false; return ok; },
            withdrawItem: async ({ id }: { id: number }) => {
                if (!data.open || !bank.includes(id)) throw new Error('Unavailable stock');
                pack.push(...bank.splice(bank.indexOf(id), 1));
                supplies.push('withdraw-' + id);
                return ok;
            },
            depositItem: async ({ slot }: { slot: number }) => {
                supplies.push('bank-' + pack[slot]);
                bank.push(...pack.splice(slot, 1));
                return ok;
            },
            eatFood: async ({ slot }: { slot: number }) => {
                supplies.push('eat-' + pack[slot]);
                pack.splice(slot, 1);
                player.hp += 12;
                return ok;
            },
            pickupItem: async ({ id }: { id: number }) => {
                pack.push(id);
                supplies.push('pickup-' + id);
                return ok;
            },
            interactLoc: async ({ id }: { id: number }) => {
                if (id !== 410) throw new Error('Unexpected interaction');
                data.prayer = data.prayerLevel;
                supplies.push('altar');
                return ok;
            },
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                supplies.push('travel-' + x + ',' + z);
                if (data.allowTravel) Object.assign(player, { worldX: x, worldZ: z });
                return ok;
            },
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
    return { ctx, player, pack, equipment, bank, supplies, slideFrom, clicks, arrived, prayers, data, walks };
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

test('controller respects the earlier kit and slide stops and resumes the lair without replaying the crossing', async () => {
    const kit = fixture(west);
    expect((await runHeroesIceRoute(kit.ctx, page, 'ice-kit')).next).toBe('rockslide');
    expect(kit.clicks).toEqual([]);
    const slide = fixture(west);
    expect((await runHeroesIceRoute(slide.ctx, page, 'rockslide')).next).toBe('ice-lair');
    expect(slide.clicks).toEqual([mine]);
    const pair = fixture(west);
    expect((await runHeroesIceRoute(pair.ctx, page, 'ice-lair')).next).toBe('ice-gloves');
    expect(pair.clicks).toEqual([mine, ...legs]);
    const resume = fixture(landings[2]);
    expect((await runHeroesIceRoute(resume.ctx, page, 'ice-lair')).next).toBe('ice-gloves');
    expect(resume.clicks).toEqual(legs.slice(3));
});

test('retreat through all five inverse ladders, heal and replace just the eaten meal, then resume', async () => {
    const f = fixture(landings[4]);
    f.player.hp = 45;
    f.bank.push(379);
    expect(await runHeroesIceRoute(f.ctx, page, 'ice-lair')).toMatchObject({ next: 'ice-gloves', meals: 8 });
    expect(f.slideFrom).toEqual([[2840, 3517], west]);
    expect(f.clicks).toEqual([...reverse, mine, mine, ...legs]);
    expect(f.supplies).toEqual(['eat-379', 'withdraw-379', 'travel-2837,3517']);
    expect(f.pack).toContain(2149);
    expect(f.pack).toContain(1579);
});

test('observe a committed descent before reversing course for exhausted Prayer', async () => {
    const f = fixture();
    f.data.afterLanding = () => { if (f.arrived.length === 1) f.data.prayer = 0; };
    expect(await runHeroesIceRoute(f.ctx, page, 'ice-lair')).toMatchObject({ next: 'ice-gloves', prayer: 43 });
    expect(f.clicks).toEqual([legs[0], reverse[4], mine, mine, ...legs]);
    expect(f.supplies).toEqual(['travel-2925,3482', 'altar', 'travel-2837,3517']);
});

test('a rebuilt 43 Prayer kit saves points only after threats recede, and protects the final descent', async () => {
    for (const risk of ['stale', 'recent', 'fragile', 'unknown', 'attacker', 'high-prayer']) {
        const f = fixture();
        f.data.prayer = 0;
        f.data.prayerLevel = risk === 'high-prayer' ? 99 : 43;
        f.data.tick = 20;
        f.player.hp = risk === 'fragile' ? 52 : 56;
        f.data.advance = () => {
            if (f.clicks.length < 2) return;
            f.data.attacker = risk === 'attacker';
            Object.assign(f.player.combat, { inCombat: true, lastDamageTick:
                risk === 'recent' ? f.data.tick - 8 : risk === 'unknown' ? -1 : 1 });
        };
        const cover: boolean[] = [];
        f.data.scan = loc => {
            if (loc.id !== 2634) cover.push(f.data.active);
            return [loc];
        };
        expect(await runHeroesIceRoute(f.ctx, page, 'ice-lair')).toMatchObject({ next: 'ice-gloves', meals: 8 });
        expect(f.supplies).toContain('altar');
        expect(cover).toEqual(risk === 'stale' ? [true, false, false, false, true] : [true, true, true, true, true]);
        expect(f.data.active).toBe(true);
    }
});

test('a full pack goes back for one slot, and a newly acquired objective leaves the lair only once', async () => {
    const full = fixture();
    while (full.pack.length < 28) full.pack.push(42);
    expect(await runHeroesIceRoute(full.ctx, page, 'ice-lair')).toMatchObject({ next: 'ice-gloves', freeSlots: 1 });
    expect(full.supplies).toEqual(['bank-42', 'travel-2837,3517']);
    const gloves = fixture(landings[0]);
    gloves.pack.push(1580);
    expect((await runHeroesIceRoute(gloves.ctx, page, 'ice-lair')).next).toBe('entrana');
    expect(gloves.clicks).toEqual([reverse[4], mine]);
});

test('recover a local pick before leaving or use a verified teleport and the bank replacement', async () => {
    const local = fixture();
    local.pack.shift();
    local.data.ground = 1267;
    expect(await runHeroesIceRoute(local.ctx, page, 'ice-lair')).toMatchObject({ next: 'ice-gloves', pickaxe: 1267 });
    expect(local.supplies).toContain('pickup-1267');
    const tele = fixture(landings[2]);
    tele.pack[0] = 2552;
    tele.bank.push(1267);
    expect(await runHeroesIceRoute(tele.ctx, page, 'ice-lair')).toMatchObject({ next: 'ice-gloves', pickaxe: 1267 });
    expect(tele.supplies).toEqual(['travel-2837,3517', 'withdraw-1267']);
    expect(tele.clicks).toEqual([mine, ...legs]);
});

test('reject no escape, an unconfirmed teleport, or an incorrect west landing before any bank use', async () => {
    for (const fault of ['trapped', 'teleport', 'landing']) {
        const f = fixture();
        if (fault === 'trapped') f.pack.shift();
        if (fault === 'teleport') {
            f.pack[0] = 2552;
            f.data.allowTravel = false;
        }
        if (fault === 'landing') {
            f.data.prayer = 0;
            f.data.westZ = 3517;
        }
        f.bank.push(1267);
        await expect(runHeroesIceRoute(f.ctx, page, 'ice-lair')).rejects.toThrow();
        expect(f.clicks).toEqual(fault === 'landing' ? [mine] : []);
        expect(f.bank).toEqual([1267]);
    }
});

test('saved east objectives go to the kit resolver even with no pickaxe and depleted skills', async () => {
    for (const held of ['gloves', 'worn', 'feather']) {
        const f = fixture();
        f.pack.shift();
        f.data.mining = 1;
        f.data.prayer = 0;
        if (held === 'worn') f.equipment.push(row(1580, 9));
        else f.pack.push(held === 'feather' ? 1583 : 1580);
        expect(await runHeroesIceRoute(f.ctx, page, 'ice-lair')).toMatchObject({
            next: held === 'feather' ? 'eel-kit' : 'entrana', itemId: held === 'feather' ? 1583 : 1580,
        });
        expect(f.clicks).toEqual([]);
        expect(f.walks).toEqual([]);
    }
});
