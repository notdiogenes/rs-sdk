import { expect, test } from 'bun:test';
import { componentAt } from '../../../../sdk/navgrid/reach';
import type { PlayerState } from '../../../../sdk/types';
import type { QuestContext } from '../shared';
import { continueHeroesEelCook } from './eel-cook';
import { continueHeroesEelFish } from './eel-fish';
import { continueHeroesEelGate, onHeroesEelDragonSide } from './eel-gate';

const ok = { success: true, message: 'ok' };
const row = (id: number, slot: number) => ({ id, slot, count: 1, name: 'Item ' + id });
const loc = (id: number, x: number, z: number, option = 'Open') => ({ id, x, z, level: 0,
    reachable: true, distance: 1, optionsWithIndex: [{ opIndex: 1, text: option }] });

function fixture() {
    const player = { worldX: 2924, worldZ: 9803, level: 0, lifeId: 1, isDead: false, hp: 70, maxHp: 70, animId: -1, combat: { inCombat: false } };
    const pack = [1583, 1585, 1590], bank: number[] = [], calls: string[] = [];
    const spot = { id: 800, index: 71, x: 2889, z: 9766, tileX: 2889, tileZ: 9766, distance: 1,
        reachable: true, optionsWithIndex: [{ opIndex: 1, text: 'Bait' }] };
    const d = { tick: 1, age: 0, bait: 1, visible: true, shield: true, fishing: 53, cooking: 53, open: false,
        fire: false, range: true, journal: 'in-progress', gang: 'I worked with the Phoenix Gang', interrupted: false,
        cast: () => {}, enter: () => {}, step: () => {}, read: () => {}, scan: () => {}, cook: () => {} };
    const inventory = () => [...pack.map(row), ...(d.bait ? [{ ...row(313, pack.length), count: d.bait }] : [])];
    const go = (x: number, z: number) => Object.assign(player, { worldX: x, worldZ: z });
    const remove = (id: number) => { expect(pack).toContain(id); pack.splice(pack.indexOf(id), 1); };
    const has = (id: number) => pack.includes(id) || bank.includes(id);
    const objective = () => has(2149) ? 'A cooked lava eel - I now have one!' :
        has(2148) ? 'I now have a @dre@raw lava eel@dbl@, but I need to cook it.' :
        has(1585) ? 'I can catch a lava eel with my oily fishing rod.' :
        has(1582) ? "I can make an oily fishing rod with Gerrant's slime." : 'I should speak to a fishing expert.';
    const state = () => ({ inGame: true, player: { ...player }, tick: d.tick, inventory: inventory(),
        equipment: d.shield ? [row(1540, 5)] : [], nearbyNpcs: d.visible ? [{ ...spot }] : [], questPoints: 55,
        skills: [{ name: 'Fishing', level: d.fishing }, { name: 'Cooking', level: d.cooking }],
        prayers: { prayerPoints: 43, prayerLevel: 43, activePrayers: Array(20).fill(true) },
        modalInterface: -1, dialog: { isOpen: false }, questJournal: { 7363: d.journal },
        openQuestJournal: { title: "Heroes' Quest", text: objective() + ' ' + d.gang } });
    const advance = () => {
        if (++d.tick > 1000) throw new Error('Unexpected observation loop');
        d.step();
    };
    d.enter = () => { go(2923, 9803); };
    d.cast = () => { d.bait--; pack.push(2148); };
    d.cook = () => { remove(2148); pack.push(2149); };
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => d.age, getInventory: inventory, isBankOpen: () => d.open,
            getBankItems: () => bank.map(row),
            onStateUpdate: (notify: (s: ReturnType<typeof state>) => void) => {
                queueMicrotask(() => { advance(); notify(state()); });
                return () => {};
            },
            waitForCondition: async (fn: (s: ReturnType<typeof state>) => boolean) => {
                if (d.interrupted) throw new Error('waitForCondition timed out');
                if (!fn(state())) throw new Error('Missing observation');
                return state();
            },
            sendClickComponent: async (id: number) => {
                expect(id).toBe(7363);
                d.read();
                advance();
                return ok;
            },
            sendWalk: async (x: number, z: number) => {
                expect([[2923, 9803], [2889, 9831]]).toContainEqual([x, z]);
                go(x, z);
                advance();
                return ok;
            },
            scanNearbyLocs: async () => {
                d.scan();
                return [loc(2623, 2924, 9803), loc(2143, 2889, 9831), loc(1755, 2884, 9797, 'Climb-up'),
                    ...(d.range ? [loc(2728, player.worldX, player.worldZ)] : []),
                    ...(d.fire ? [loc(2732, player.worldX, player.worldZ + 1)] : [])];
            },
            sendUseItemOnLoc: async (slot: number, x: number, z: number, id: number) => {
                expect([pack[slot], player.worldX, player.worldZ, x, z, id]).toEqual([1590, 2924, 9803, 2924, 9803, 2623]);
                calls.push('key');
                d.enter();
                advance();
                return { ...ok, success: false };
            },
            sendUseItemOnItem: async (oil: number, rod: number) => {
                expect([pack[oil], pack[rod]]).toEqual([1582, 307]);
                calls.push('coat');
                pack[oil] = 229;
                pack[rod] = 1585;
                advance();
                return ok;
            },
            sendInteractLoc: async (x: number, z: number, id: number, op: number) => {
                expect(op).toBe(1);
                calls.push('open-' + id);
                if (id === 2623) {
                    expect([x, z, player.worldX, player.worldZ]).toEqual([2924, 9803, 2923, 9803]);
                    go(2924, 9803);
                } else if (id === 2143) go(2888, 9831);
                else if (id === 1755) go(2885, 3397);
                else throw new Error('Wrong return route');
                advance();
                return ok;
            },
            sendInteractNpc: async (index: number, op: number) => {
                expect([index, op, d.visible, spot.id, spot.reachable]).toEqual([spot.index, 1, true, 800, true]);
                calls.push('bait-' + index);
                d.cast();
                return { ...ok, success: false };
            },
        },
        bot: {
            closeInterface: async () => ok,
            walkTo: async (x: number, z: number) => {
                if ((x === 2923 && z === 9803) || (x === 2889 && z === 9831)) throw new Error('Generic walking would cross the gate early.');
                go(x, z);
                advance();
                return ok;
            },
            travelTo: async ({ x, z }: { x: number; z: number }) => { go(x, z); advance(); return ok; },
            openBank: async () => { d.open = true; return ok; },
            closeBank: async () => { d.open = false; return ok; },
            withdrawItem: async (i: ReturnType<typeof row>) => {
                calls.push('take-' + i.id);
                pack.push(...bank.splice(i.slot, 1));
                return ok;
            },
            useItemOnLoc: async (item: ReturnType<typeof row>, target: ReturnType<typeof loc>) => {
                expect(item.id).toBe(2148);
                calls.push('cook-' + target.id);
                d.cook();
                advance();
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, pack, bank, player, go, spot, calls, d, remove };
}

