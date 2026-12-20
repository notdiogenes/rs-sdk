import { routeCost } from './requirements';

/** A producer receives a total stock target. Only its physical load is slot limited. */
export function productionPlan(target: number, stock: number, slots: number, yieldPerInput = 1) {
    if (![target, stock, slots, yieldPerInput].every(n => Number.isSafeInteger(n) && n >= 0) || !slots || !yieldPerInput)
        throw new Error('Invalid production forecast.');
    const inputs = Math.max(0, Math.ceil((target - stock) / yieldPerInput));
    return { inputs, trips: Math.ceil(inputs / slots), load: Math.min(inputs, slots) };
}

// Relative planning weights, not measured travel times. Each trip includes the
// outbound and return legs and a bank visit. Charge extra work for raising cash.
export function supplyCost(work: number, trips: number, coins = 0, balance = 0, setup = 0) {
    return routeCost('supply', {
        work: work + setup + trips * 8 + Math.max(0, coins - balance) / 5,
        travel: trips * 2, coins, risk: 0,
    }, { work: 1, travel: 45, coins: 0.1, risk: 1 });
}

/** Allow for alternate catches and burns. Recheck after each cooking pass. */
export function troutSupplies(target: number, cooked: number, raw: number) {
    const missing = productionPlan(target, cooked + raw, 27).inputs;
    return { missing, rod: Number(missing > 0), feathers: missing * 3 };
}
