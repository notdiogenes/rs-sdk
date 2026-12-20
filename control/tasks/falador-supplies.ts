import { auditEvent } from '../../sdk/audit-trace';
import type { ScriptContext } from '../../sdk/runner';
import { dwarfCannon } from './quests/dwarf-cannon';
import { ensureSmithingMould, gatherSteelDeficit } from './supply-requirements';
import type { TaskCheckpoint } from './update-checkpoint';

type Request = {
    product: 'steel' | 'cannonballs';
    target: number;
    reason: 'missing-mould' | 'exhausted';
    checkpoint?: TaskCheckpoint;
};

/** Enter with fresh post-deposit bank counts. Always replan at the bank on return. */
export async function ensureFaladorSupplies(ctx: ScriptContext, { product, target, reason, checkpoint }: Request) {
    const initial = ctx.sdk.getState();
    if (!initial?.bank.isOpen || !initial.player) throw new Error('Supply recovery requires an open bank.');
    const bank = initial.bank.items;
    const stock = (id: number) => bank.find(item => item.id === id)?.count ?? 0;
    const casting = product === 'cannonballs';
    const remaining = target - stock(casting ? 2 : 2353);
    if (remaining <= 0) return true;

    const report = (id: number, source: string, count: number) => {
        const state = ctx.sdk.getState()!;
        const player = state.player!;
        auditEvent('milestone', 'falador-source', {
            id, itemId: id, source, count, tick: state.tick, lifeId: player.lifeId,
            tile: [player.worldX, player.worldZ, player.level],
        });
    };
    if (reason === 'missing-mould') return ensureSmithingMould(ctx, report, checkpoint, () => dwarfCannon(ctx));

    const bars = Math.min(9, casting ? Math.ceil(remaining / 4) : remaining);
    return gatherSteelDeficit(ctx, bars, bank, report, checkpoint);
}