test('compare live navgrid components on opposite sides of 2623 and around the dragon-side key spawn', () => {
    const west = componentAt(0, 2923, 9803);
    expect(west).toBeGreaterThan(0);
    expect(componentAt(0, 2924, 9803)).not.toBe(west);
    expect(componentAt(0, 2931, 9690)).not.toBe(west);
    for (const [x, z] of [[2900, 9766], [2889, 9767], [2923, 9803]] as const) {
        const p = { worldX: x, worldZ: z, level: 0 } as PlayerState;
        expect(onHeroesEelDragonSide(p)).toBe(true);
        expect(onHeroesEelDragonSide({ ...p, level: 1 })).toBe(false);
    }
});

test('gate → fish → cook uses exact key, Bait and range then preserves the cooked eel for the saved gang', async () => {
    const f = fixture();
    expect(await continueHeroesEelGate(f.ctx)).toMatchObject({ next: 'eel-fish', dusty: 1,
        position: { x: 2923, z: 9803, level: 0 } });
    expect(await continueHeroesEelFish(f.ctx)).toMatchObject({ next: 'eel-cook', source: 'taverley',
        itemId: 2148, rod: 1, spent: 1, bait: 0 });
    f.remove(1590);
    expect(await continueHeroesEelCook(f.ctx)).toMatchObject({ next: 'phoenix', source: 'range',
        itemId: 2149, count: 1, raw: 0, consumed: 1 });
    expect(f.calls).toEqual(['key', 'bait-71', 'open-2623', 'open-2143', 'open-1755', 'cook-2728']);
    expect(f.pack).toEqual([1583, 1585, 2149]);
});

