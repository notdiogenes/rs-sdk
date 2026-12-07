import { expect, test } from 'bun:test';
import type { BotWorldState, InventoryItem, NearbyLoc } from '../sdk/types';
import { trainWoodcuttingAtGroves, workAtWoodcuttingGroves } from './tasks/woodcutting-training';
import { createArtisanTrainer } from './tasks/quests/artisan-training';
import type { QuestContext } from './tasks/quests/shared';
import { rankWoodcuttingGroves, woodcuttingTrees, type WoodcuttingMode } from './woodcutting-routes';

const origin = { x: 2725, z: 3493 };

test('Woodcutting ranks at least four distinct groves for other trees and considers bank proximity only in bank mode', () => {
    for (const tree of Object.keys(woodcuttingTrees) as (keyof typeof woodcuttingTrees)[]) {
        if (tree === 'yew') continue;
        const ranked = rankWoodcuttingGroves(tree, 'bank', origin);
        expect(new Set(ranked.map(site => site.grove.name)).size).toBeGreaterThanOrEqual(4);
    }
    expect(rankWoodcuttingGroves('maple', 'bank', { x: 2678, z: 3543 })[0]?.grove.name).toBe('Seers’ Village bank maples');
    expect(rankWoodcuttingGroves('maple', 'drop', { x: 2678, z: 3543 })[0]?.grove.name).toBe('Sinclair woods west');
});

test.each(['bank', 'drop'] as const)('Yew groves stay within Seers’ Village and Catherby in %s mode', mode => {
    expect(rankWoodcuttingGroves('yew', mode, { x: 3094, z: 3493 }).map(site => site.grove.name).sort())
        .toEqual(['Catherby west', 'Seers’ Village cemetery']);
});

