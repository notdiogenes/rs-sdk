import type { ScriptContext } from '../../sdk/runner';
import { auditEvent } from '../../sdk/audit-trace';
import { nextActivityRequirement, questComplete, skillLevel } from '../activity-requirements';
import type { Tile } from '../bank-locations';
import type { Requirement } from '../dashboard-task-catalog';
import { mineResources } from './mine-resources';
import { dwarfCannon } from './quests/dwarf-cannon';
import { createSupplyResolver } from './supply-requirements';
import type { TaskCheckpoint } from './update-checkpoint';

/** Run one provider at a checkpoint where the entire bag may be banked.
 * The parent must reobserve its goal before selecting any more work. */
export async function advanceBankedRequirement(ctx: ScriptContext, requirements: readonly Requirement[],
    returnTo: Tile, checkpoint?: TaskCheckpoint, reserveIron = 0) {
    const initial = ctx.sdk.getState();
    if (!initial?.bank.isOpen || !initial.player || initial.player.isDead || ctx.sdk.getStateAge() > 10_000) {
        throw new Error('Prerequisite resolution requires a fresh open bank.');
    }
    const work = nextActivityRequirement(requirements, initial);
    if (!work) return false;
    auditEvent('decision', 'production-prerequisite', { requirements, work });
    await checkpoint?.();
    const closed = await ctx.bot.closeBank();
    if (ctx.sdk.getState()?.bank.isOpen) throw new Error(closed.message);
    const finish = work.finish;
    if (work.task === 'dwarf-cannon') {
        await dwarfCannon(ctx);
    } else if (finish.type === 'level' && finish.skill === 'Mining') {
        await mineResources(ctx, work.task, { level: finish.level, returnTo }, checkpoint);
    } else if (finish.type === 'level' && work.task === 'train-smithing') {
        await createSupplyResolver(ctx, { continuous: true, checkpoint }).trainSmithing(finish.level, reserveIron);
    } else {
        throw new Error(`No inline provider for ${work.task} (${work.reason}).`);
    }
    const after = ctx.sdk.getState();
    if (!after?.inGame || !after.player || after.player.isDead || after.player.lifeId !== initial.player.lifeId ||
        ctx.sdk.getStateAge() > 10_000 || !(finish.type === 'level'
            ? skillLevel(after, finish.skill) >= finish.level : questComplete(after, work.task))) {
        throw new Error(`Could not verify ${work.reason} after ${work.task}.`);
    }
    return true;
}
