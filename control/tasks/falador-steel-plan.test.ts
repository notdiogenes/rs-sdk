import { resolveProductionGoal, planSteelGathering } from '../../sdk/index';
import { test } from 'bun:test';
import { deepStrictEqual, equal, throws } from 'node:assert/strict';
import type { BotWorldState } from '../../sdk/types';
import { planFaladorBatch, productionIronReserve } from './falador-steel-plan.ts';

const iron = 440;
const coal = 453;
const steel = 2353;
const mould = 4;
const balls = 2;

test('steel loads use complete recipes, bounded by slots, target and stock', () => {
    const plan = (ore: number, fuel: number, target?: number) => planFaladorBatch({
        product: 'steel', target, bank: { [iron]: ore, [coal]: fuel, [steel]: 7 }, inventory: {},
    });
    deepStrictEqual(plan(100, 100).load, { [iron]: 9, [coal]: 18 });
    deepStrictEqual(plan(3, 5).load, { [iron]: 2, [coal]: 4 });
    deepStrictEqual(plan(1, 5).load, { [iron]: 1, [coal]: 2 });
    deepStrictEqual(plan(8, 16, 8).load, { [iron]: 1, [coal]: 2 });
    equal(plan(5, 1).reason, 'exhausted');
    equal(plan(0, 2).reason, 'exhausted');
});

test('cast existing steel before smelting, leaving the mould in the bag', () => {
    const result = planFaladorBatch({
        product: 'cannonballs', bank: { [steel]: 30, [iron]: 40, [coal]: 40 },
        inventory: { [mould]: 1, [steel]: 2, [balls]: 4, 995: 100 },
    });
    equal(result.kind, 'cast');
    equal(result.count, 27);
    deepStrictEqual(result.deposit, { [balls]: 4, 995: 100 });
    deepStrictEqual(result.withdraw, { [steel]: 25 });
    deepStrictEqual(result.load, { [steel]: 27, [mould]: 1 });
});

test('count carried output toward target and round up only the final bar', () => {
    const result = planFaladorBatch({
        product: 'cannonballs', target: 17, bank: { [balls]: 8, [mould]: 1 },
        inventory: { [steel]: 5, [balls]: 4 },
    });
    equal(result.count, 2);
    deepStrictEqual(result.deposit, { [balls]: 4, [steel]: 3 });
    deepStrictEqual(result.withdraw, { [mould]: 1 });
});

test('one trip with mould and ore when no steel exists', () => {
    const input = { product: 'cannonballs', bank: { [mould]: 1, [iron]: 15, [coal]: 30 }, inventory: {} } as const;
    const result = planFaladorBatch(input);
    equal(result.kind, 'combined');
    deepStrictEqual(result.load, { [mould]: 1, [iron]: 9, [coal]: 18 });
    deepStrictEqual(planFaladorBatch({ ...input, target: 4 }).load, { [mould]: 1, [iron]: 1, [coal]: 2 });
});

test('after an interrupted withdrawal only missing ingredients are requested', () => {
    for (let ore = 0; ore <= 9; ore++) {
        for (let fuel = 0; fuel <= 18; fuel++) {
            const result = planFaladorBatch({
                product: 'cannonballs', target: 36,
                bank: { [iron]: 9 - ore, [coal]: 18 - fuel },
                inventory: { [iron]: ore, [coal]: fuel, [mould]: 1 },
            });
            equal(result.kind, 'combined');
            deepStrictEqual(result.deposit, {});
            equal(result.withdraw[iron] ?? 0, 9 - ore);
            equal(result.withdraw[coal] ?? 0, 18 - fuel);
            equal(result.withdraw[mould], undefined);
        }
    }
});

test('deposit final product, then verify completion again on a fresh snapshot', () => {
    for (const product of ['cannonballs', 'steel'] as const) {
        const item = product === 'steel' ? steel : balls;
        const inventory = { [item]: 4, [coal]: 2 };
        const first = planFaladorBatch({ product, target: 8, bank: { [item]: 4 }, inventory });
        deepStrictEqual(first, { kind: 'finish', count: 0, load: {}, deposit: inventory, withdraw: {} });
        const reloaded = planFaladorBatch({ product, target: 8, bank: { [item]: 8, [coal]: 2 }, inventory: {} });
        deepStrictEqual(reloaded, { ...first, deposit: {} });
    }
});

test('distinguish absent mould from exhausted materials and return all carried items', () => {
    const inventory = { [iron]: 3, [coal]: 1 };
    const missing = planFaladorBatch({ product: 'cannonballs', bank: { [steel]: 1 }, inventory });
    deepStrictEqual(missing, { kind: 'blocked', reason: 'missing-mould', count: 0, load: {}, deposit: inventory, withdraw: {} });
    const exhausted = planFaladorBatch({ product: 'cannonballs', bank: { [mould]: 1 }, inventory });
    deepStrictEqual(exhausted, { ...missing, reason: 'exhausted' });
});

test('reject malformed bank stock targets', () => {
    for (const target of [0, -1, NaN, Infinity, 2.5]) {
        throws(() => planFaladorBatch({ product: 'steel', target, bank: {}, inventory: {} }), RangeError);
    }
});

test('training reserves only the steel recipe deficit, including carried stock and a partial final cast', () => {
    const state = { bank: { isOpen: true, items: [{ id: balls, count: 5 }, { id: steel, count: 1 }] },
        inventory: [{ id: balls, count: 1 }, { id: steel, count: 1 }] } as unknown as BotWorldState;
    equal(productionIronReserve('cannonballs', 14, state), 0);
    equal(productionIronReserve('cannonballs', 15, state), 1);
    equal(productionIronReserve('cannonballs', 19, state), 2);
    equal(productionIronReserve('steel', 4, state), 2);
    state.bank.isOpen = false;
    throws(() => productionIronReserve('steel', 4, state), /Check the bank/);
});

test('SDK distinguishes an unknown bank, carried delivery and confirmed bank stock', () => {
    const state = {
        bank: { isOpen: false, items: [{ id: balls, count: 4 }] },
        inventory: [{ id: balls, count: 4 }],
    } as unknown as BotWorldState;
    const goal = () => resolveProductionGoal('cannonballs', 4, state);
    equal(goal().step, 'inspect-bank');
    state.bank.isOpen = true;
    state.bank.items = [];
    deepStrictEqual(goal(), { step: 'deposit', requirements: [], reserveIron: 0 });
    state.bank.items = [{ id: balls, count: 4 }] as typeof state.bank.items;
    state.inventory = [];
    deepStrictEqual(goal(), { step: 'complete', requirements: [], reserveIron: 0 });
});

test('the SDK protects the whole order while gathering only one feasible load', () => {
    const state = {
        bank: { isOpen: true, items: [{ id: balls, count: 3 }, { id: coal, count: 1 }] },
        inventory: [{ id: mould, count: 1 }],
    } as unknown as BotWorldState;
    const plan = resolveProductionGoal('cannonballs', 1000, state);
    equal(plan.reserveIron, 250);
    if (plan.step !== 'gather') throw new Error('Expected an ore deficit');
    equal(plan.bars, 9);
    const gather = planSteelGathering(plan.bars, 30, state.bank.items);
    deepStrictEqual(gather.ores.map(o => [o.id, o.target]), [[iron, 9], [coal, 17]]);
});
