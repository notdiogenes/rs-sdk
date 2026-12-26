import { expect, test } from 'bun:test';
import { carriedWeightGrams, itemWeightGrams } from '../../../sdk/item-weight';
import type { InventoryItem } from '../../../sdk/types';
import { ikovBridgeWeight, lightenForBridge, prepareIkovRangedLoadout } from './temple-of-ikov-supplies';
import type { QuestContext } from './shared';

const names: Record<number, string> = { 86: 'Lucien pendant', 89: 'Boots of lightness', 78: 'Ice arrows', 225: 'Limpwurt root',
    385: 'Shark', 855: 'Yew longbow', 857: 'Yew shortbow', 864: 'Bronze knife', 1381: 'Staff of air' };
function setup(ids: number[], worn = [89], override?: number) {
    const newItem = (id: number, slot: number): InventoryItem => ({ id, slot, count: id === 864 ? 200 : 1, name: names[id] ?? String(id), optionsWithIndex: [] });
    const inventory = ids.map(newItem), equipment = worn.map(newItem);
    let bank = false, visits = 0;
    const deposits = new Map<number, number>();
    const player = { level: 0, hp: 99, maxHp: 99, lifeId: 1, isDead: false, combat: { inCombat: false }, worldX: 3185, worldZ: 3436 };
    const weight = () => carriedWeightGrams(inventory, equipment)!;
    const ok = { success: true, message: 'ok' };
    const ctx = {
        sdk: { getState: () => ({ inGame: true, inventory, equipment, skills: [], player: { ...player, runWeight: override ?? Math.trunc(weight() / 1000) } }),
            getInventory: () => inventory, getEquipment: () => equipment, getStateAge: () => 0,
            getSkill: () => ({ level: 99, baseLevel: 99 }), isBankOpen: () => bank, waitForTicks: async () => {} },
        bot: { openBank: async () => { visits++; bank = true; return ok; }, closeBank: async () => { bank = false; return ok; },
            depositItem: async (item: InventoryItem, amount: number) => {
                expect(bank).toBe(true);
                let remaining = amount === -1 ? Infinity : amount;
                for (const row of inventory.filter(row => row.id === item.id)) {
                    const n = Math.min(row.count, remaining);
                    remaining -= n; row.count -= n;
                    deposits.set(row.id, (deposits.get(row.id) ?? 0) + n);
                    if (!row.count) inventory.splice(inventory.indexOf(row), 1);
                }
                return ok;
            },
            unequipItem: async (item: InventoryItem) => {
                expect(bank).toBe(false); equipment.splice(equipment.indexOf(item), 1); inventory.push(item); return ok;
            } },
    } as unknown as QuestContext;
    return { ctx, player, inventory, equipment, deposits, weight, visits: () => visits, bank: () => bank };
}

test('Wayfarer displayed zero with three meals: a genuinely negative bridge kit needs no bank trip', async () => {
    const f = setup([855, 86, ...Array(3).fill(385), ...Array(20).fill(225)]);
    expect(f.weight()).toBe(-621);
    expect(ikovBridgeWeight(f.ctx, true)).toMatchObject({ reportedKg: -0, grams: -621, ready: true });
    await lightenForBridge(f.ctx);
    expect(f.visits()).toBe(0);
});

test('overweight three-meal kit banks spare combat equipment, preserves usable weapon, ammo and reserves return weight', async () => {
    const f = setup([855, 857, 86, 78, 864, ...Array(3).fill(385), ...Array(20).fill(225)], [89, 1381]);
    expect(f.weight()).toBeGreaterThanOrEqual(0);
    await lightenForBridge(f.ctx);
    expect(f.deposits.get(855)).toBe(1);
    expect(f.deposits.get(1381)).toBe(1);
    expect(f.inventory.some(item => item.id === 857)).toBe(true);
    expect(f.inventory.find(item => item.id === 864)?.count).toBe(200);
    expect(f.inventory.length).toBeLessThan(28);
    expect(f.weight() + itemWeightGrams(83)!).toBeLessThan(0);
    expect(f.bank()).toBe(false);
    expect(ikovBridgeWeight(f.ctx, true).ready).toBe(true);
});

test('no fixed three-food floor: bow plus heavy gear and meals are trimmed to a valid bridge budget', async () => {
    const f = setup([855, 86, 84, ...Array(3).fill(385)], [89]);
    await lightenForBridge(f.ctx);
    expect(f.inventory.filter(item => item.id === 385).length).toBeLessThan(3);
    expect(f.inventory.some(item => item.id === 84)).toBe(true);
    expect(ikovBridgeWeight(f.ctx, true).ready).toBe(true);
});

