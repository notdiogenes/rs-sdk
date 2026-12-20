import type { BotWorldState } from '../sdk/types';
import type { Step, Work } from './dashboard-plan';
import { activity, type ActivityId } from './dashboard-task-catalog';

export type ResolverProgress = {
    root: ActivityId;
    path: ActivityId[];
    failed: { task: ActivityId; reason: string }[];
    pendingReward?: { task: ActivityId; before: number; target: number; smithingBefore?: number };
    verified?: { task: ActivityId; tick: number; points?: number };
};

export function startRequirement(step: Step, work: Work, saved?: ResolverProgress): ResolverProgress {
    const current = saved?.root === step.task ? saved : { root: step.task, path: [], failed: [] };
    return { ...current, path: [step.task, ...work.pointRoute?.tasks ?? [work.task]],
        pendingReward: work.pointRoute && { task: work.task, before: work.pointRoute.before,
            target: work.pointRoute.target, ...(work.pointRoute.smithingBefore !== undefined &&
                { smithingBefore: work.pointRoute.smithingBefore }) } };
}

/** A completed journal and the point counter can arrive on different frames.
 * Do not spend a second quest to cover a reward that is still in flight. */
export function reobserveReward(saved: ResolverProgress, state: BotWorldState) {
    if (!state.inGame || !state.player || state.player.isDead) throw new Error('Waiting for a living player after login.');
    const waiting = saved.pendingReward;
    if (!waiting) return;
    const status = state.questJournal?.[activity(waiting.task).journal!];
    if (!status) throw new Error('Waiting for the journal for ' + waiting.task);
    if (status === 'in-progress') {
        return { target: waiting.target, before: waiting.before, tasks: [waiting.task], smithingBefore: waiting.smithingBefore };
    }
    if (status !== 'complete') return;
    if (state.questPoints === undefined || state.questPoints <= waiting.before) {
        throw new Error('Waiting for the quest point reward for ' + waiting.task);
    }
    if (waiting.smithingBefore !== undefined) {
        const skill = state.skills.find(s => s.name === 'Smithing');
        if (!skill || !(skill.experience > waiting.smithingBefore)) {
            throw new Error('Waiting for the Smithing reward for ' + waiting.task);
        }
    }
    confirmRequirement(saved, waiting.task, state);
}

export function confirmRequirement(saved: ResolverProgress, task: ActivityId, state: BotWorldState) {
    saved.verified = { task, tick: state.tick, points: state.questPoints };
    saved.pendingReward = undefined;
    saved.path = [saved.root];
}

/** Only an optional, unstarted quest can be safely exchanged for another
 * points source. Never abandon a bespoke stage or its protected inventory. */
export function failPointSource(saved: ResolverProgress, work: Work, state: BotWorldState, reason: string) {
    if (!work.pointRoute || state.questJournal?.[activity(work.task).journal!] !== 'not-started' ||
        state.player?.isDead || !state.inGame || !state.player) return false;
    if (saved.failed.some(f => f.task === work.task)) return false;
    saved.failed.push({ task: work.task, reason });
    saved.pendingReward = undefined;
    saved.path = [saved.root];
    return true;
}
