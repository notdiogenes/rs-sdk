import type { BotWorldState } from './types';
import { evaluateObjective, type Objective } from './objectives';

export type RouteCost = { work: number; travel: number; coins: number; risk: number };
export type QuestSource<Task extends string> = {
    task: Task;
    journal: number;
    points: number;
    requires: Objective;
    smithingXp?: number;
};
export type RoutePolicy<Task extends string> = {
    blocked?: ReadonlyMap<Task, string>;
    costs?: ReadonlyMap<Task, RouteCost>;
    weights?: RouteCost;
    smithingXpNeeded?: number;
    xpRate?: number;
};
type Route<Task extends string> = { tasks: Task[]; cost: number; points: number; smithingXp: number };

/** Pick a set of distinct, currently eligible quests. Replan on every journal
 * change. Forecasts can rank a path but cannot satisfy a live requirement. */
export function planQuestPoints<Task extends string>(sources: readonly QuestSource<Task>[], state: BotWorldState,
    target: number, policy: RoutePolicy<Task> = {}) {
    const current = state.questPoints;
    if (current === undefined) throw new Error('Waiting for quest points.');
    if (!Number.isSafeInteger(target) || target < 0 || !Number.isSafeInteger(current) || current < 0) {
        throw new RangeError('Invalid quest point total.');
    }
    const need = Math.max(0, target - current);
    const empty: Route<Task> = { tasks: [], cost: 0, points: 0, smithingXp: 0 };
    const rejected = new Map<Task, string>();
    const xp = policy.smithingXpNeeded ?? 0, rate = policy.xpRate ?? 1;
    if (!Number.isFinite(xp) || xp < 0 || !Number.isFinite(rate) || rate <= 0) throw new RangeError('Invalid XP forecast.');
    if (!need) return { ...empty, rejected, remainingSmithingXp: xp };
    const seen = new Set<number>();
    const best = new Map<number, Route<Task>>([[0, empty]]);
    const better = (a: Route<Task>, b: Route<Task>) =>
        a.cost - b.cost || Math.min(xp, b.smithingXp) - Math.min(xp, a.smithingXp) ||
        a.tasks.length - b.tasks.length || a.points - b.points;
    for (const source of sources) {
        const { task, journal, points } = source;
        if (!Number.isSafeInteger(points) || points < 1 || seen.has(journal)) throw new Error('Invalid or duplicate quest ' + task);
        seen.add(journal);
        const progress = state.questJournal?.[journal];
        const check = evaluateObjective(source.requires, state);
        const blocked = policy.blocked?.get(task) ?? (!progress ? 'unknown journal' : progress === 'complete' ? 'already complete' :
            check.status !== 'satisfied' ? check.status + ' prerequisite' : undefined);
        if (blocked !== undefined) {
            rejected.set(task, blocked);
            continue;
        }
        const estimate = policy.costs?.get(task);
        let cost = 1;
        if (policy.costs && !estimate) {
            rejected.set(task, 'missing estimate');
            continue;
        }
        if (estimate) {
            cost = 0;
            for (const key of ['work', 'travel', 'coins', 'risk'] as const) {
                const weight = policy.weights?.[key] ?? 1;
                if (![estimate[key], weight].every(n => Number.isFinite(n) && n >= 0)) throw new Error('Invalid cost for ' + task);
                cost += estimate[key] * weight;
            }
        }
        // Snapshot the previous frontier so one reward cannot be used twice.
        for (const [earned, path] of [...best]) {
            if (earned === need) continue;
            const next = Math.min(need, earned + points);
            const candidate = { tasks: [...path.tasks, task], cost: path.cost + cost,
                points: path.points + points, smithingXp: path.smithingXp + (source.smithingXp ?? 0) * rate };
            const existing = best.get(next);
            if (!existing || better(candidate, existing) < 0) best.set(next, candidate);
        }
    }
    const route = best.get(need);
    if (!route) {
        const possible = current + Math.max(...best.keys());
        throw new Error('Need ' + target + ' quest points. Currently eligible total ' + possible + '. ' +
            [...rejected].map(([task, reason]) => task + ' (' + reason + ')').join(', '));
    }
    for (const { task } of sources) {
        if (!rejected.has(task) && !route.tasks.includes(task)) rejected.set(task, 'outside selected route');
    }
    return { ...route, rejected, remainingSmithingXp: Math.max(0, xp - route.smithingXp) };
}
