import { auditEvent } from '../../sdk/audit-trace';
import type { ScriptContext } from '../../sdk/runner';
import { resolveProductionGoal, productionLevels, type Product } from '../../sdk/production';
import { advanceBankedRequirement } from './resolve-activity';
import type { Tile } from '../bank-locations';
import { dwarfCannon } from './quests/dwarf-cannon';
import { ensureSmithingMould, gatherSteelDeficit } from './supply-requirements';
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
    const bank = initial.bank.items;
    const plan = resolveProductionGoal(product, target, initial);
    if (plan.step === 'complete' || plan.step === 'deposit') return true;
    if (returnTo && await advanceBankedRequirement(ctx, plan.requirements, returnTo, checkpoint, plan.reserveIron)) {
        return true;
    }

    if (returnTo && (plan.step === 'obtain-mould' || plan.step === 'gather')) {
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
    if (plan.step === 'obtain-mould') return ensureSmithingMould(ctx, report, checkpoint, () => dwarfCannon(ctx));
    if (plan.step === 'gather') return gatherSteelDeficit(ctx, plan.bars, bank, report, checkpoint);
    return false;
}