test('zero packet plus inconsistent precise projection is not proof of safe crossing', () => {
    const f = setup([86], [89], 0);
    expect(ikovBridgeWeight(f.ctx, true).ready).toBe(false);
});

test('duplicate copies of the selected bow do not consume the bridge weight budget', async () => {
    const f = setup([857, 857, 857, 86, 385]);
    await lightenForBridge(f.ctx);
    expect(f.inventory.filter(item => item.id === 857)).toHaveLength(1);
    expect(f.deposits.get(857)).toBe(2);
    expect(ikovBridgeWeight(f.ctx, true).ready).toBe(true);
});

test('a slightly negative outbound load must also accommodate the lever on the return', async () => {
    const f = setup([855, 86, ...Array(4).fill(385), ...Array(14).fill(225)]);
    expect(f.weight()).toBe(-13);
    expect(ikovBridgeWeight(f.ctx).ready).toBe(true);
    expect(ikovBridgeWeight(f.ctx, true).ready).toBe(false);
    await lightenForBridge(f.ctx);
    expect(f.deposits.get(225)).toBeGreaterThan(0);
    expect(ikovBridgeWeight(f.ctx, true).ready).toBe(true);
});

// Seed 216, tick 4252: Ranged 40 reached but combat remained set near the chickens.
function afterTraining() {
    const run = setup([995, 2347, 1265, 864], [864]);
    Object.assign(run.player, { worldX: 3229, worldZ: 3298, combat: { inCombat: true } });
    run.inventory[0]!.count = 14;
    run.inventory[3]!.count = 15;
    run.equipment[0]!.count = 62;
    run.ctx.bot.dismissBlockingUI = async () => {};
    return run;
}

test('post-training Ikov retries a blocked retreat before banking tools and retaining 77 knives', async () => {
    const run = afterTraining();
    const routes: number[] = [];
    run.ctx.bot.travelTo = async destination => {
        routes.push(destination.x);
        if (routes.length === 1) throw new Error('Unreachable');
        run.player.combat.inCombat = false;
        return { success: true, message: 'Arrived' };
    };
    await prepareIkovRangedLoadout(run.ctx, false);
    expect(routes).toHaveLength(2);
    expect(routes[0]).not.toBe(routes[1]);
    expect(run.visits()).toBe(1);
    expect(run.bank()).toBe(false);
    expect([...run.deposits.keys()]).toEqual([2347, 1265]);
    expect(run.inventory.map(i => [i.id, i.count])).toEqual([[995, 14], [864, 15]]);
    expect(run.equipment[0]?.count).toBe(62);
});

test('two retreats with persistent combat leave all supplies untouched', async () => {
    const run = afterTraining();
    let trips = 0, waits = 0;
    run.ctx.bot.travelTo = async () => { trips++; return { success: true, message: 'Arrived' }; };
    run.ctx.sdk.waitForCondition = async () => { waits++; throw new Error('waitForCondition timed out'); };
    await expect(prepareIkovRangedLoadout(run.ctx, false)).rejects.toThrow('Still in combat');
    expect([trips, waits, run.visits(), run.deposits.size]).toEqual([2, 2, 0, 0]);
});

for (const change of ['death', 'life', 'stale', 'unknown']) {
    test('Ikov rejects ' + change + ' state during retreat before opening the bank', async () => {
        const run = afterTraining();
        run.ctx.bot.travelTo = async () => {
            run.player.combat.inCombat = false;
            if (change === 'death') run.player.isDead = true;
            if (change === 'life') run.player.lifeId++;
            if (change === 'stale') run.ctx.sdk.getStateAge = () => 11_000;
            if (change === 'unknown') Reflect.deleteProperty(run.player, 'combat');
            return { success: true, message: 'Arrived' };
        };
        await expect(prepareIkovRangedLoadout(run.ctx, false)).rejects.toThrow('fresh state');
        expect(run.visits()).toBe(0);
    });
}

test('Ikov propagates observation errors other than expected combat expiry', async () => {
    const run = afterTraining();
    run.ctx.bot.travelTo = async () => ({ success: true, message: 'Arrived' });
    run.ctx.sdk.waitForCondition = async () => { throw new Error('Disconnected'); };
    await expect(prepareIkovRangedLoadout(run.ctx, false)).rejects.toThrow('Disconnected');
    expect(run.visits()).toBe(0);
});

test('Ikov can prepare a clear kit without retreat or bank access', async () => {
    const run = setup([86, 864], [864]);
    await prepareIkovRangedLoadout(run.ctx, false);
    expect(run.visits()).toBe(0);
    expect(run.inventory.map(item => item.id)).toEqual([86, 864]);
});
