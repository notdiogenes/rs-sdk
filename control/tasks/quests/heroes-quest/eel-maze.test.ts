import { expect, test } from 'bun:test';
import type { QuestContext } from '../shared';
import { canUseHeroesMaze, leaveHeroesMaze } from './eel-maze';
import { continueHeroesEelRoute } from './eel-route';

function maze() {
    const d = { tick: 1, closed: true, miss: 1, replace: false, bait: 1, lost: false, wrong: false,
        worn: false, fishing: 53, delay: false, interrupt: () => {}, knife: true,
        retreat: 0, returnUpdate: (_elapsed: number) => {} };
    const player = { worldX: 3029, worldZ: 3852, level: 0, lifeId: 1, hp: 70, maxHp: 70, animId: -1,
        combat: { inCombat: false, lastDamageTick: -1 } };
    const cuts: number[] = [], crossings: number[] = [], casts: number[] = [], attempts: number[] = [];
    const carried = [1583, 1585];
    const inventory = () => [...carried, ...(d.knife ? [946] : []), ...(d.bait ? [313] : [])]
        .map((id, slot) => ({ id, slot, count: id === 313 ? d.bait : 1 }));
    const state = () => ({ tick: d.tick, player: { ...player }, inGame: true, inventory: inventory(),
        equipment: [{ id: 1540, slot: 5, count: 1 }, ...(d.worn ? [{ id: 590, slot: 3, count: 1 }] : [])],
        questPoints: 55, questJournal: { 7363: 'in-progress' }, skills: [{ name: 'Fishing', level: d.fishing }],
        prayers: { prayerLevel: 43, prayerPoints: 43, activePrayers: Array(20).fill(true) },
        modalInterface: -1, dialog: { isOpen: false }, openQuestJournal: { title: "Heroes' Quest",
            text: carried.includes(2148) ? 'I now have a raw lava eel.' : 'I can catch a lava eel with my oily fishing rod.' } });
    const advance = () => {
        if (++d.tick > 300) throw new Error('Observation loop');
        if (d.delay && casts.length && d.tick === casts[0]! + 3) carried.push(2148);
        if (d.retreat) d.returnUpdate(d.tick-d.retreat);
    };
    const ok = { success: true, message: 'ok' };
    const loc = (id: number, x: number, z: number, text: string) => ({ id, x, z, reachable: true, level: 0,
        optionsWithIndex: [{ opIndex: 1, text }] });
    const ctx = {
        bot: {
            closeInterface: async () => ok,
            walkTo: async (x: number, z: number) => {
                if (x === 3015) {
                    expect([player.worldX, player.worldZ, z]).toEqual([3029,3852,3825]);
                    expect(carried).toContain(2148);
                    d.retreat = d.tick+1;
                } else {
                    expect([player.worldX, player.worldZ, x, z]).toEqual(x === 3070 ?
                        [3031,3852,3070,3838] : [3070,3838,3031,3852]);
                }
                Object.assign(player, { worldX: x, worldZ: z });
                if (x === 3031) d.closed = true;
                advance();
                return ok;
            },
        },
        sdk: {
            getState: state, getStateAge: () => 0, isBankOpen: () => false,
            onStateUpdate: (fn: (s: ReturnType<typeof state>) => void) => {
                queueMicrotask(() => { advance(); fn(state()); });
                return () => {};
            },
            waitForCondition: async (fn: (s: ReturnType<typeof state>) => boolean) => {
                if (!fn(state())) throw new Error('Missing observation');
                return state();
            },
            sendClickComponent: async (id: number) => {
                expect(id).toBe(7363);
                if (d.replace && !d.lost && carried.includes(2148)) {
                    carried.splice(carried.indexOf(2148), 1);
                    d.lost = true;
                }
                advance();
                return ok;
            },
            scanNearbyLocs: async () => {
                d.interrupt();
                const other = loc(2630, 2750, 9533, 'Bait');
                return player.worldX === 3070 ? [other, loc(2630, 3070, 3839, d.wrong ? 'Lure' : 'Bait')] :
                    [loc(733, 3031, 3852, 'Slash'), loc(d.closed ? 733 : 734, 3030, 3852, d.closed ? 'Slash' : '')];
            },
            sendUseItemOnLoc: async (slot: number, x: number, z: number, id: number) => {
                expect([inventory()[slot]!.id, x, z, id]).toEqual([946,3030,3852,733]);
                cuts.push(d.tick);
                if (d.miss-- <= 0) d.closed = false;
                return { ...ok, success: false };
            },
            sendWalk: async (x: number, z: number) => {
                expect([d.closed, x, z]).toEqual([false, player.worldX === 3029 ? 3031 : 3029, 3852]);
                crossings.push(x);
                player.worldX = x;
                return ok;
            },
            sendInteractLoc: async (x: number, z: number, id: number, option: number) => {
                if (id === 733) {
                    expect([d.worn, x, z, option]).toEqual([true,3030,3852,1]);
                    attempts.push(d.tick);
                    return ok;
                }
                expect([x,z,id,option]).toEqual([3070,3839,2630,1]);
                expect(crossings.slice(-3)).toEqual([3031,3029,3031]);
                casts.push(d.tick);
                d.bait--;
                if (!d.delay) carried.push(2148);
                return { ...ok, success: false };
            },
        },
    } as unknown as QuestContext;
    return { d, player, cuts, crossings, casts, attempts, carried, ctx };
}

