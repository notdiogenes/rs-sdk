import type { BotWorldState } from '../sdk/types';
import type { Work } from './dashboard-plan';
import { activity, activityIds, isActivity, type ActivityId, type Requirement, type TrainingSkill } from './dashboard-task-catalog';
import { nextRequirement, type RequirementSource } from './requirements';

export function skillLevel(state: BotWorldState, name: TrainingSkill) {
    const result = state.skills.find(skill => skill.name === name)?.baseLevel;
    if (result === undefined || result < 1) throw new Error(`Waiting for ${name} game data.`);
    return result;
}

export function questComplete(state: BotWorldState, id: ActivityId) {
    const journal = activity(id).journal;
    const progress = journal && state.questJournal?.[journal];
    if (!progress) throw new Error(`Waiting for the journal entry for ${activity(id).label}.`);
    return progress === 'complete';
}

function met(req: Requirement, state: BotWorldState) {
    return req.type === 'level' ? skillLevel(state, req.skill) >= req.level
        : isActivity(req.task) && questComplete(state, req.task);
}

// Re-evaluate after each observed effect. Both Fleet Desk and inline
// production prerequisites use the same ranked catalog and unlock levels.
export function nextActivityRequirement(requirements: readonly Requirement[], state: BotWorldState): Work | undefined {
    const missing = requirements.find(req => !met(req, state));
    if (!missing) return;
    function sources(req: Requirement, visited: ReadonlySet<string>): RequirementSource<Requirement, Work>[] {
        if (req.type === 'quest') {
            if (!isActivity(req.task) || visited.has(req.task)) throw new Error('These quest requirements cannot be resolved.');
            const meta = activity(req.task);
            return [{ id: req.task, requires: meta.requirements,
                work: { task: req.task, finish: { type: 'complete' }, inserted: true, reason: `Requires ${meta.label}` },
            }];
        }
        const providers = activityIds.filter(id => {
            const meta = activity(id);
            return !visited.has(id) && meta.prerequisiteTraining !== false && meta.trains?.includes(req.skill);
        });
        const threshold = (id: ActivityId) => activity(id).requirements?.reduce((max, entry) =>
            entry.type === 'level' && entry.skill === req.skill ? Math.max(max, entry.level) : max, 1) ?? 1;
        const candidates = providers.filter(id => threshold(id) < req.level).sort((a, b) => threshold(b) - threshold(a));
        const best = candidates.find(id => (activity(id).requirements ?? []).every(entry => met(entry, state)));
        if (!best) {
            const fallback = candidates.at(-1);
            if (!fallback) throw new Error(`No activity can train ${req.skill} to ${req.level}.`);
            const earlier = activity(fallback).requirements?.find(requirement => !met(requirement, state));
            if (!earlier) throw new Error(`Cannot satisfy ${req.skill} ${req.level}.`);
            return [{ id: fallback, requires: [earlier],
                work: { task: fallback, finish: { type: 'level', skill: req.skill, level: req.level }, inserted: true,
                    reason: `Requires ${req.skill} ${req.level}` },
            }];
        }
        const unlocks = candidates.filter(id => threshold(id) > threshold(best) &&
            (activity(id).requirements ?? []).every(entry => entry.type === 'level' && entry.skill === req.skill || met(entry, state)))
            .map(threshold);
        const level = Math.min(req.level, ...unlocks);
        return [{ id: best,
            work: { task: best, finish: { type: 'level', skill: req.skill, level }, inserted: true,
                reason: `Requires ${req.skill} ${req.level}` },
        }];
    }

    const prerequisite = nextRequirement(missing, {
        key: req => req.type === 'level' ? `${req.skill}:${req.level}` : `quest:${req.task}`,
        met: req => met(req, state), sources,
    })?.source.work;
    if (!prerequisite) throw new Error('These quest or level requirements cannot be resolved.');
    return prerequisite;
}
