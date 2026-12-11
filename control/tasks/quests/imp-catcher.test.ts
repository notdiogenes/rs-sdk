import { expect, spyOn, test } from 'bun:test';
import type { BotWorldState, NearbyNpc } from '../../../sdk/types';
import { collectBeads } from './imp-catcher';
import type { QuestContext } from './shared';

type Tile = { x: number; z: number };

function huntFixture({ defeatCount = 1, defeatDelay = 0, idleDelay = 7 * 400, diesOnApproach = false,
    findImps, canTravel }: {
    defeatCount?: number; defeatDelay?: number; idleDelay?: number; diesOnApproach?: boolean;
    findImps?: (tile: Tile, visits: readonly Tile[]) => boolean;
    canTravel?: (tile: Tile, visits: readonly Tile[]) => boolean;
} = {}) {
    const unreachable = { id: 708, index: 1, name: 'Imp', x: 2996, z: 3340, hp: 8, distance: 1 } as NearbyNpc;
    const available = { id: 708, index: 2, name: 'Imp', x: 2997, z: 3341, hp: 8, distance: 2 } as NearbyNpc;
    const state = {
        tick: 1, player: { lifeId: 1, hp: 20, maxHp: 20, isDead: false, combat: { inCombat: false } },
        nearbyNpcs: findImps ? [] : [unreachable, available], combatEvents: [],
    } as unknown as BotWorldState;
    const inventory: { id: number; name?: string; count?: number }[] = [1470, 1472, 1476].map(id => ({ id }));
    const listeners = new Set<(updated: BotWorldState) => void>();
    const attacks: number[] = [];
    const visits: Tile[] = [];
    const waits: number[] = [];
    let now = 0;
    let defeats = 0;
    const clock = spyOn(Date, 'now').mockImplementation(() => now);
    const ctx = {
        sdk: {
            getInventory: () => inventory,
            findEquipmentItem: () => ({ name: 'Bronze sword' }),
            findInventoryItem: () => undefined,
            scanGroundItems: async () => defeats >= defeatCount ? [{ id: 1474, name: 'Black bead' }] : [],
            getNearbyNpcs: () => state.nearbyNpcs,
            getState: () => state,
            waitForTicks: async (ticks: number) => {
                waits.push(ticks);
                state.tick += ticks;
                now += ticks === 3 ? defeatDelay : ticks === 7 ? idleDelay : ticks * 400;
                available.hp = 8;
            },
            onStateUpdate: (observe: (updated: BotWorldState) => void) => {
                listeners.add(observe);
                return () => listeners.delete(observe);
            },
        },
        bot: {
            travelTo: async ({ x, z }: Tile) => {
                const tile = { x, z };
                visits.push(tile);
                if (visits.length > 60) throw new Error('Fixture did not reach the next populated area.');
                if (canTravel && !canTravel(tile, visits)) return { success: false, message: 'No path to the waypoint' };
                if (findImps) state.nearbyNpcs = findImps(tile, visits) ? [available] : [];
                return { success: true };
            },
            pickupItem: async (item: { id: number }) => { inventory.push(item); },
            attack: async (npc: NearbyNpc) => {
                attacks.push(npc.index);
                if (npc.index === unreachable.index) {
                    if (diesOnApproach) state.player!.isDead = true;
                    return { success: false, message: 'Cannot reach Imp: Stuck at (2996, 3340): the same route made no lasting progress.' };
                }
                defeats++;
                state.tick++;
                state.combatEvents = [{ type: 'damage_dealt', tick: state.tick, sourceType: 'player', sourceIndex: 0,
                    targetType: 'npc', targetIndex: available.index, damage: 8 }];
                available.hp = 0;
                for (const observe of listeners) observe(state);
                return { success: true };
            },
        },
    } as unknown as QuestContext;
    return { ctx, attacks, visits, waits, inventory, elapsed: () => now, close: () => clock.mockRestore() };
}

test('skips the unreachable imp and gathers the missing bead from another target', async () => {
    const run = huntFixture();
    try {
        await collectBeads(run.ctx);
        expect(run.attacks).toEqual([1, 2]);
    } finally {
        run.close();
    }
});

