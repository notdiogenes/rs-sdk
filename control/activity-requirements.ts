import type { BotWorldState } from '../sdk/types';
import { smithingXpForLevel } from '../sdk/production';
import { itemCount } from '../sdk/item-requirements';
import { questPointRoute, questSources } from './quest-objectives';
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
    { reserveIron = 0, available, root, failed = [] }: {
        reserveIron?: number; available?: (task: ActivityId) => boolean;
        root?: ActivityId; failed?: readonly ActivityId[];
    } = {}) {
    const step = resolver.next(requirements, state, available);
    // A point quest can itself pay for part of a level requirement. Select
    // that quest before a trainer, then re-read the actual XP on return.
    const ship = root === 'dragon-slayer' && state.questJournal?.[7383] === 'not-started';
    const parent = ship && step?.finish.type === 'level' && step.finish.skill === 'Smithing' ? root : step?.task ?? root;
    const target = parent === 'dragon-slayer' ? 32 : parent === 'heroes-quest' ? 55 : undefined;
    if (parent && target && state.questJournal?.[activity(parent).journal!] === 'not-started') {
        const blocked = new Map<ActivityId, string>(failed.map(task => [task, 'failed during this objective']));
        if (available) {
            for (const { task } of questSources) if (!available(task)) blocked.set(task, 'unsupported in this controller');
        }
        const requestedLevel = requirements.reduce((level, req) =>
            req.type === 'level' && req.skill === 'Smithing' ? Math.max(level, req.level) : level, 1);
        const missingNails = parent === 'dragon-slayer' && state.bank?.isOpen &&
            itemCount(state.inventory, 1539) + itemCount(state.bank.items, 1539) < 12;
        const smithing = state.skills.find(skill => skill.name === 'Smithing');
        const level = Math.max(requestedLevel, missingNails ? 34 : 1);
        const smithingXpNeeded = smithing && smithing.baseLevel < level && Number.isFinite(smithing.experience)
            ? Math.max(0, smithingXpForLevel(level) - smithing.experience) : 0;
        const route = questPointRoute(state, target, { blocked, smithingXpNeeded });
        const task = route.tasks[0];
        if (task) {
            const choice = resolver.next([{ type: 'quest', task }], state, available);
            if (!choice || choice.task !== task) throw new Error('Recheck eligibility of ' + task);
            return { ...choice, inserted: true, options: undefined, reason: `Requires ${target} quest points for ${activity(parent).label}`,
                pointRoute: { target, before: state.questPoints!, tasks: route.tasks,
                    ...(smithingXpNeeded && questSources.find(source => source.task === task)?.smithingXp
                        ? { smithingBefore: smithing!.experience } : {}),
                    forecast: { smithingXpNeeded, remainingSmithingXp: route.remainingSmithingXp,
                        points: route.points, cost: route.cost, rejected: Object.fromEntries(route.rejected) } } };
        }
    }
    if (!step) return;
    const options = activity(step.task).provider === 'smithing' && step.finish.type === 'level'
        ? { smithingGoal: { level: step.finish.level, reserveIron } } : undefined;
    return { ...step, inserted: true, ...(options && { options }) };
}
