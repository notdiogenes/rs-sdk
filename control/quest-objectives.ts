import { evaluateObjective, type Objective, type ObjectiveObservations } from '../sdk/objectives';
import { planQuestPoints, type QuestSource, type RoutePolicy } from '../sdk/quest-route';
import type { BotWorldState } from '../sdk/types';
import { activity, activityIds, isActivity, type ActivityId, type Requirement } from './dashboard-task-catalog';

// Values come from server/content/scripts/general/configs/quest.constant.
// Journal 7332 (fortress) awards blackknight_questpoints in quest_blackknight.rs2.
const rewards = {
    'lost-city': 3,
    'dragon-slayer': 2,
    'heroes-quest': 1,
    'sheep-shearer': 1,
    'romeo-and-juliet': 5,
    'vampire-slayer': 3,
    'ernest-the-chicken': 4,
    'goblin-diplomacy': 5,
    'druidic-ritual': 4,
    'dwarf-cannon': 1,
    'witchs-house': 4,
    'black-knights-fortress': 3,
    'dorics-quest': 1,
    'cooks-assistant': 1,
    'restless-ghost': 1,
    'imp-catcher': 1,
    'rune-mysteries': 1,
    'witchs-potion': 1,
    'demon-slayer': 3,
    'knights-sword': 1,
    'pirates-treasure': 2,
    'prince-ali-rescue': 3,
    'shield-of-arrav': 1,
    'plague-city': 1,
    'biohazard': 3,
    'underground-pass': 5,
    'regicide': 3,
    'death-plateau': 1,
    'priest-in-peril': 1,
    'the-dig-site': 2,
    'waterfall-quest': 1,
    'tourist-trap': 2,
    'temple-of-ikov': 1,
    'troll-stronghold': 1,
    'merlins-crystal': 6,
} satisfies Partial<Record<ActivityId, number>>;

const quest = (journal: number): Objective => ({ type: 'quest', journal });
const level = (skill: string, value: number): Objective => ({ type: 'level', skill, level: value });
const points = (value: number): Objective => ({ type: 'points', points: value });
const all = (...goals: Objective[]): Objective => ({ type: 'all', goals });
const partner = (key: string): Objective => ({ type: 'partner', key });

function prerequisite(goal: Requirement): Objective {
    if (goal.type === 'level') return goal;
    if (!isActivity(goal.task) || !activity(goal.task).journal) throw new Error('Unknown quest ' + goal.task);
    return quest(activity(goal.task).journal!);
}

// Quest-specific gates are declared here. A journal stage or an item held
// during it is still the responsibility of the corresponding controller.
export const questGates = {
    'dragon-slayer': points(32),
    'shield-of-arrav': partner('shield-of-arrav'),
    'lost-city': all(level('Crafting', 31), level('Woodcutting', 36)),
    'heroes-quest': all(points(55), quest(7367), quest(7383), quest(7368), quest(7345), partner('heroes-quest')),
} satisfies Record<string, Objective>;

export const questSources: QuestSource<ActivityId>[] = (Object.keys(rewards) as (keyof typeof rewards)[]).map(task => {
    const { journal, requirements } = activity(task);
    const extra = (questGates as Partial<Record<ActivityId, Objective>>)[task];
    return { task, points: rewards[task], journal: journal!,
        requires: task === 'heroes-quest' ? questGates['heroes-quest'] :
            all(...(requirements ?? []).map(prerequisite), ...(extra ? [extra] : [])),
        // quest_squire.rs2 supplies 127250 tenths before the world multiplier.
        ...(task === 'knights-sword' && { smithingXp: 12725 }) };
});

// Routes that depend on pre-stocked supplies require explicit selection.
const explicitQuests = new Set<ActivityId>(['waterfall-quest', 'priest-in-peril', 'the-dig-site']);
const automaticSources = questSources.filter(source => !explicitQuests.has(source.task));

export function questPointRoute(state: BotWorldState, target: number, policy: RoutePolicy<ActivityId> = {}) {
    return planQuestPoints(automaticSources, state, target, policy);
}

const training = new Set<string>(activityIds.flatMap(id => activity(id).trains ?? []));

export function inspectQuestGoal(task: keyof typeof questGates | 'regicide', state: BotWorldState,
    facts: ObjectiveObservations = {}) {
    const entry = questSources.find(row => row.task === task)!;
    const journal = entry.journal;
    if (state.questJournal?.[journal] === 'complete') return { status: 'satisfied' as const, unmet: [], blockers: [] };
    const required = entry.requires;
    const result = evaluateObjective(required, state, facts);
    const blockers: string[] = [];
    const available = automaticSources.reduce((sum, source) =>
        sum + (state.questJournal?.[source.journal] === 'complete' ? 0 : source.points), state.questPoints ?? 0);
    for (const goal of result.unmet) {
        if (goal.type === 'points' && state.questPoints !== undefined && available < goal.points) {
            blockers.push('At most ' + available + ' points with registered quests. Need ' + goal.points + '.');
        }
        if (goal.type === 'partner' && !facts.partner?.[goal.key]) blockers.push('Missing partner for ' + goal.key);
        if (goal.type === 'quest' && !questSources.some(q => q.journal === goal.journal)) {
            blockers.push('Missing quest controller for journal ' + goal.journal);
        }
        if (goal.type === 'level' && !training.has(goal.skill)) blockers.push('No trainer for ' + goal.skill);
    }
    return { ...result, blockers };
}
