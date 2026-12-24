import { expect, test } from 'bun:test';
import { carriedWeightGrams, itemWeightGrams } from '../../../sdk/item-weight';
import type { InventoryItem } from '../../../sdk/types';
import { ikovBridgeWeight, lightenForBridge } from './temple-of-ikov-supplies';
import type { QuestContext } from './shared';

const names: Record<number, string> = { 86: 'Lucien pendant', 89: 'Boots of lightness', 78: 'Ice arrows', 225: 'Limpwurt root',
    385: 'Shark', 855: 'Yew longbow', 857: 'Yew shortbow', 864: 'Bronze knife', 1381: 'Staff of air' };
function setup(ids: number[], worn = [89], override?: number) {
    const newItem = (id: number, slot: number): InventoryItem => ({ id, slot, count: id === 864 ? 200 : 1, name: names[id] ?? String(id), optionsWithIndex: [] });
    const inventory = ids.map(newItem), equipment = worn.map(newItem);
    let bank = false, visits = 0;
    const deposits = new Map<number, number>();
    const player = { hp: 99, maxHp: 99, lifeId: 1, isDead: false, combat: { inCombat: false }, worldX: 3185, worldZ: 3436 };
    const weight = () => carriedWeightGrams(inventory, equipment)!;
    const ok = { success: true, message: 'ok' };
    const ctx = {
        sdk: { getState: () => ({ inGame: true, player: { ...player, runWeight: override ?? Math.trunc(weight() / 1000) } }),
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
    return { ctx, inventory, equipment, deposits, weight, visits: () => visits, bank: () => bank };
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