test('west-side resume coats the rod once and casts without a trip to the bank or gate', async () => {
    const { continueHeroesEelRoute } = await import('./eel-route');
    const f = fixture();
    f.go(2923, 9803);
    f.remove(1585);
    f.pack.push(1582, 307);
    expect(await continueHeroesEelRoute(f.ctx, 'eel-rod')).toMatchObject({
        next: 'eel-fish', itemId: 1585, count: 1, bait: 1, source: 'coat',
    });
    expect(f.pack).toEqual([1583, 1590, 229, 1585]);
    expect(await continueHeroesEelRoute(f.ctx, 'eel-fish')).toMatchObject({
        next: 'eel-cook', itemId: 2148, count: 1, rod: 1, spent: 1, bait: 0,
    });
    expect(f.calls).toEqual(['coat', 'bait-71']);
    expect(f.pack).toEqual([1583, 1590, 229, 1585, 2148]);
});

test('one invocation carries the local coating through the first catch', async () => {
    const { continueHeroesEelRoute } = await import('./eel-route');
    const f = fixture();
    f.go(2889, 9767);
    f.remove(1585);
    f.pack.push(1582, 307);
    f.d.bait = 2;
    expect(await continueHeroesEelRoute(f.ctx, 'eel-fish')).toMatchObject({
        next: 'eel-cook', itemId: 2148, spent: 1, bait: 1, rod: 1,
    });
    expect(f.calls).toEqual(['coat', 'bait-71']);
});

test('a banked eel takes precedence over coating a second rod west of the gate', async () => {
    const { continueHeroesEelRoute } = await import('./eel-route');
    const f = fixture();
    f.go(2889, 9767);
    f.remove(1585);
    f.pack.push(1582, 307);
    f.bank.push(2148);
    expect(await continueHeroesEelRoute(f.ctx, 'eel-fish')).toMatchObject({
        next: 'eel-cook', source: 'bank', itemId: 2148, spent: 0, bait: 1,
    });
    expect(f.calls).toEqual(['open-2623', 'open-2143', 'open-1755', 'take-2148']);
    expect(f.pack).toEqual([1583, 1590, 1582, 307, 2148]);
});

test('losing the shield before coating blocks both the recipe and the cast', async () => {
    const { continueHeroesEelRoute } = await import('./eel-route');
    const f = fixture();
    f.go(2889, 9767);
    f.remove(1585);
    f.pack.push(1582, 307);
    f.d.read = () => { f.d.shield = false; };
    await expect(continueHeroesEelRoute(f.ctx, 'eel-fish')).rejects.toThrow(/worn shield/);
    expect(f.calls).toEqual([]);
});