test('maze checks both directions, retries failed cuts, then catches once and returns with a retained knife', async () => {
    const m = maze();
    m.d.delay = true;
    expect(await continueHeroesEelRoute(m.ctx, 'eel-fish')).toMatchObject({
        source: 'lava-maze', itemId: 2148, count: 1, spent: 1, next: 'eel-cook', position: { x: 3015, z: 3825 },
    });
    expect(m.d.tick-m.d.retreat).toBe(16);
    expect(m.crossings).toEqual([3031,3029,3031,3029]);
    expect(m.cuts[1]! - m.cuts[0]!).toBeGreaterThanOrEqual(5);
    expect(m.casts).toHaveLength(1);
    expect(m.d.knife).toBe(true);
});

test('maze waits for 16 complete quiet ticks after renewed combat, late damage or a missed observation', async () => {
    for (const fault of ['combat','damage','gap']) {
        const m = maze();
        m.d.returnUpdate = elapsed => {
            m.player.combat.inCombat = elapsed < 3 || (fault === 'combat' && elapsed === 18);
            if (fault === 'damage' && elapsed === 18) m.player.combat.lastDamageTick = m.d.tick;
            if (fault === 'gap' && elapsed === 18) m.d.tick++;
        };
        await continueHeroesEelRoute(m.ctx,'eel-fish');
        expect(m.d.tick-m.d.retreat).toBe(35);
        expect(m.casts).toHaveLength(1);
    }
});

test('no maze handoff after a changed life, missing knife, lost catch or movement during the quiet interval', async () => {
    for (const fault of ['life','knife','catch','moved']) {
        const m = maze();
        m.d.returnUpdate = elapsed => {
            if (elapsed !== 4) return;
            if (fault === 'life') m.player.lifeId++;
            if (fault === 'knife') m.d.knife = false;
            if (fault === 'catch') m.carried.splice(m.carried.indexOf(2148),1);
            if (fault === 'moved') m.player.worldX++;
        };
        await expect(continueHeroesEelRoute(m.ctx,'eel-fish')).rejects.toThrow(/Lost|changed/);
    }
});

test('maze rechecks worn Slash before knife and restores a dropped eel on a second round trip', async () => {
    const m = maze();
    Object.assign(m.d, { bait: 2, replace: true, worn: true });
    expect(await continueHeroesEelRoute(m.ctx, 'eel-fish')).toMatchObject({ source: 'lava-maze', count: 1, bait: 0 });
    expect(m.d.lost).toBe(true);
    expect(m.attempts[0]!).toBeLessThan(m.cuts[0]!);
    expect(m.casts).toHaveLength(2);
    expect(m.crossings).toEqual([3031,3029,3031,3029,3031,3029,3031,3029]);
    expect(m.carried).toEqual([1583,1585,2148]);
});

test('wrong Bait location, changed life or missing Fishing level cannot authorize a maze cast', async () => {
    for (const change of ['spot', 'life', 'level']) {
        const m = maze();
        if (change === 'spot') m.d.wrong = true;
        if (change === 'life') m.d.interrupt = () => { m.player.lifeId++; };
        if (change === 'level') m.d.fishing = 52;
        await expect(continueHeroesEelRoute(m.ctx, 'eel-fish')).rejects.toThrow(/Bait|changed|Fishing 53/);
        expect(m.casts).toHaveLength(0);
    }
});

test('a carried or cooked eel, a missing knife, or a normal mainland start never chooses the maze', () => {
    for (const mode of ['knife','raw','cooked','outside']) {
        const m = maze();
        if (mode === 'knife') m.d.knife = false;
        if (mode === 'outside') m.player.worldZ = 3400;
        if (mode === 'raw' || mode === 'cooked') m.carried.push(mode === 'raw' ? 2148 : 2149);
        const s = m.ctx.sdk.getState()!;
        expect(canUseHeroesMaze({ ...s, player: s.player! })).toBe(false);
    }
});

test('resume inside with the last bait spent and walk through the reopened web with the catch', async () => {
    const m = maze();
    m.carried.push(2148);
    m.d.bait = 0;
    Object.assign(m.player, { worldX: 3070, worldZ: 3838 });
    await leaveHeroesMaze(m.ctx);
    expect(m.crossings).toEqual([3029]);
    expect(m.casts).toEqual([]);
    expect(m.carried).toContain(2148);
});
