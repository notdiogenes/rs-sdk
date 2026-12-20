import type { BotWorldState } from '../../sdk/types';
import { resolveProductionGoal, type Product } from '../../sdk/production';

export { planProductionBatch as planFaladorBatch, productionLevels, type ProductionBatch as FaladorBatch } from '../../sdk/production';

export function productionIronReserve(product: Product, target: number, state: BotWorldState) {
    if (!state.bank.isOpen) throw new Error('Check the bank before reserving iron.');
    return resolveProductionGoal(product, target, state).reserveIron;
}

export function productionRequirements(product: Product, target: number, state: BotWorldState) {
    return resolveProductionGoal(product, target, state).requirements;
}