function fixture(tree: 'magic' | 'yew', mode: WoodcuttingMode,
    { crowded = false, swingTicks = 1, cuts = 1, respawnTicks = 0, failedDispatches = 0, farSide = false,
        otherSpecies = false, fletchingLevel = 1, bankReceipt = 'immediate' }: {
        crowded?: boolean | number; swingTicks?: number; cuts?: number; respawnTicks?: number;
        failedDispatches?: number; farSide?: boolean; otherSpecies?: boolean;
        fletchingLevel?: number; bankReceipt?: 'immediate' | 'delayed' | 'missing';
    } = {}) {
    const settings = woodcuttingTrees[tree];
    const [first, second] = rankWoodcuttingGroves(tree, mode, origin);
    const player = {
        worldX: origin.x, worldZ: origin.z, level: 0, lifeId: 1, animId: -1,
    } as NonNullable<BotWorldState['player']>;
    const log = (slot: number) => ({ id: settings.log, name: settings.label + ' logs', count: 1, slot, optionsWithIndex: [] });
    const axe = { id: 1351, name: 'Bronze axe', count: 1, slot: 0, optionsWithIndex: [] };
    let inventory: InventoryItem[] = [axe, ...Array.from({ length: 26 }, (_, index) => log(index + 1))];
    const standing: NearbyLoc[] = [];
    const walks: [number, number, number][] = [];
    const chopped: [number, number, number][] = [];
    const deposits: number[] = [];
    const depositRequests: [number, number][] = [];
    const equipment: InventoryItem[] = [];
    let firstCut: number[] | undefined;
    let bankVisits = 0;
    const drops: number[] = [];
    let tick = 0;
    let gainAt = Infinity;
    let respawnAt = Infinity;
    let remainingFailures = failedDispatches;
    let gains = 0;
    let bankOpen = false;
    let waitsForBank = 0;
    const stock = new Map<number, number>();
    const pending = new Map<number, number>();
    const credit = (bank: Map<number, number>, id: number, amount: number) => bank.set(id, (bank.get(id) ?? 0) + amount);
    const bankItems = () => [...stock].map(([id, count]) => ({ id, count }));
    const state = {
        player, nearbyLocs: standing, get tick() { return tick; },
        get bank() { return { isOpen: bankOpen, items: bankItems() }; },
    };
    const result = { success: true };
    const locId = settings.locs[0];
    const ctx = {
        sdk: {
            getSkill: (skill: string) => skill === 'Fletching' ? { level: fletchingLevel }
                : { baseLevel: settings.level + Number(gains >= cuts), experience: gains },
            getState: () => state,
            getInventory: () => inventory,
            getEquipment: () => equipment,
            getDialog: () => null,
            sendUseItemOnItem: async () => ({ success: false, message: 'Tick action unavailable in fixture' }),
            getNearbyPlayers: () => {
                const playerIsChopping = crowded === true || typeof crowded === 'number' && tick < crowded;
                return playerIsChopping && player.worldX === first!.grove.x && player.worldZ === first!.grove.z
                    ? [{ x: standing[0]!.x + (otherSpecies ? -1 : 0), z: standing[0]!.z, animId: 867 }] : [];
            },
            scanNearbyLocs: async () => otherSpecies
                ? [...standing, { id: 1276, x: standing[0]!.x - 2, z: standing[0]!.z, distance: 1, reachable: true }]
                : [...standing],
            sendInteractLoc: async (x: number, z: number, id: number) => {
                if (remainingFailures > 0) {
                    remainingFailures--;
                    return { success: false, message: 'Temporary interaction failure' };
                }
                firstCut ??= inventory.map(item => item.id);
                chopped.push([x, z, id]);
                player.worldX = x + (farSide ? settings.size : 0);
                player.worldZ = z;
                player.animId = 879;
                gainAt = tick + swingTicks;
                return result;
            },
            waitForTicks: async (ticks: number) => {
                tick += ticks;
                if (tick >= respawnAt) {
                    standing[0]!.id = locId;
                    respawnAt = Infinity;
                }
                if (tick >= gainAt) {
                    inventory.push(log(inventory.length));
                    gains++;
                    gainAt = Infinity;
                    if (respawnTicks) {
                        standing[0]!.id = settings.stumps[0];
                        player.animId = -1;
                        respawnAt = tick + respawnTicks;
                    }
                }
            },
            isBankOpen: () => bankOpen,
            getBankItems: bankItems,
            waitForCondition: async (predicate: (next: typeof state) => boolean) => {
                waitsForBank++;
                for (const [id, count] of pending) credit(stock, id, count);
                pending.clear();
                if (predicate(state)) return state;
                throw new Error('Bank deposit was not observed');
            },
        },
        bot: {
            dismissBlockingUI: async () => {},
            travelTo: async ({ x, z, level }: { x: number; z: number; level: number }) => {
                Object.assign(player, { worldX: x, worldZ: z, level, animId: -1 });
                walks.push([x, z, level]);
                standing.splice(0, standing.length, { id: locId, x: x + 1, z, distance: 1, reachable: true } as NearbyLoc);
                return result;
            },
            openBank: async () => { bankVisits++; bankOpen = true; return result; },
            closeBank: async () => { bankOpen = false; },
            depositItem: async (item: InventoryItem, amount: number) => {
                expect(bankOpen).toBe(true);
                depositRequests.push([item.id, amount]);
                const items = inventory.filter(entry => entry.id === item.id);
                const removed = amount === -1 ? items : items.slice(0, amount);
                deposits.push(...removed.map(entry => entry.id));
                if (bankReceipt !== 'missing') credit(bankReceipt === 'delayed' ? pending : stock, item.id, removed.length);
                inventory = inventory.filter(entry => !removed.includes(entry));
                return result;
            },
            dropItem: async (item: InventoryItem) => {
                drops.push(...inventory.filter(entry => entry.id === item.id).map(entry => entry.id));
                inventory = inventory.filter(entry => entry.id !== item.id);
                return result;
            },
        },
    } as unknown as QuestContext;
    return {
        first: first!, second: second!, ctx, walks, chopped, deposits, depositRequests, drops, axe, equipment,
        firstCut: () => firstCut, bankVisits: () => bankVisits, tick: () => tick,
        stock, waitsForBank: () => waitsForBank,
        setBackpack: (ids: number[]) => { inventory = ids.map((id, slot) => ({ ...log(slot), id })); },
    };
}

test('Woodcutting skips a crowded grove, banks the full log load, and returns to the fallback', async () => {
    const run = fixture('yew', 'bank', { crowded: true, cuts: 2 });
    await trainWoodcuttingAtGroves(run.ctx, { tree: 'yew', mode: 'bank' }, 61, async () => {});

    const { grove: first } = run.first;
    const { grove: fallback, bank } = run.second;
    expect(run.walks).toEqual([
        [first.x, first.z, 0], [fallback.x, fallback.z, 0],
        [bank.x, bank.z, bank.stairs ? 1 : 0], [fallback.x, fallback.z, 0],
    ]);
    expect(run.chopped).toEqual(Array(2).fill([fallback.x + 1, fallback.z, 1309]));
    expect(run.deposits).toEqual(Array(27).fill(1515));
    expect(run.depositRequests).toEqual([[1515, -1]]);
    expect(run.tick()).toBeGreaterThanOrEqual(15);
    expect(run.drops).toEqual([]);
    expect(run.ctx.sdk.getInventory()).toContain(run.axe);
});

