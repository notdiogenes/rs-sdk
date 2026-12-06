import { expect, test } from 'bun:test';
import type { BotWorldState, InventoryItem, NearbyLoc } from '../sdk/types';
import { trainWoodcuttingAtGroves, workAtWoodcuttingGroves } from './tasks/woodcutting-training';
import type { QuestContext } from './tasks/quests/shared';
import { rankWoodcuttingGroves, woodcuttingTrees, type WoodcuttingMode } from './woodcutting-routes';

const origin = { x: 2725, z: 3493 };

test('Woodcutting ranks at least four distinct groves per tree and considers bank proximity only in bank mode', () => {
    for (const tree of Object.keys(woodcuttingTrees) as (keyof typeof woodcuttingTrees)[]) {
        const ranked = rankWoodcuttingGroves(tree, 'bank', origin);
        expect(new Set(ranked.map(site => site.grove.name)).size).toBeGreaterThanOrEqual(4);
    }
    expect(rankWoodcuttingGroves('maple', 'bank', { x: 2678, z: 3543 })[0]?.grove.name).toBe('Seers’ Village bank maples');
    expect(rankWoodcuttingGroves('maple', 'drop', { x: 2678, z: 3543 })[0]?.grove.name).toBe('Sinclair woods west');
});

function fixture(tree: 'magic' | 'yew', mode: WoodcuttingMode, { crowded = false, swingTicks = 1, cuts = 1 } = {}) {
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
    const drops: number[] = [];
    let tick = 0;
    let gainAt = Infinity;
    let gains = 0;
    let bankOpen = false;
    const state = { player, nearbyLocs: standing, get tick() { return tick; } };
    const result = { success: true };
    const locId = settings.locs[0];
    const ctx = {
        sdk: {
            getSkill: () => ({ baseLevel: settings.level + Number(gains >= cuts), experience: gains }),
            getState: () => state,
            getInventory: () => inventory,
            getNearbyPlayers: () => crowded && player.worldX === first!.grove.x && player.worldZ === first!.grove.z
                ? [{ x: standing[0]!.x, z: standing[0]!.z, animId: 867 }] : [],
            scanNearbyLocs: async () => [
                ...standing, { id: 1276, x: player.worldX, z: player.worldZ, distance: 0, reachable: true },
            ],
            sendInteractLoc: async (x: number, z: number, id: number) => {
                chopped.push([x, z, id]);
                player.worldX = x;
                player.worldZ = z;
                player.animId = 879;
                gainAt = tick + swingTicks;
                return result;
            },
            waitForTicks: async (ticks: number) => {
                tick += ticks;
                if (tick >= gainAt) {
                    inventory.push(log(inventory.length));
                    gains++;
                    gainAt = Infinity;
                }
            },
            isBankOpen: () => bankOpen,
        },
        bot: {
            dismissBlockingUI: async () => {},
            travelTo: async ({ x, z, level }: { x: number; z: number; level: number }) => {
                Object.assign(player, { worldX: x, worldZ: z, level, animId: -1 });
                walks.push([x, z, level]);
                standing.splice(0, standing.length, { id: locId, x: x + 1, z, distance: 1, reachable: true } as NearbyLoc);
                return result;
            },
            openBank: async () => { bankOpen = true; return result; },
            closeBank: async () => { bankOpen = false; },
            depositItem: async (item: InventoryItem) => {
                expect(bankOpen).toBe(true);
                deposits.push(...inventory.filter(entry => entry.id === item.id).map(entry => entry.id));
                inventory = inventory.filter(entry => entry.id !== item.id);
                return result;
            },
            dropItem: async (item: InventoryItem) => {
                drops.push(...inventory.filter(entry => entry.id === item.id).map(entry => entry.id));
                inventory = inventory.filter(entry => entry.id !== item.id);
                return result;
            },
        },
    } as unknown as QuestContext;
    return { first: first!, second: second!, ctx, walks, chopped, deposits, drops, axe };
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
