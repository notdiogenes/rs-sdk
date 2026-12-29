import type { ScriptContext } from '../../sdk/runner';
import type { nextActivityRequirement } from '../activity-requirements';
import type { Tile } from '../bank-locations';
import { activity, type ActivityId, type PrerequisiteProvider } from '../dashboard-task-catalog';
import { mineResources } from './mine-resources';
import { runeMysteries } from './quests/rune-mysteries';
import { druidicRitual } from './quests/druidic-ritual';
import { trainSkill } from './skill-training';
import { dwarfCannon } from './quests/dwarf-cannon';
import { createSupplyResolver } from './supply-requirements';
import type { TaskCheckpoint } from './update-checkpoint';

type Work = NonNullable<ReturnType<typeof nextActivityRequirement>>;
type Run = (ctx: ScriptContext) => Promise<void>;
type Bind = (work: Work, returnTo?: Tile, checkpoint?: TaskCheckpoint) => Run | undefined;

// Only the task runtime imports gameplay handlers. Resolve arguments before
// leaving the bank so an unsupported handoff cannot disturb the caller's kit.
const providers: Record<PrerequisiteProvider, Bind> = {
    skill({ task, finish }, _, checkpoint) {
        if (finish.type !== 'level' || !activity(task).trains?.includes(finish.skill)) return;
        return ctx => trainSkill(ctx, task, finish.skill, finish.level, checkpoint);
    },
    'death-plateau'({ finish }) {
        if (finish.type === 'complete') return async ctx => (await import('./quests/death-plateau')).deathPlateau(ctx);
    },
    'troll-stronghold'({ finish }) {
        if (finish.type === 'complete') return async ctx => (await import('./quests/troll-stronghold')).trollStronghold(ctx);
    },
    'priest-in-peril'({ finish }) {
        if (finish.type === 'complete') return async ctx => (await import('./quests/priest-in-peril')).priestInPeril(ctx);
    },
    'rune-mysteries'({ finish }) {
        if (finish.type === 'complete') return runeMysteries;
    },
    'druidic-ritual'({ finish }) {
        if (finish.type === 'complete') return druidicRitual;
    },
    mining({ task, finish }, returnTo, checkpoint) {
        if (finish.type !== 'level' || finish.skill !== 'Mining' || !returnTo) return;
        return ctx => mineResources(ctx, task, { level: finish.level, returnTo }, checkpoint);
    },
    smithing({ finish, options }, _, checkpoint) {
        const goal = options?.smithingGoal;
        if (finish.type !== 'level' || finish.skill !== 'Smithing' || goal?.level !== finish.level) return;
        return ctx => createSupplyResolver(ctx, { continuous: true, checkpoint }).trainSmithing(goal.level, goal.reserveIron);
    },
    'dwarf-cannon'({ finish }) {
        if (finish.type !== 'complete') return;
        return ctx => dwarfCannon(ctx);
    },
};

export function hasActivityProvider(task: ActivityId) {
    return activity(task).provider !== undefined;
}

export function bindActivityProvider(work: Work, returnTo?: Tile, checkpoint?: TaskCheckpoint) {
    const id = activity(work.task).provider;
    const run = id && providers[id](work, returnTo, checkpoint);
    if (!run) throw new Error(`No inline provider for ${work.task} (${work.reason}).`);
    return run;
}
