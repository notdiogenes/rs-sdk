import type { BotWorldState } from '../sdk/types';
import { createActivityResolver } from '../sdk/activity-requirements';
import { activity, activityIds, type ActivityId, type Requirement, type TrainingSkill } from './dashboard-task-catalog';

export { skillLevel } from '../sdk/activity-requirements';

const resolver = createActivityResolver<ActivityId, TrainingSkill>(activityIds.map(task => {
    const { label, journal, trains, requirements, prerequisiteTraining } = activity(task);
    return { task, label, journal, requirements, trains: prerequisiteTraining === false ? undefined : trains };
}));

export const { questComplete, verified: verifiedActivityRequirement } = resolver;

// Bind the same parent reserves to the selected trainer in both execution modes.
export function nextActivityRequirement(requirements: readonly Requirement[], state: BotWorldState,
    { reserveIron = 0, available }: { reserveIron?: number; available?: (task: ActivityId) => boolean } = {}) {
    const step = resolver.next(requirements, state, available);
    if (!step) return;
    const options = activity(step.task).provider === 'smithing' && step.finish.type === 'level'
        ? { smithingGoal: { level: step.finish.level, reserveIron } } : undefined;
    return { ...step, inserted: true, ...(options && { options }) };
}
