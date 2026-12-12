import { expect, test } from 'bun:test';
import { cookingSources } from './food-cooking';
import { fishTheftSources } from './food-theft';
import type { QuestContext } from './quests/shared';

function fixture(raw: number, cooked: number) {
    const player = { worldX: 3192, worldZ: 3207, level: 0, lifeId: 2, hp: 99, combat: { inCombat: false, lastDamageTick: -1 } };
    const inv: number[] = [];
    const inventory = () => inv.map((id, slot) => ({ id, count: id === 995 ? 1000 : 1, slot }));
    const npc = { id: 86, index: 5, x: 3193, z: 3207, distance: 1, hp: 4, reachable: true, inCombat: false,
        optionsWithIndex: [{ text: 'Attack' }] };
    const gameMessages: object[] = [];
    const listeners = new Set<(s: object) => void>();
    const location = { id: 2570, x: 2588, z: 3291, level: 1, optionsWithIndex: [{ opIndex: 2, text: 'Search for traps' }] };
    const questJournal = { 10115: 'complete', 8115: 'complete' };
    const faults = { preexisting: false, wrongIndex: false, wrongTile: false, noDrop: false, newLife: false,
        landing: 2696, ore: true, output: raw, thieving: 99, stale: false, respawn: false,
        guarded: false, onTick: (_tick: number) => {} };
    const clicks: number[] = [];
    const dispatchTicks: number[] = [];
    const trips: number[][] = [];
    const dropped: number[] = [];
    let tick = 5, killed = false;
    const state = () => ({ tick, player: { ...player }, inventory: inventory(), gameMessages: [...gameMessages],
        inGame: true, nearbyNpcs: killed ? [] : [npc], equipment: [], questJournal });
    const ctx = {
        sdk: {
            getInventory: inventory, getState: state, getStateAge: () => faults.stale ? 5000 : 0,
            getSkill: (skill: string) => ({ level: skill === 'Thieving' ? faults.thieving : 99 }),
            onStateUpdate: (fn: (s: object) => void) => { listeners.add(fn); return () => listeners.delete(fn); },
            waitForTicks: async (n: number) => { tick += n; faults.onTick(tick); },
            waitForCondition: async (fn: () => boolean) => { if (!fn()) throw new Error('Timeout'); },
            scanGroundItems: async () => faults.preexisting || killed && !faults.noDrop ?
                [{ id: raw, x: npc.x + Number(faults.wrongTile), z: npc.z, reachable: true }] : [],
            scanNearbyLocs: async () => faults.respawn && tick < 37 ? [] :
                [location, { id: 2728, x: player.worldX, z: player.worldZ, level: player.level }],
            sendInteractLoc: async (x: number, z: number, id: number, option: number) => {
                clicks.push(id, x, z, option);
                dispatchTicks.push(tick);
                tick++;
                if (faults.guarded && id === 4277 && dispatchTicks.length === 1) {
                    player.combat = { inCombat: true, lastDamageTick: tick };
                    return { success: true };
                }
                inv.push(faults.output);
                if (id === 2570) {
                    inv.push(995, 1623);
                    if (faults.ore) inv.push(449);
                    Object.assign(player, { level: 0, worldX: faults.landing, worldZ: 3281 });
                }
                if (faults.newLife) player.lifeId++;
                return { success: true };
            },
        },
        bot: {
            attack: async () => {
                tick++;
                killed = true;
                clicks.push(npc.index);
                gameMessages.push({ type: 0, sender: '', tick, text: '[rs-sdk-combat-v1]' +
                    JSON.stringify([1, tick, 'kill', 'npc', faults.wrongIndex ? 6 : 5, npc.id, 'Giant rat', npc.x, npc.z, 0, 4]) });
                if (faults.newLife) player.lifeId++;
                listeners.forEach(fn => fn(state()));
            },
            pickupItem: async () => { inv.push(raw); },
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                trips.push([x, z]);
                Object.assign(player, { worldX: x, worldZ: z });
                return { success: true };
            },
            dropItem: async ({ slot }: { slot: number }) => { dropped.push(slot); inv.splice(slot, 1); },
            useItemOnLoc: async () => { inv[inv.indexOf(raw)] = cooked; return { success: true }; },
        },
    } as unknown as QuestContext;
    function castle() {
        Object.assign(player, { worldX: 2589, worldZ: 3291, level: 1 });
        return fishTheftSources(ctx).find(s => s.id === 'castle-383')!;
    }
    function stall() {
        Object.assign(player, { worldX: 2637, worldZ: 3672, level: 0 });
        Object.assign(location, { id: 4277, x: 2638, z: 3672, level: 0, optionsWithIndex: [{ opIndex: 2, text: 'Steal-from' }] });
        return fishTheftSources(ctx).find(s => s.id === 'stall-viking-' + raw)!;
    }
    const rat = cookingSources(ctx, /keep/).find(s => s.id === 'drop-giant-rat-2134')!;
    return { inv, player, clicks, dropped, faults, npc, rat, castle, stall, listeners, questJournal, dispatchTicks, trips };
}

test('rat encounter requires a new drop on its credited tile before cooking', async () => {
    const f = fixture(2134, 2142);
    await f.rat.work();
    expect(f.inv).toEqual([2142]);
    expect(f.clicks).toEqual([5]);
    expect(f.listeners.size).toBe(0);
});

test('unrelated kill, old pile, wrong tile, empty drop and death never authorize a pickup', async () => {
    for (const key of ['wrongIndex', 'preexisting', 'wrongTile', 'noDrop', 'newLife'] as const) {
        const f = fixture(2134, 2142);
        f.faults[key] = true;
        await expect(f.rat.work()).rejects.toThrow();
        expect(f.inv).toEqual([]);
        expect(f.listeners.size).toBe(0);
    }
});