test('a normal run exits the dungeon, cooks once, then enters the saved gang assignment', async () => {
    const { completeHeroesObjectives } = await import('../heroes-quest');
    const { gangResume } = await import('./gang-route');
    for (const [gang, page] of [
        ['phoenix', 'I worked with the Phoenix Gang when I was searching for the Shield of Arrav.'],
        ['black-arm', 'Katrine (the leader of the Black Arm Gang in south-west Varrock) can help me.'],
    ] as const) {
        const f = fixture();
        f.d.gang = page;
        // No named partner is supplied. Reaching this check requires the normal
        // quest dispatcher to leave eel-cook and enter the gang controller.
        await expect(completeHeroesObjectives(f.ctx, page, '')).rejects.toThrow('RS_ACTIVITY_HEROES_PARTNER');
        expect(f.calls).toEqual(['key', 'bait-71', 'open-2623', 'open-2143', 'open-1755', 'cook-2728']);
        expect(f.pack).toEqual([1583, 1585, 1590, 2149]);
        const s = f.ctx.sdk.getState()!;
        expect(gangResume(s.openQuestJournal!.text, { ...s, player: s.player! })).toBe(gang);
    }
});

test('failed gate acknowledgement, delayed arrival and west-side resume never resend a committed crossing', async () => {
    const f = fixture();
    let attempts = 0;
    f.d.enter = () => { if (++attempts === 2) f.d.step = () => { if (f.d.tick === 10) f.go(2923, 9803); }; };
    await continueHeroesEelGate(f.ctx);
    expect(await continueHeroesEelGate(f.ctx)).toMatchObject({ source: 'west', next: 'eel-fish' });
    expect(f.calls).toEqual(['key', 'key']);
});

test('reject wrong gate approach, lost shield and changed life between scan and use', async () => {
    for (const mode of ['surface', 'shield', 'respawn']) {
        const f = fixture();
        if (mode === 'surface') f.go(2924, 3403);
        if (mode === 'shield') f.d.shield = false;
        if (mode === 'respawn') f.d.scan = () => { f.player.lifeId++; };
        await expect(continueHeroesEelGate(f.ctx)).rejects.toThrow();
        expect(f.calls).toEqual([]);
    }
});

test('missing key on east approach returns to the surface before a fresh supply check', async () => {
    const f = fixture();
    f.remove(1590);
    expect(await continueHeroesEelGate(f.ctx)).toMatchObject({ next: 'eel-kit' });
    expect(f.calls).toEqual(['open-2143', 'open-1755']);
});

test('a dusty key from outside the cell must open the east gate before the key checkpoint', async () => {
    const { continueHeroesEelRoute } = await import('./eel-route');
    const f = fixture();
    expect(await continueHeroesEelRoute(f.ctx, 'eel-key')).toMatchObject({
        next: 'eel-fish', source: 'dusty-key', dusty: 1, position: { x: 2923, z: 9803, level: 0 },
    });
    expect(f.calls).toEqual(['key']);
});

test('missing bait and key on the dragon side retries a failed map pickup before leaving for supplies', async () => {
    const f = fixture();
    f.go(2900, 9766);
    f.remove(1590);
    f.d.bait = 0;
    const attempts: number[] = [];
    Object.assign(f.ctx.sdk, {
        scanGroundItems: async () => [{ id: 1590, count: 1, x: 2900, z: 9766, reachable: true }],
        sendPickup: async (x: number, z: number, id: number) => {
            expect([x,z,id]).toEqual([2900,9766,1590]);
            attempts.push(f.d.tick);
            if (attempts.length === 2) f.pack.push(id);
            return { ...ok, success: attempts.length === 2 };
        },
    });
    expect(await continueHeroesEelFish(f.ctx)).toMatchObject({ next: 'eel-kit', dusty: 1, bait: 0 });
    expect(attempts).toHaveLength(2);
    expect(attempts[1]! - attempts[0]!).toBeGreaterThanOrEqual(6);
    expect(f.calls).toEqual(['open-2623', 'open-2143', 'open-1755']);
});

