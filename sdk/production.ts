import { ammoMould as mould, itemCount, resolveItemRequirements, type ItemRequirement, type ItemPrerequisite } from './item-requirements';
import type { BotWorldState } from './types';
import { productionPlan } from './supply-planning';
import { miningResources } from './mining-resources';

// Match Player.getExpByLevel in the engine. XP exposed by the SDK is in whole points.
export function skillXpForLevel(level: number) {
    let sum = 0;
    for (let i = 1; i < level; i++) sum += Math.floor(i + 300 * 2 ** (i / 10));
    return Math.floor(sum / 4);
}
export const smithingXpForLevel = skillXpForLevel;

export type Product = keyof typeof productionLevels;
export const productionLevels = { steel: 30, cannonballs: 35 } as const;

type Stock = Record<number, number>;

export type ProductionBatch = {
    kind: 'steel' | 'combined' | 'cast' | 'finish' | 'blocked';
    reason?: 'missing-mould' | 'exhausted';
    count: number;
    load: Stock;
    deposit: Stock;
    withdraw: Stock;
};

const iron = miningResources.iron.items[0];
const coal = miningResources.coal.items[0];
const steel = 2353;
const cannonball = 2;
const inventorySlots = 28;
const coalPerBar = 2;
const ballsPerBar = 4;
export const productionOutput = { steel, cannonballs: cannonball } as const;

function steelCapacity(product: Product) {
    return Math.floor((inventorySlots - Number(product === 'cannonballs')) / (1 + coalPerBar));
}

function barsFor(product: Product, deficit: number) {
    return product === 'cannonballs' ? Math.ceil(deficit / ballsPerBar) : deficit;
}

function steelNeeded(product: Product, target: number, stock: Stock) {
    const deficit = target - (stock[productionOutput[product]] ?? 0);
    return Math.max(0, barsFor(product, deficit) - (product === 'steel' ? 0 : stock[steel] ?? 0));
}

/** Plan against a fresh open-bank snapshot. Deposit first, then withdraw.
 * A finish is provisional until the controller verifies the banked output. */
export function planProductionBatch({ product, target, bank, inventory }: {
    product: Product;
    target?: number;
    bank: Stock;
    inventory: Stock;
}): ProductionBatch {
    if (target !== undefined && (!Number.isSafeInteger(target) || target <= 0)) {
        throw new RangeError('Bank stock target must be a positive integer.');
    }
    const available = (id: number) => (bank[id] ?? 0) + (inventory[id] ?? 0);
    const batch = (kind: ProductionBatch['kind'], count: number, load: Stock, reason?: ProductionBatch['reason']): ProductionBatch => {
        const deposit: Stock = {};
        const withdraw: Stock = {};
        for (const id of new Set([...Object.keys(inventory), ...Object.keys(load)].map(Number))) {
            const delta = (load[id] ?? 0) - (inventory[id] ?? 0);
            if (delta > 0) withdraw[id] = delta;
            if (delta < 0) deposit[id] = -delta;
        }
        return { kind, count, load, deposit, withdraw, ...(reason ? { reason } : {}) };
    };

    const casting = product === 'cannonballs';
    const needed = (target ?? Infinity) - available(productionOutput[product]);
    if (needed <= 0) return batch('finish', 0, {});
    const bars = barsFor(product, needed);
    if (casting) {
        if (!available(mould)) return batch('blocked', 0, {}, 'missing-mould');
        if (available(steel)) {
            // The first bar is removed before the output stack is added.
            const count = Math.min(bars, available(steel), inventorySlots - 1);
            return batch('cast', count, { [steel]: count, [mould]: 1 });
        }
    }

    // Combined loads free ore slots before the first cannonball is cast.
    const capacity = steelCapacity(product);
    const count = Math.min(bars, capacity, available(iron), Math.floor(available(coal) / coalPerBar));
    if (!count) return batch('blocked', 0, {}, 'exhausted');
    const load: Stock = { [iron]: count, [coal]: count * coalPerBar };
    if (casting) load[mould] = 1;
    return batch(casting ? 'combined' : 'steel', count, load);
}

