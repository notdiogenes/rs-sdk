import { expect, test } from 'bun:test';
import type { ScriptContext } from '../../sdk/runner';
import { executionContext } from '../../sdk/execution-context';
import { ensureBronzeBar, ensureMiningPickaxe } from './supply-requirements';

const bronze = 2349;
const copper = 436;
const tin = 438;
const pickaxe = 1265;

function fixture(initial: readonly [number, number][], bank: readonly [number, number][] = []) {
    const items = new Map(initial);
    const stock = new Map(bank);
    const actions: string[] = [];
    const player = { worldX: 3222, worldZ: 3222, level: 0, combatLevel: 30, hp: 20, maxHp: 20,
        lifeId: 1, isDead: false, combat: { inCombat: false } };
    const inventory = () => [...items].filter(([, count]) => count > 0).map(([id, count]) => ({ id, count, name: '' }));
    let tick = 1;
    let failedSmelts = 0;
    let drop: number | undefined;
    const state = () => ({ inGame: true, tick, player, inventory: inventory(), equipment: [],
        skills: [{ name: 'Mining', level: 1 }], shop: { shopItems: [] } });
    const success = { success: true, message: 'Applied' };
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 0, getInventory: inventory,
            countInventoryItems: () => 0,
            getNearbyNpcs: () => [],
            waitForTicks: async (ticks: number) => { tick += ticks; },
            waitForCondition: async (predicate: (value: ReturnType<typeof state>) => boolean) => {
                if (predicate(state())) return state();
                throw new Error('waitForCondition timed out');
            },
            scanNearbyLocs: async () => [{ id: 2781, x: player.worldX, z: player.worldZ }],
            scanGroundItems: async () => drop === undefined ? [] : [{ id: drop, name: 'Bronze bar' }],
        },
        bot: {
            travelTo: async (tile: { x: number; z: number; level: number }) => {
                Object.assign(player, { worldX: tile.x, worldZ: tile.z, level: tile.level });
                actions.push(`travel ${tile.x},${tile.z}`);
                return success;
            },
            walkTo: async (x: number, z: number) => {
                Object.assign(player, { worldX: x, worldZ: z });
                actions.push(`walk ${x},${z}`);
                return success;
            },
            useItemOnLoc: async () => {
                actions.push('smelt');
                items.set(copper, items.get(copper)! - 1);
                items.set(tin, items.get(tin)! - 1);
                if (failedSmelts > 0) {
                    failedSmelts--;
                    return { success: false, message: 'Consumed the materials' };
                }
                items.set(bronze, 1);
                return success;
            },
            pickupItem: async (item: { id: number }) => {
                actions.push(`pickup ${item.id}`);
                items.set(item.id, 1);
                drop = undefined;
                return success;
            },
        },
    } as unknown as ScriptContext;
    const options = { withdraw: async (requests: readonly { id: number; count: number }[]) => {
        for (const { id, count } of requests) {
            const amount = Math.min(count - (items.get(id) ?? 0), stock.get(id) ?? 0);
            actions.push(`bank ${id}: ${amount}`);
            if (amount > 0) {
                items.set(id, (items.get(id) ?? 0) + amount);
                stock.set(id, stock.get(id)! - amount);
            }
        }
    } };
    return { ctx, options, actions, items, failNextSmelt: () => { failedSmelts++; },
        setDrop: (id: number) => { drop = id; } };
}

test('an exact carried bronze bar satisfies the requirement without actions', async () => {
    const f = fixture([[bronze, 1]]);
    await ensureBronzeBar(f.ctx, f.options);
    expect(f.actions).toEqual([]);
});

test('takes a banked bar without acquiring its prerequisites', async () => {
    const f = fixture([], [[bronze, 1]]);
    await ensureBronzeBar(f.ctx, f.options);
    expect(f.actions).toEqual([`bank ${bronze}: 1`]);
});

test('re-evaluates lost ingredients after a failed smelt and recovers from the bank', async () => {
    const f = fixture([[copper, 1], [tin, 1]], [[copper, 1], [tin, 1]]);
    f.failNextSmelt();
    await ensureBronzeBar(f.ctx, f.options);
    expect(f.items.get(bronze)).toBe(1);
    expect(f.actions.filter(action => action === 'smelt')).toHaveLength(2);
    expect(f.actions).toContain(`bank ${copper}: 1`);
    expect(f.actions).toContain(`bank ${tin}: 1`);
});

test('picks up a direct dwarf bar after the copper locations are depleted', async () => {
    const f = fixture([[tin, 1], [pickaxe, 1]]);
    f.setDrop(bronze);
    await ensureBronzeBar(f.ctx, f.options);
    expect(f.items.get(bronze)).toBe(1);
    expect(f.actions).toContain(`pickup ${bronze}`);
    expect(f.actions).not.toContain('smelt');
    expect(f.actions.at(-1)).toBe(`pickup ${bronze}`);
});

test('accepts an eligible pickaxe and propagates parent cancellation before doing work', async () => {
    const f = fixture([[pickaxe, 1]]);
    expect(await ensureMiningPickaxe(f.ctx, { withdraw: false })).toBe(pickaxe);
    const controller = new AbortController();
    controller.abort(new Error('Task stopped'));
    await expect(executionContext.run({ signal: controller.signal }, () => ensureBronzeBar(f.ctx, f.options)))
        .rejects.toThrow('Task stopped');
    expect(f.actions).toEqual([]);
});