test('discard a stale gate scan and check the key again on a fresh observation', async () => {
    const f = fixture();
    let scans = 0;
    f.d.scan = () => {
        if (++scans === 1) f.d.age = 3000;
        if (scans === 2) f.remove(1590);
    };
    f.d.step = () => { f.d.age = 0; };
    expect(await continueHeroesEelGate(f.ctx)).toMatchObject({ next: 'eel-kit' });
    expect(f.calls).toEqual(['open-2143', 'open-1755']);
});

test('an observed west landing with a missing key permits only an unkeyed return', async () => {
    const f = fixture();
    f.d.enter = () => { f.go(2923, 9803); f.remove(1590); };
    expect(await continueHeroesEelGate(f.ctx)).toMatchObject({ next: 'eel-kit' });
    expect(f.calls).toEqual(['key', 'open-2623', 'open-2143', 'open-1755']);
});

test('wait through an absent spot and long live cast, then reconcile a split inventory update', async () => {
    const f = fixture();
    f.go(2889, 9767);
    f.d.visible = false;
    f.d.step = () => {
        if (f.d.tick === 200) f.d.visible = true;
        if (f.d.tick === 600) f.d.bait--;
        if (f.d.tick === 604) f.pack.push(2148);
    };
    f.d.cast = () => { f.player.animId = 623; };
    expect(await continueHeroesEelFish(f.ctx)).toMatchObject({ itemId: 2148, spent: 1 });
    expect(f.calls).toEqual(['bait-71']);
});

test('rescan on a moved spot, ignore stale render coordinates and dispatch the new server slot', async () => {
    const f = fixture();
    f.go(2889, 9767);
    const take = f.d.cast;
    f.d.cast = () => {
        f.spot.index = 83;
        f.spot.tileX = 2894;
        f.spot.tileZ = 9764;
        f.d.cast = take;
    };
    await continueHeroesEelFish(f.ctx);
    expect(f.calls).toEqual(['bait-71', 'bait-83']);
});

test('a combat interruption before or after catching the eel retries only the journal read', async () => {
    for (const interrupted of [1, 2]) {
        const f = fixture();
        f.go(2889, 9767);
        f.d.bait = 10;
        let reads = 0;
        f.d.read = () => {
            f.d.interrupted = ++reads === interrupted;
            f.player.combat.inCombat = f.d.interrupted;
        };
        expect(await continueHeroesEelFish(f.ctx)).toMatchObject({ next: 'eel-cook', spent: 1, bait: 9 });
        expect(reads).toBe(3);
        expect(f.calls).toEqual(['bait-71']);
    }
});

test('an interrupted catch journal must not cross into a different life', async () => {
    const f = fixture();
    f.go(2889, 9767);
    let reads = 0;
    f.d.read = () => {
        if (++reads === 2) {
            f.player.combat.inCombat = true;
            f.d.interrupted = true;
            f.player.lifeId++;
        }
    };
    await expect(continueHeroesEelFish(f.ctx)).rejects.toThrow('waitForCondition timed out');
    expect(reads).toBe(2);
    expect(f.calls).toEqual(['bait-71']);
});

test('a full pack can exchange the final bait, additional bait requires a return for space', async () => {
    for (const bait of [1, 2]) {
        const f = fixture();
        f.go(2889, 9767);
        f.d.bait = bait;
        f.pack.push(...Array(24).fill(1511));
        const result = await continueHeroesEelFish(f.ctx);
        expect(result.next).toBe(bait === 1 ? 'eel-cook' : 'eel-kit');
        expect(f.calls).toEqual(bait === 1 ? ['bait-71'] : ['open-2623', 'open-2143', 'open-1755']);
    }
});

test('held or banked raw stock advances with no bait, no rod and no fishing', async () => {
    for (const source of ['bank', 'held']) {
        const f = fixture();
        f.go(3048, 3234);
        f.remove(1585);
        f.d.bait = 0;
        (source === 'held' ? f.pack : f.bank).push(2148);
        expect(await continueHeroesEelFish(f.ctx)).toMatchObject({ source, next: 'eel-cook', spent: 0 });
        expect(f.calls).toEqual(source === 'held' ? [] : ['take-2148']);
    }
});