test('another player’s target and stale state block the encounter', () => {
    const f = fixture(2134, 2142);
    f.npc.inCombat = true;
    expect(f.rat.blocked!()).toBeDefined();
    f.npc.inCombat = false;
    f.faults.stale = true;
    expect(f.rat.blocked!()).toBeDefined();
});

test('castle requires Search for traps, full reward and mainland landing before cooking', async () => {
    const f = fixture(383, 385);
    await f.castle().work();
    expect(f.inv).toEqual([385, 995, 1623, 449]);
    expect(f.clicks).toEqual([2570, 2588, 3291, 2]);
    for (const change of [{ landing: 2695 }, { ore: false }, { newLife: true }]) {
        const g = fixture(383, 385);
        Object.assign(g.faults, change);
        await expect(g.castle().work()).rejects.toThrow();
        expect(g.inv).not.toContain(385);
    }
});

test('castle rejects the wrong floor, insufficient skill and insufficient loot space', () => {
    const f = fixture(383, 385), source = f.castle();
    f.player.level = 0;
    expect(source.blocked!()).toBeDefined();
    f.player.level = 1;
    f.faults.thieving = 71;
    expect(source.blocked!()).toBeDefined();
    f.faults.thieving = 72;
    f.inv.push(...Array(25).fill(1));
    expect(source.blocked!()).toBeDefined();
    expect(f.clicks).toEqual([]);
});

test('stall waits for respawn and discards only the newly stolen wrong fish', async () => {
    const f = fixture(377, 379);
    f.faults.respawn = true;
    await f.stall().work();
    expect(f.inv).toEqual([379]);
    expect(f.clicks).toEqual([4277, 2638, 3672, 2]);
    const miss = fixture(377, 379);
    miss.inv.push(331);
    miss.faults.output = 331;
    await expect(miss.stall().work()).rejects.toThrow('No requested fish');
    expect(miss.inv).toEqual([331]);
    expect(miss.dropped).toEqual([1]);
    miss.questJournal[10115] = 'available';
    expect(miss.stall().blocked!()).toBeDefined();
});

test('Rellekka waits for the guard and owner to move out of range before clicking', async () => {
    const f = fixture(377, 379);
    Object.assign(f.npc, { id: 1317, tileX: 2632, tileZ: 3672 });
    f.faults.onTick = tick => {
        if (tick === 44) f.npc.id = 1315;
        if (tick === 56) Object.assign(f.npc, { tileX: 2631 });
        if (tick > 65) throw new Error('Failed to recognize a clear stall');
    };
    await f.stall().work();
    expect(f.dispatchTicks).toEqual([56]);
    expect(f.inv).toEqual([379]);
});

test('a watcher behind a stall does not prevent a pull, but a clear diagonal still does', async () => {
    for (const [dx, dz] of [[3, 0], [2, 3], [5, 5], [4, -2]] as const) {
        const f = fixture(377, 379);
        Object.assign(f.npc, { id: 1317, tileX: 2640, tileZ: 3670 });
        f.faults.onTick = tick => {
            if (tick === 9) Object.assign(f.npc, { tileX: 2637 + dx, tileZ: 3672 + dz });
            if (tick > 15) throw new Error('Waited on a screened guard');
        };
        await f.stall().work();
        expect(f.dispatchTicks).toEqual([9]);
        expect(f.inv).toEqual([379]);
    }
});

test('Rellekka breaks pursuit on an empty click with no damage or combat signal', async () => {
    const f = fixture(377, 379);
    f.faults.guarded = true;
    f.faults.onTick = tick => {
        if (tick === 10) {
            f.player.combat = { inCombat: false, lastDamageTick: -1 };
            Object.assign(f.npc, { id: 1317, tileX: 2636, tileZ: 3673 });
        }
        if (tick >= 12 && f.trips.some(([x, z]) => x === 2629 && z === 3692))
            Object.assign(f.npc, { tileX: 2631 });
        if (tick > 28) throw new Error('Never left the stalled approach');
    };
    await f.stall().work();
    expect(f.dispatchTicks).toEqual([5, 20]);
    expect(f.inv).toEqual([379]);
});

test('a contested Rellekka click retreats and waits ten ticks after the last hit before retrying', async () => {
    const f = fixture(377, 379);
    f.faults.guarded = true;
    f.faults.onTick = tick => {
        if (tick === 18) f.player.combat = { inCombat: false, lastDamageTick: tick };
        if (tick > 35) throw new Error('Did not recover from combat');
    };
    await f.stall().work();
    expect(f.dispatchTicks).toEqual([5, 28]);
    expect(f.trips.slice(0, 3)).toEqual([[2637, 3672], [2629, 3692], [2637, 3672]]);
    expect(f.inv).toEqual([379]);
});

test('retreat rejects unsafe, stale or changed lives and accepts a late lobster without a second click', async () => {
    for (const fault of ['death', 'stale', 'hp', 'late'] as const) {
        const f = fixture(377, 379);
        f.faults.guarded = true;
        f.faults.onTick = tick => {
            if (tick !== 12) return;
            f.player.combat.inCombat = false;
            if (fault === 'death') f.player.lifeId++;
            if (fault === 'stale') f.faults.stale = true;
            if (fault === 'hp') f.player.hp = 15;
            if (fault === 'late') f.inv.push(377);
        };
        if (fault === 'late') {
            await f.stall().work();
            expect(f.inv).toEqual([379]);
        } else {
            await expect(f.stall().work()).rejects.toThrow(/Lost player|Unsafe/);
            expect(f.inv).toEqual([]);
        }
        expect(f.dispatchTicks).toEqual([5]);
    }
});
