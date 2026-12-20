import type { BotWorldState } from '../sdk/types';
import { InsufficientQuestPoints } from '../sdk/quest-route';
import { smithingXpForLevel } from '../sdk/production';
import { itemCount } from '../sdk/item-requirements';
import { questPointRoute, questSources } from './quest-objectives';
import { createActivityResolver, NoActivityProvider, skillLevel } from '../sdk/activity-requirements';
import { activity, activityIds, type ActivityId, type Requirement, type TrainingSkill } from './dashboard-task-catalog';

export { skillLevel };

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
    const eligible = (task: ActivityId) => !failed.includes(task) && (available?.(task) ?? true);
    const step = resolver.next(requirements, state, eligible);
    function bind(work: NonNullable<typeof step>) {
        const source = activity(work.task);
        const options = work.finish.type !== 'level' ? undefined
            : source.provider === 'smithing' ? { smithingGoal: { level: work.finish.level, reserveIron } }
            : source.script === 'train-skill.ts' ? { trainingLevel: work.finish.level } : undefined;
        return { ...work, inserted: true, ...(options && { options }) };
    }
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
        const training = new Map<ActivityId, NonNullable<typeof step>>();
        const policy = { blocked, smithingXpNeeded };
        let route;
        try {
            route = questPointRoute(state, target, policy);
        } catch (error) {
            if (!(error instanceof InsufficientQuestPoints)) throw error;
            // Quote only level gates with a real trainer for every missing
            // skill. Never switch out of a started quest to train.
            route = questPointRoute(state, target, { ...policy, preparationCost(task) {
                const goals = activity(task).requirements ?? [];
                const unmet = goals.filter(g => g.type === 'level' && skillLevel(state, g.skill) < g.level);
                if (!unmet.length) return;
                const choices = [];
                for (const goal of unmet) {
                    try {
                        const next = resolver.next([goal], state, id => !blocked.has(id) && (available?.(id) ?? true));
                        if (next?.finish.type !== 'level') return;
                        choices.push(next);
                    } catch (cause) {
                        if (cause instanceof NoActivityProvider) return;
                        throw cause;
                    }
                }
                training.set(task, choices[0]!);
                return choices.length;
            } });
        }
        const task = route.tasks[0];
        if (task) {
            const trainer = training.get(task);
            if (trainer) return { ...bind(trainer), reason: trainer.reason + ' for ' + activity(task).label };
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
    if (step) return bind(step);
}
