import { auditEvent } from '../../sdk/audit-trace';
import type { ScriptContext } from '../../sdk/runner';
import { resolveProductionGoal, productionLevels, type Product } from '../../sdk/production';
import { advanceBankedRequirement } from './resolve-activity';
import type { Tile } from '../bank-locations';
import { advanceItemRequirements } from './item-providers';
import type { TaskCheckpoint } from './update-checkpoint';

type Request = {
    product: Product;
    target: number;
    checkpoint?: TaskCheckpoint;
} & ({ returnTo: Tile; reason?: never } | { reason: 'missing-mould' | 'exhausted'; returnTo?: never });

/** Enter with fresh post-deposit bank counts. Always replan at the bank on return. */
export async function ensureFaladorSupplies(ctx: ScriptContext, { product, target, returnTo, checkpoint }: Request) {
    const initial = ctx.sdk.getState();
    if (!initial?.bank.isOpen || !initial.player) throw new Error('Supply recovery requires an open bank.');
    const plan = resolveProductionGoal(product, target, initial);
    if (plan.step === 'complete' || plan.step === 'deposit') return true;
    if (returnTo && await advanceBankedRequirement(ctx, plan.requirements, returnTo, checkpoint, plan.reserveIron)) {
        return true;
    }

    if (!plan.items) return false;
    if (returnTo) {
        const level = ctx.sdk.getSkill('Smithing')?.level ?? 0;
        if (level < productionLevels[product]) throw new Error('Requires Smithing ' + productionLevels[product] + '.');
    }

    const report = (id: number, source: string, count: number) => {
        const state = ctx.sdk.getState()!;
        const player = state.player!;
        auditEvent('milestone', 'falador-source', {
            id, itemId: id, source, count, tick: state.tick, lifeId: player.lifeId,
            tile: [player.worldX, player.worldZ, player.level],
        });
    };
    const result = await advanceItemRequirements(ctx, plan.items, { returnTo, report, checkpoint, bankBulk: true, reserveIron: plan.reserveIron });
    return result !== 'blocked';
}
