import type { BotWorldState } from '../../sdk/types';
import type { Requirement } from '../dashboard-task-catalog';
import { miningResources } from '../mining-routes';

export const productionLevels = { steel: 30, cannonballs: 35 } as const;

type Stock = Record<number, number>;

export type FaladorBatch = {
    kind: 'steel' | 'combined' | 'cast' | 'finish' | 'blocked';
    reason?: 'missing-mould' | 'exhausted';
    count: number;
    load: Stock;
    deposit: Stock;
    withdraw: Stock;
};

const iron = 440;
const coal = 453;
const steel = 2353;
const mould = 4;
const cannonball = 2;
const inventorySlots = 28;
const coalPerBar = 2;
const ballsPerBar = 4;

/** Plan against a fresh open-bank snapshot. Deposit first, then withdraw.
 * A finish is provisional until the controller verifies the banked output. */
export function planFaladorBatch({ product, target, bank, inventory }: {
    product: 'steel' | 'cannonballs';
    target?: number;
    bank: Stock;
    inventory: Stock;
}): FaladorBatch {
    if (target !== undefined && (!Number.isSafeInteger(target) || target <= 0)) {
        throw new RangeError('Bank stock target must be a positive integer.');
    }
    const available = (id: number) => (bank[id] ?? 0) + (inventory[id] ?? 0);
    const batch = (kind: FaladorBatch['kind'], count: number, load: Stock, reason?: FaladorBatch['reason']): FaladorBatch => {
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
    const needed = (target ?? Infinity) - available(casting ? cannonball : steel);
    if (needed <= 0) return batch('finish', 0, {});
    const bars = casting ? Math.ceil(needed / ballsPerBar) : needed;
    if (casting) {
        if (!available(mould)) return batch('blocked', 0, {}, 'missing-mould');
        if (available(steel)) {
            // The first bar is removed before the output stack is added.
            const count = Math.min(bars, available(steel), inventorySlots - 1);
            return batch('cast', count, { [steel]: count, [mould]: 1 });
        }
    }

    // Combined loads free ore slots before the first cannonball is cast.
    const capacity = Math.floor((inventorySlots - Number(casting)) / (1 + coalPerBar));
    const count = Math.min(bars, capacity, available(iron), Math.floor(available(coal) / coalPerBar));
    if (!count) return batch('blocked', 0, {}, 'exhausted');
    const load: Stock = { [iron]: count, [coal]: count * coalPerBar };
    if (casting) load[mould] = 1;
    return batch(casting ? 'combined' : 'steel', count, load);
}

// Do not spend the parent recipe's iron on training. Count carried output too.
export function productionIronReserve(product: keyof typeof productionLevels, target: number, state: BotWorldState) {
    if (!state.bank.isOpen) throw new Error('Check the bank before reserving iron.');
    const count = (id: number) => [...state.bank.items, ...state.inventory].reduce((n, i) => n + (i.id === id ? i.count : 0), 0);
    const bars = product === 'steel' ? target : Math.ceil((target - count(cannonball)) / ballsPerBar);
    return Math.max(0, bars - count(steel));
}

/** Only an open bank can establish a deficit. Otherwise dispatch the parent
 * to inspect stock and ask again after depositing any carried output. */
export function productionRequirements(product: keyof typeof productionLevels, target: number, state: BotWorldState): Requirement[] {
    if (!state.bank?.isOpen) return [];
    const stock: Stock = {};
    for (const item of [...state.bank.items, ...state.inventory]) stock[item.id] = (stock[item.id] ?? 0) + item.count;
    const batch = planFaladorBatch({ product, target, bank: stock, inventory: {} });
    if (batch.kind === 'finish') return [];
    const needs: Requirement[] = [{ type: 'level', skill: 'Smithing', level: productionLevels[product] }];
    if (batch.reason === 'missing-mould' && state.questJournal?.[7356] === 'not-started') {
        needs.push({ type: 'quest', task: 'dwarf-cannon' });
    }
    if (batch.reason === 'exhausted') {
        // Use the next complete recipe first. Train only for ingredients
        // missing from that recipe, even when the ultimate target is large.
        const level = (stock[coal] ?? 0) < coalPerBar ? miningResources.coal.level : miningResources.iron.level;
        needs.push({ type: 'level', skill: 'Mining', level });
    }
    return needs;
}