test.each([['from the bank', true], ['from Bob after an empty bank visit', false]] as const)('equips a bronze axe %s', async (_source, banked) => {
    const run = huntFixture();
    const { sdk, bot } = run.ctx;
    const axe = { id: 1351, name: 'Bronze axe', count: 1 };
    const stock = { ...axe, buyPrice: 16 };
    const openShops: string[] = [];
    const equipped: number[] = [];
    const current = sdk.getState()!;
    const shop = { isOpen: false, shopItems: [stock] };
    let bankOpen = false;
    const coins = { id: 995, name: 'Coins', count: 16 };
    run.inventory.push(coins);
    Object.assign(current, { inGame: true, inventory: run.inventory, shop });
    Object.assign(sdk, {
        findEquipmentItem: () => undefined,
        findInventoryItem: (pattern: RegExp) => current.inventory.find(item => pattern.test(item.name ?? '')),
        getSkill: () => ({ baseLevel: 1 }), getStateAge: () => 0, isBankOpen: () => bankOpen,
        getBankItems: () => banked ? [axe] : [],
    });
    Object.assign(bot, {
        openBank: async () => { bankOpen = true; return { success: true }; },
        closeBank: async () => { bankOpen = false; return { success: true }; },
        withdrawItem: async () => { run.inventory.push(axe); return { success: true }; },
        openShop: async (npc: RegExp) => { openShops.push(npc.source); shop.isOpen = true; return { success: true }; },
        closeShop: async () => { shop.isOpen = false; return { success: true }; },
        buyFromShop: async () => { run.inventory.push(axe); coins.count -= stock.buyPrice; return { success: true, message: 'Bought Bronze axe' }; },
        equipItem: async (item: typeof axe) => { equipped.push(item.id); return { success: true }; },
    });
    try {
        await collectBeads(run.ctx);
        expect(equipped).toEqual([axe.id]);
        expect(openShops).toEqual(banked ? [] : ['^bob$']);
        expect(run.inventory.map(item => item.id)).toContain(1474);
    } finally {
        run.close();
    }
});

test('continues past 45 minutes when observed defeats keep the hunt active', async () => {
    const run = huntFixture({ defeatCount: 12, defeatDelay: 4 * 60_000 });
    try {
        await collectBeads(run.ctx);
        expect(run.elapsed()).toBeGreaterThan(45 * 60_000);
    } finally {
        run.close();
    }
});

test('leaves an inactive area after five minutes and collects the missing bead elsewhere', async () => {
    const run = huntFixture({ idleDelay: 60_000, findImps: tile => tile.x === 2949 && tile.z === 3350 });
    try {
        await collectBeads(run.ctx);
        expect(run.visits).toEqual([{ x: 3011, z: 3310 }, { x: 3010, z: 3326 }, { x: 2949, z: 3350 }]);
        expect(run.elapsed()).toBeGreaterThanOrEqual(5 * 60_000);
        expect(run.inventory.map(item => item.id)).toContain(1474);
    } finally {
        run.close();
    }
});

test('tries other entry points and retries the circuit after all routes are blocked', async () => {
    const run = huntFixture({
        canTravel: (_tile, visits) => visits.length > 10,
        findImps: tile => tile.x === 3010 && tile.z === 3326,
    });
    try {
        await collectBeads(run.ctx);
        expect(run.waits).toContain(75);
        expect(run.visits).toHaveLength(11);
        expect(run.visits.at(-1)).toEqual({ x: 3010, z: 3326 });
        expect(run.inventory.map(item => item.id)).toContain(1474);
    } finally {
        run.close();
    }
});

test('stops after a death on approach', async () => {
    const run = huntFixture({ diesOnApproach: true });
    try {
        await expect(collectBeads(run.ctx)).rejects.toThrow('Cannot reach Imp: Stuck at (2996, 3340)');
        expect(run.attacks).toEqual([1]);
    } finally {
        run.close();
    }
});
