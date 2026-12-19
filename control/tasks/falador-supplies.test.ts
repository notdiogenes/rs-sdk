import { expect, test } from 'bun:test';
import type { ScriptContext } from '../../sdk/runner';
import { ensureFaladorSupplies } from './falador-supplies';
import { gatherSteelDeficit } from './supply-requirements';

function fixture(level: number, bank: Record<number, number>, held: number[] = [], worn: number[] = [],
    west?: 'unreachable' | 'combat' | 'depleted') {
    const player = { lifeId: 1, worldX: 3012, worldZ: 3355, level: 0, isDead: false, combat: { inCombat: false } };
    const bag = [...held];
    const inventory = () => bag.map((id, slot) => ({ id, name: String(id), count: 1, slot }));
    const equipment = worn.map(id => ({ id, count: 1 }));
    const events: string[] = [];
    const reports: [number, string, number][] = [];
    let isOpen = true;
    let tick = 0;
    const stock = () => Object.entries(bank).filter(([, n]) => n).map(([id, count]) => ({ id: Number(id), count }));
    const state = () => ({
        inGame: true, player, inventory: inventory(), equipment, tick, skills: [{ name: 'Mining', level }],
        bank: { isOpen, items: stock() }, questJournal: { 7356: 'not-started' },
    });
    const ok = { success: true, message: 'ok' };
    let siteX = 0;
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 0, getInventory: inventory, getBankItems: stock, isBankOpen: () => isOpen,
            scanNearbyLocs: async () => {
                if (siteX === 2904 && west === 'depleted') return [];
                return [{ id: 2093, x: siteX, z: siteX === 2904 ? 3354 : 3239 },
                    { id: 2097, x: 2909, z: 3363 }];
            },
            canRouteToTile: async () => true, waitForTicks: async (n: number) => { tick += n; },
            scanGroundItems: async () => [{ id: 1265, x: 3229, z: 3223, reachable: true }],
        },
        bot: {
            closeBank: async () => { isOpen = false; events.push('close'); return ok; },
            withdrawItem: async ({ id }: { id: number }, n: number) => {
                expect(isOpen).toBe(true);
                expect(bank[id]!).toBeGreaterThanOrEqual(n);
                bank[id]! -= n;
                bag.push(...Array(n).fill(id));
                events.push('withdraw ' + id);
                return ok;
            },
            travelTo: async ({ x, z, level }: { x: number; z: number; level: number }) => {
                expect(isOpen).toBe(false);
                events.push('travel ' + [x, z, level].join(','));
                if (x === 2904 && west === 'unreachable') return { success: false, message: 'Mine unavailable' };
                siteX = x;
                player.combat.inCombat = x === 2904 && west === 'combat';
                Object.assign(player, { worldX: x, worldZ: z, level });
                return ok;
            },
            walkTo: async (x: number, z: number) => { Object.assign(player, { worldX: x, worldZ: z }); return ok; },
            pickupItem: async ({ id }: { id: number }) => {
                expect(player.level).toBe(2);
                bag.push(id); events.push('pickup ' + id);
                return ok;
            },
            mineRock: async ({ id }: { id: number }) => {
                expect(player.level).toBe(0);
                expect(player.combat.inCombat).toBe(false);
                const item = id === 2093 ? 440 : 453;
                bag.push(item); events.push('mine ' + item); tick++;
                return ok;
            },
        },
    } as unknown as ScriptContext;
    const gather = (bars = 1) => gatherSteelDeficit(ctx, bars, stock(),
        (id, source, n) => reports.push([id, source, n]));
    return { ctx, bag, events, reports, gather };
}

test('a low-level miner uses bank coal for the feasible batch and keeps a worn pickaxe', async () => {
    const f = fixture(15, { 453: 3 }, [], [1265]);
    expect(await f.gather(9)).toBe(true);
    expect(f.bag).toEqual([440]);
    expect(f.reports).toEqual([[1265, 'carried', 1], [440, 'mine', 1]]);
});

test('withdrawing a bank pickaxe mines only the missing coal, even with partial stock', async () => {
    const f = fixture(30, { 440: 1, 453: 1, 1265: 1 });
    expect(await f.gather()).toBe(true);
    expect(f.bag).toEqual([1265, 453]);
    expect(f.events[0]).toBe('withdraw 1265');
    expect(f.reports).toEqual([[1265, 'bank', 1], [453, 'mine', 1]]);
});

test('an empty bank and bag use the level-two castle landing then return to mine on the surface', async () => {
    const f = fixture(30, {});
    expect(await f.gather()).toBe(true);
    expect(f.bag).toEqual([1265, 440, 453, 453]);
    expect(f.events).toEqual(['close', 'travel 3229,3223,2', 'pickup 1265',
        'travel 2904,3354,0', 'mine 440', 'travel 2910,3364,0', 'mine 453', 'mine 453']);
    expect(f.reports).toEqual([[1265, 'pickaxe-spawn', 1], [440, 'mine', 1], [453, 'mine', 2]]);
});

test('missing Mining level or unavailable mould preserves protected stock without travel', async () => {
    const f = fixture(29, { 440: 9, 453: 1, 2353: 1 }, [1265]);
    expect(await f.gather()).toBe(false);
    expect(await ensureFaladorSupplies(f.ctx, { target: 4, product: 'cannonballs', reason: 'missing-mould' })).toBe(false);
    expect(f.bag).toEqual([1265]);
    expect(f.events).toEqual([]);
    expect(f.reports).toEqual([]);
});

test('unavailable, depleted or dangerous Falador west iron redirects without losing the partial kit', async () => {
    for (const fault of ['unreachable', 'depleted', 'combat'] as const) {
        const f = fixture(30, { 453: 2 }, [1265], [], fault);
        expect(await f.gather()).toBe(true);
        expect(f.events).toEqual(['close', 'travel 2904,3354,0', 'travel 2970,3239,0', 'mine 440']);
        expect(f.bag).toEqual([1265, 440]);
    }
});
