import type { ScriptContext } from '../../sdk/runner';
import { auditEvent } from '../../sdk/audit-trace';
import { nextActivityRequirement, verifiedActivityRequirement } from '../activity-requirements';
import type { Tile } from '../bank-locations';
import type { ActivityId, Requirement } from '../dashboard-task-catalog';
import { bindActivityProvider, hasActivityProvider } from './activity-providers';
import type { TaskCheckpoint } from './update-checkpoint';

type BankEntry = { returnTo: Tile; checkpoint?: TaskCheckpoint; reserveIron: number };

async function advance(ctx: ScriptContext, requirements: readonly Requirement[], bank?: BankEntry) {
    const live = (life?: number) => {
        const state = ctx.sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead || ctx.sdk.getStateAge() > 10_000 ||
            (life !== undefined && state.player.lifeId !== life)) {
            throw new Error('Prerequisite resolution requires a fresh living player in the same life.');
        }
        return state;
    };
    const initial = live();
    if (bank && !initial.bank.isOpen) throw new Error('Prerequisite resolution requires a fresh open bank.');
    const life = initial.player!.lifeId;
    const work = nextActivityRequirement(requirements, initial, {
        reserveIron: bank?.reserveIron, available: hasActivityProvider,
    });
    if (!work) return false;
    // A journal resume is not permission to bank the quest inventory for training.
    if (!bank && work.finish.type !== 'complete') throw new Error(`${work.reason} needs a bank checkpoint.`);
    const run = bindActivityProvider(work, bank?.returnTo, bank?.checkpoint);
    auditEvent('decision', 'production-prerequisite', { requirements, work });
    if (bank) {
        await bank.checkpoint?.();
        const ready = live(life);
        if (verifiedActivityRequirement(ready, work)) return true;
        if (!ready.bank.isOpen) throw new Error('Bank closed before prerequisite dispatch.');
        const closed = await ctx.bot.closeBank();
        const afterClose = live(life);
        if (afterClose.bank.isOpen) throw new Error(closed.message);
        if (verifiedActivityRequirement(afterClose, work)) return true;
    }
    await run(ctx);
    if (!verifiedActivityRequirement(live(life), work)) {
        throw new Error(`Could not verify ${work.reason} after ${work.task}.`);
    }
    auditEvent('milestone', 'production-prerequisite-confirmed', { task: work.task, finish: work.finish });
    return true;
}

/** Run one provider where the entire bag may be banked. Reobserve the parent on return. */
export function advanceBankedRequirement(ctx: ScriptContext, requirements: readonly Requirement[],
    returnTo: Tile, checkpoint?: TaskCheckpoint, reserveIron = 0) {
    return advance(ctx, requirements, { returnTo, checkpoint, reserveIron });
}

/** The quest controller owns the current stage and protected items. */
export async function resumeQuestRequirement(ctx: ScriptContext, task: ActivityId) {
    await advance(ctx, [{ type: 'quest', task }]);
}