export type ProductionRequirement =
    | { type: 'level'; skill: 'Smithing'; level: number }
    | ItemPrerequisite;

export type ProductionPlan = {
    requirements: ProductionRequirement[];
    reserveIron: number;
} & (
    | { step: 'inspect-bank' | 'deposit' | 'complete' | 'produce'; items?: never }
    | { step: 'obtain-mould'; items: ItemRequirement[] }
    | { step: 'gather'; bars: number; items: ItemRequirement[] }
);

/** Resolve one banked goal. Only banked output satisfies it. Carried output,
 * bars and ingredients reduce the deficit before selecting any provider. */
export function resolveProductionGoal(product: Product, target: number, state: BotWorldState): ProductionPlan {
    const requirements: ProductionRequirement[] = [];
    if (!state.bank?.isOpen) return { step: 'inspect-bank', requirements, reserveIron: 0 };
    const stock: Stock = {};
    const add = (item: { id: number; count: number }) => {
        stock[item.id] = (stock[item.id] ?? 0) + item.count;
    };
    state.bank.items.forEach(add);
    const banked = stock[productionOutput[product]] ?? 0;
    state.inventory.forEach(add);
    const batch = planProductionBatch({ product, target, bank: stock, inventory: {} });
    if (batch.kind === 'finish') {
        return { step: banked >= target ? 'complete' : 'deposit', requirements, reserveIron: 0 };
    }
    const reserveIron = steelNeeded(product, target, stock);
    requirements.push({ type: 'level', skill: 'Smithing', level: productionLevels[product] });
    function needs(...items: ItemRequirement[]) {
        const plan = resolveItemRequirements(items, state);
        if (plan.step === 'acquire') requirements.push(...plan.prerequisites);
        return { requirements, reserveIron, items };
    }
    if (batch.reason === 'missing-mould') {
        return { step: 'obtain-mould', ...needs({ itemId: mould, quantity: 1, location: 'available' }) };
    }
    const level = state.skills?.find(skill => skill.name === 'Mining')?.baseLevel ?? 0;
    // When both ores are mineable, stage the order before shuttling to the
    // furnace. Bound each ore target by the mining provider's bank limit.
    const order = Math.min(reserveIron, 50_000);
    const shortage = (stock[iron] ?? 0) < order || (stock[coal] ?? 0) < order * coalPerBar;
    const bulk = level >= miningResources.coal.level && shortage &&
        productionPlan(order, 0, steelCapacity(product)).trips > 1;
    if (batch.reason === 'exhausted' || bulk) {
        const capacity = bulk ? order : Math.min(steelCapacity(product), reserveIron);
        // Consume usable coal before requiring a higher Mining level for a full load.
        const stocked = Math.floor((stock[coal] ?? 0) / coalPerBar);
        const bars = stocked && level < miningResources.coal.level ? Math.min(capacity, stocked) : capacity;
        return { step: 'gather', bars, ...needs(
            { itemId: iron, quantity: bars, location: 'available' },
            { itemId: coal, quantity: bars * coalPerBar, location: 'available' },
        ) };
    }
    return { step: 'produce', requirements, reserveIron };
}

/** Cap the next load by ingredients the miner cannot replace. Targets are
 * carried quantities after crediting the bank, so callers can resume mid-trip. */
export function planSteelGathering(bars: number, level: number, bank: readonly { id: number; count: number }[]) {
    if (!Number.isSafeInteger(bars) || bars < 1 || bars > steelCapacity('steel')) throw new Error('Invalid steel batch.');
    const available = (id: number) => itemCount(bank, id);
    const feasible = Math.min(bars,
        level >= miningResources.iron.level ? bars : available(iron),
        level >= miningResources.coal.level ? bars : Math.floor(available(coal) / coalPerBar));
    const ores = [
        { id: iron, ore: 'iron', target: Math.max(0, feasible - available(iron)) },
        { id: coal, ore: 'coal', target: Math.max(0, feasible * coalPerBar - available(coal)) },
    ] as const;
    return { feasible, ores, iron: available(iron), coal: available(coal) };
}
