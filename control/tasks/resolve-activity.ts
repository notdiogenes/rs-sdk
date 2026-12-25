import type { ScriptContext } from '../../sdk/runner';
import { auditEvent } from '../../sdk/audit-trace';
import { nextActivityRequirement, verifiedActivityRequirement } from '../activity-requirements';
import type { Tile } from '../bank-locations';
import { activity, type ActivityId, type Requirement } from '../dashboard-task-catalog';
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

/** At a checkpoint where the bag may be banked, train only for an actual
 * production deficit. A true result invalidates the caller's loadout. */
export async function advanceStockRequirement(ctx: ScriptContext, task: ActivityId, target: number,
    checkpoint?: TaskCheckpoint) {
    const state = ctx.sdk.getState();
    const { bankStockIds, requirements } = activity(task);
    if (!bankStockIds?.length || !Number.isSafeInteger(target) || target < 1)
        throw new Error('Expected a stock activity and a positive target.');
    if (!state?.bank.isOpen || !state.inGame || !state.player || state.player.isDead || ctx.sdk.getStateAge() > 10_000)
        throw new Error('Stock prerequisites require a fresh open bank and a living player.');
    const available = [...state.inventory, ...state.bank.items].reduce((n, item) =>
        n + (bankStockIds.includes(item.id) ? item.count : 0), 0);
    auditEvent('decision', 'requirement-stock-check', { task, target, available });
    if (available >= target || !requirements?.length) return false;
    const { worldX: x, worldZ: z } = state.player;
    return advanceBankedRequirement(ctx, requirements, { x, z }, checkpoint);
}

/** The quest controller owns the current stage and protected items. */
export async function resumeQuestRequirement(ctx: ScriptContext, task: ActivityId) {
    await advance(ctx, [{ type: 'quest', task }]);
}

/** Resume a started quest in this requirement's dependency chain before any
 * parent bank visit. Unrelated started quests and missing journal entries are
 * not permission to start work. The quest owns any retreat or resupply. */
export async function resumeStartedQuestRequirement(ctx: ScriptContext, task: ActivityId) {
    const state = ctx.sdk.getState();
    if (!state?.inGame || !state.player || state.player.isDead || ctx.sdk.getStateAge() > 10_000) {
        throw new Error('Quest resume requires a fresh living player.');
    }
    const visited = new Set<ActivityId>();
    const find = (id: ActivityId): ActivityId | undefined => {
        if (visited.has(id)) return;
        visited.add(id);
        const entry = activity(id);
        const progress = entry.journal === undefined ? undefined : state.questJournal?.[entry.journal];
        if (progress === 'complete') return;
        if (progress === 'in-progress' && hasActivityProvider(id)) return id;
        for (const requirement of entry.requirements ?? []) {
            if (requirement.type !== 'quest') continue;
            const started = find(requirement.task as ActivityId);
            if (started) return started;
        }
    };
    const started = find(task);
    if (!started) return false;
    if (state.bank.isOpen) {
        const result = await ctx.bot.closeBank();
        if (ctx.sdk.getState()?.bank.isOpen) throw new Error(result.message);
    }
    auditEvent('decision', 'resume-started-quest-before-bank', { task, started });
    await resumeQuestRequirement(ctx, started);
    return true;
}
