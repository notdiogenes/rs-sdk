import type { BotWorldState } from './types';
import { nextRequirement, type RequirementSource } from './requirements';

type ActivityState = Pick<BotWorldState, 'skills' | 'questJournal'>;

export type ActivityRequirement<Skill extends string> =
    | { type: 'level'; skill: Skill; level: number }
    | { type: 'quest'; task: string };

export type ActivityProvider<Task extends string, Skill extends string> = {
    task: Task;
    label: string;
    journal?: number;
    trains?: readonly Skill[];
    requirements?: readonly ActivityRequirement<Skill>[];
};

export type ActivityStep<Task extends string, Skill extends string> = {
    task: Task;
    finish: { type: 'level'; skill: Skill; level: number } | { type: 'complete' };
    reason: string;
};

export class NoActivityProvider extends Error {}

export function skillLevel(state: ActivityState, name: string) {
    const result = state.skills.find(skill => skill.name === name)?.baseLevel;
    if (result === undefined || result < 1) throw new Error(`Waiting for ${name} game data.`);
    return result;
}

/** The caller supplies the registered activities. Resolve one verified effect
 * at a time, using the same observations for selection and completion. */
export function createActivityResolver<Task extends string, Skill extends string>(
    providers: readonly ActivityProvider<Task, Skill>[],
) {
    type Goal = ActivityRequirement<Skill>;
    type Step = ActivityStep<Task, Skill>;
    type Source = RequirementSource<Goal, Step>;
    const byTask = new Map<string, ActivityProvider<Task, Skill>>();
    for (const provider of providers) {
        if (byTask.has(provider.task)) throw new Error(`Duplicate provider: ${provider.task}.`);
        byTask.set(provider.task, provider);
    }

    function questComplete(state: ActivityState, task: string) {
        const provider = byTask.get(task);
        if (!provider?.journal) throw new Error(`No quest provider registered for ${task}.`);
        const progress = state.questJournal?.[provider.journal];
        if (!progress) throw new Error(`Waiting for the journal entry for ${provider.label}.`);
        return progress === 'complete';
    }

    function verified(state: ActivityState, { task, finish }: Step) {
        return finish.type === 'level' ? skillLevel(state, finish.skill) >= finish.level : questComplete(state, task);
    }

    function next(requirements: readonly Goal[], state: ActivityState, available: (task: Task) => boolean = () => true) {
        const met = (goal: Goal) => goal.type === 'level' ? skillLevel(state, goal.skill) >= goal.level
            : questComplete(state, goal.task);
        const missing = requirements.find(goal => !met(goal));
        if (!missing) return;
        const skipped = new Set<string>();
        function eligible(task: Task) {
            if (available(task)) return true;
            skipped.add(`${task} unavailable`);
            return false;
        }

        function sources(goal: Goal, visited: ReadonlySet<string>): Source[] {
            if (goal.type === 'quest') {
                const entry = byTask.get(goal.task)!; // met() checked the journal registration.
                if (!eligible(entry.task)) return [];
                return [{ id: entry.task, requires: entry.requirements, work: {
                    task: entry.task, finish: { type: 'complete' }, reason: `Requires ${entry.label}`,
                } }];
            }
            const { skill, level } = goal;
            const candidates = providers.flatMap(entry => {
                if (!entry.trains?.includes(skill) || visited.has(entry.task)) return [];
                const needs = entry.requirements ?? [];
                const threshold = needs.reduce((min, req) => req.type === 'level' && req.skill === skill
                    ? Math.max(min, req.level) : min, 1);
                return threshold < level && eligible(entry.task) ? [{ task: entry.task, needs, threshold }] : [];
            }).sort((a, b) => b.threshold - a.threshold);

            const best = candidates.find(candidate => candidate.needs.every(met));
            const source = (task: Task, target: number, requires?: readonly Goal[]): Source => ({
                id: task, requires, work: {
                    task, finish: { type: 'level', skill, level: target }, reason: `Requires ${skill} ${level}`,
                },
            });
            if (!best) {
                // Try the lowest entry requirement first. The planner can skip a
                // cycle or exhausted branch and continue with the next trainer.
                return candidates.reverse().map(entry => source(entry.task, level, entry.needs));
            }
            const unlocks = candidates.filter(entry => entry.threshold > best.threshold &&
                entry.needs.every(req => req.type === 'level' && req.skill === skill || met(req)));
            return [source(best.task, Math.min(level, ...unlocks.map(entry => entry.threshold)))];
        }

        const key = (goal: Goal) => goal.type === 'level' ? `${goal.skill} ${goal.level}` : goal.task;
        const step = nextRequirement(missing, {
            key, met, sources,
            onSkip: (path, reason) => skipped.add(`${path.map(p => p.source ?? key(p.goal)).join(' → ')} (${reason})`),
        });
        if (!step) throw new NoActivityProvider(`Cannot resolve ${key(missing)}: ${[...skipped].join(', ')}.`);
        return step.source.work;
    }

    return { next, verified, questComplete };
}