test('an ordinary rod alone never authorizes Bait and a lost shield blocks fishing', async () => {
    const f = fixture();
    f.go(2889, 9767);
    f.remove(1585);
    f.pack.push(307);
    expect(await continueHeroesEelFish(f.ctx)).toMatchObject({ next: 'eel-kit' });
    expect(f.calls).toEqual(['open-2623', 'open-2143', 'open-1755']);
    f.go(2889, 9767);
    f.pack.push(1585);
    f.d.shield = false;
    await expect(continueHeroesEelFish(f.ctx)).rejects.toThrow('shield');
    expect(f.pack).toContain(307);
});

test('require Fishing 53, an exact bait delta and the same living player', async () => {
    for (const mode of ['level', 'bait', 'life']) {
        const f = fixture();
        f.go(2889, 9767);
        if (mode === 'level') f.d.fishing = 52;
        if (mode === 'bait') f.d.cast = () => { f.pack.push(2148); };
        if (mode === 'life') f.d.cast = () => { f.player.lifeId++; };
        await expect(continueHeroesEelFish(f.ctx)).rejects.toThrow();
        expect(f.calls).toHaveLength(mode === 'level' ? 0 : 1);
    }
});

test('cooked stock in pack or bank takes precedence over another raw eel and skips cooking', async () => {
    for (const source of ['bank', 'held']) {
        const f = fixture();
        f.go(3048, 3234);
        f.d.gang = 'I spoke to Katrine';
        f.d.cooking = 1;
        f.pack.push(2148);
        (source === 'held' ? f.pack : f.bank).push(2149);
        expect(await continueHeroesEelCook(f.ctx)).toMatchObject({ next: 'black-arm', source, consumed: 0, raw: 1 });
        expect(f.calls).toEqual(source === 'held' ? [] : ['take-2149']);
    }
});

test('an available fire can replace a missing range and a vanished fire falls back to the range', async () => {
    for (const expired of [false, true]) {
        const f = fixture();
        f.go(3019, 3237);
        f.d.fire = true;
        f.d.range = false;
        f.pack.push(2148);
        let scans = 0;
        if (expired) f.d.scan = () => { if (++scans === 2) { f.d.fire = false; f.d.range = true; } };
        const result = await continueHeroesEelCook(f.ctx);
        expect(result).toMatchObject({ source: expired ? 'range' : 'fire', itemId: 2149, count: 1 });
        expect(f.calls).toEqual([expired ? 'cook-2728' : 'cook-2732']);
    }
});

test('lost cooked eel uses remaining raw stock exactly once or asks for a new supply check', async () => {
    for (const spare of [true, false]) {
        const f = fixture();
        f.go(3019, 3237);
        f.pack.push(2148);
        if (spare) f.pack.push(2148);
        f.d.read = () => {
            if (f.pack.includes(2149)) {
                f.remove(2149);
                f.d.read = () => {};
            }
        };
        const result = await continueHeroesEelCook(f.ctx);
        expect(result).toMatchObject(spare ? { next: 'phoenix', source: 'recook' } : { next: 'eel-kit' });
        expect(f.calls).toHaveLength(spare ? 2 : 1);
    }
});

test('reject a low Cooking level, unpaired item loss and a lost fire feather', async () => {
    for (const mode of ['level', 'lost', 'feather']) {
        const f = fixture();
        f.go(3019, 3237);
        f.pack.push(2148);
        if (mode === 'level') f.d.cooking = 52;
        if (mode === 'lost') f.d.cook = () => f.remove(2148);
        if (mode === 'feather') f.d.read = () => f.remove(1583);
        await expect(continueHeroesEelCook(f.ctx)).rejects.toThrow();
        expect(f.calls).toHaveLength(mode === 'lost' ? 1 : 0);
    }
});