test('Woodcutting drop mode keeps its axe and lets active magic chopping continue through long rolls', async () => {
    const run = fixture('magic', 'drop', { swingTicks: 32, cuts: 2 });
    await trainWoodcuttingAtGroves(run.ctx, { tree: 'magic', mode: 'drop' }, 76, async () => {});

    expect(run.walks).toHaveLength(1);
    expect(run.chopped.map(([, , id]) => id)).toEqual([1306, 1306]);
    expect(run.deposits).toEqual([]);
    expect(run.drops).toEqual(Array(27).fill(1513));
    expect(run.ctx.sdk.getInventory()).toContain(run.axe);
});

test('a Fletching log harvest advances past a crowded grove and returns a full load to the caller', async () => {
    const run = fixture('yew', 'bank', { crowded: true });
    const site = await workAtWoodcuttingGroves(run.ctx, 'yew', 'bank',
        () => run.ctx.sdk.getInventory().length === 28, async () => {});

    expect(site).toEqual(run.second);
    expect(run.ctx.sdk.getInventory().filter(item => item.id === 1515)).toHaveLength(27);
    expect(run.deposits).toEqual([]);
    expect(run.drops).toEqual([]);
});

test('Woodcutting waits at a quiet grove for a confirmed stump to respawn', async () => {
    const run = fixture('yew', 'drop', { cuts: 2, respawnTicks: 45 });
    await trainWoodcuttingAtGroves(run.ctx, { tree: 'yew', mode: 'drop' }, 61, async () => {});

    expect(run.walks).toEqual([[run.first.grove.x, run.first.grove.z, 0]]);
    expect(run.chopped).toEqual(Array(2).fill([run.first.grove.x + 1, run.first.grove.z, 1309]));
    expect(run.tick()).toBeGreaterThanOrEqual(45);
});

test('Woodcutting retries a temporary failure on a standing tree before switching groves', async () => {
    const run = fixture('yew', 'bank', { failedDispatches: 1 });
    await trainWoodcuttingAtGroves(run.ctx, { tree: 'yew', mode: 'bank' }, 61, async () => {});

    expect(run.walks).toEqual([[run.first.grove.x, run.first.grove.z, 0]]);
    expect(run.chopped).toEqual([[run.first.grove.x + 1, run.first.grove.z, 1309]]);
});

test('Woodcutting stays when brief competition clears before the switch window', async () => {
    const run = fixture('yew', 'bank', { crowded: 9 });
    await trainWoodcuttingAtGroves(run.ctx, { tree: 'yew', mode: 'bank' }, 61, async () => {});

    expect(run.walks).toEqual([[run.first.grove.x, run.first.grove.z, 0]]);
    expect(run.tick()).toBeGreaterThanOrEqual(9);
});

test('Woodcutting keeps the selected grove when a nearby player chops a different species', async () => {
    const run = fixture('yew', 'bank', { crowded: true, otherSpecies: true });
    await trainWoodcuttingAtGroves(run.ctx, { tree: 'yew', mode: 'bank' }, 61, async () => {});

    expect(run.walks).toEqual([[run.first.grove.x, run.first.grove.z, 0]]);
    expect(run.chopped).toEqual([[run.first.grove.x + 1, run.first.grove.z, 1309]]);
});

test('Woodcutting observes active swings from the far side of a large tree', async () => {
    const run = fixture('yew', 'bank', { farSide: true, swingTicks: 32 });
    await trainWoodcuttingAtGroves(run.ctx, { tree: 'yew', mode: 'bank' }, 61, async () => {});

    expect(run.walks).toEqual([[run.first.grove.x, run.first.grove.z, 0]]);
    expect(run.chopped).toHaveLength(1);
});

test('Woodcutting switches after a standing tree repeatedly fails interaction', async () => {
    const run = fixture('yew', 'bank', { failedDispatches: 3 });
    await trainWoodcuttingAtGroves(run.ctx, { tree: 'yew', mode: 'bank' }, 61, async () => {});

    expect(run.walks).toEqual([
        [run.first.grove.x, run.first.grove.z, 0],
        [run.second.grove.x, run.second.grove.z, 0],
    ]);
    expect(run.chopped).toEqual([[run.second.grove.x + 1, run.second.grove.z, 1309]]);
});

test.each(['bank', 'drop'] as const)('Woodcutting uses its equipped axe and banks startup surplus in %s mode', async mode => {
    const run = fixture('yew', mode);
    run.equipment.push({ ...run.axe, id: 1359 });
    run.setBackpack([1351, 946, 1515, 1515, 995]);
    await createArtisanTrainer(run.ctx).trainWoodcutting(61, { tree: 'yew', mode });

    expect(run.firstCut()).toEqual([]);
    expect(run.depositRequests).toEqual([[1351, -1], [946, -1], [1515, -1], [995, -1]]);
    expect(run.bankVisits()).toBe(1);
    expect(run.drops).toEqual([]);
});

test('a ready Woodcutting loadout skips the bank', async () => {
    const run = fixture('yew', 'bank');
    run.setBackpack([1351]);
    await createArtisanTrainer(run.ctx).trainWoodcutting(61, { tree: 'yew', mode: 'bank' });

    expect(run.firstCut()).toEqual([1351]);
    expect(run.bankVisits()).toBe(0);
});

test('Woodcutting preserves only the enabled tick setup and deposits surplus by quantity', async () => {
    const run = fixture('yew', 'drop');
    run.setBackpack([1351, 946, 946, 1511, 1511, 1511, 1511, 1515, 1515]);
    await createArtisanTrainer(run.ctx).trainWoodcutting(61, { tree: 'yew', mode: 'drop', tickManipulation: true });

    expect(run.firstCut()).toEqual([1351, 946, 1511, 1511]);
    expect(run.depositRequests).toEqual([[946, 1], [1511, 2], [1515, -1]]);
    expect(run.drops).toEqual([]);
});

test('a saved bank total already met finishes before preparing tools or chopping', async () => {
    const run = fixture('yew', 'bank');
    run.stock.set(1515, 250);
    run.setBackpack([1517]);

    await createArtisanTrainer(run.ctx).trainWoodcutting(Infinity, { tree: 'yew', mode: 'bank', tickManipulation: true }, 250);

    expect(run.bankVisits()).toBe(1);
    expect(run.ctx.sdk.isBankOpen()).toBe(false);
    expect(run.chopped).toEqual([]);
    expect(run.depositRequests).toEqual([]);
});

test('Woodcutting credits existing stock and verifies the final partial load before finishing', async () => {
    const run = fixture('yew', 'bank', { bankReceipt: 'delayed' });
    run.stock.set(1515, 248);
    run.stock.set(1517, 350);
    run.setBackpack([1351]);

    await createArtisanTrainer(run.ctx).trainWoodcutting(Infinity, { tree: 'yew', mode: 'bank' }, 250);

    const { bank, grove } = run.first;
    expect(run.walks).toEqual([[bank.x, bank.z, 0], [grove.x, grove.z, 0], [bank.x, bank.z, 0]]);
    expect(run.chopped).toHaveLength(2);
    expect(run.depositRequests).toEqual([[1515, -1]]);
    expect(run.stock.get(1515)).toBe(250);
    expect(run.waitsForBank()).toBe(1);
});

test('the final Woodcutting deposit excludes the two carried tick manipulation logs', async () => {
    const run = fixture('yew', 'bank', { fletchingLevel: 65 });
    run.stock.set(1515, 249);
    run.setBackpack([1351, 946, 1515, 1515]);

    await createArtisanTrainer(run.ctx).trainWoodcutting(Infinity, { tree: 'yew', mode: 'bank', tickManipulation: true }, 250);

    expect(run.chopped).toHaveLength(1);
    expect(run.depositRequests).toEqual([[1515, 1]]);
    expect(run.ctx.sdk.getInventory().filter(item => item.id === 1515)).toHaveLength(2);
    expect(run.stock.get(1515)).toBe(250);
});

test('an inventory decrease alone cannot verify completion of a Woodcutting bank target', async () => {
    const run = fixture('yew', 'bank', { bankReceipt: 'missing' });
    run.stock.set(1515, 249);
    run.setBackpack([1351]);

    await expect(createArtisanTrainer(run.ctx).trainWoodcutting(Infinity, { tree: 'yew', mode: 'bank' }, 250))
        .rejects.toThrow('Woodcutting unload: Could not verify 250 yew logs in the bank after depositing.');
    expect(run.chopped).toHaveLength(1);
    expect(run.stock.get(1515)).toBe(249);
    expect(run.ctx.sdk.isBankOpen()).toBe(false);
});
