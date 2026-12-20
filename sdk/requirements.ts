export type RouteCost = { work: number; travel: number; coins: number; risk: number };

/** Compare quotes in one policy. Callers supply weights when the units differ. */
export function routeCost(id: string, estimate: RouteCost, weights?: RouteCost) {
    let score = 0;
    for (const key of ['work', 'travel', 'coins', 'risk'] as const) {
        const weight = weights?.[key] ?? 1;
        if (![estimate[key], weight].every(n => Number.isFinite(n) && n >= 0)) throw new Error('Invalid cost for ' + id);
        score += estimate[key] * weight;
    }
    if (!Number.isFinite(score)) throw new Error('Invalid cost for ' + id);
    return score;
}

export interface RequirementSource<Goal, Work> {
    id: string;
    requires?: readonly Goal[];
    work: Work;
}

export type RequirementPath<Goal> = readonly { goal: Goal; source?: string }[];
type SkippedRequirement = 'cycle' | 'repeated-source' | 'source-unavailable' | 'no-source';

type RequirementStep<Goal, Source> = { goal: Goal; source: Source; path: RequirementPath<Goal> };

/** Return the first executable step toward a goal using the caller's ranked sources. */
export function nextRequirement<Goal, Source extends RequirementSource<Goal, unknown>>(
    goal: Goal,
    { key, met, sources, unavailable, onSkip }: {
        key(goal: Goal): string;
        met(goal: Goal): boolean;
        sources(goal: Goal, usedSources: ReadonlySet<string>): readonly Source[];
        unavailable?(goal: Goal, source: Source): boolean;
        onSkip?(path: RequirementPath<Goal>, reason: SkippedRequirement): void;
    },
): RequirementStep<Goal, Source> | undefined {
    const goals = new Set<string>();
    const usedSources = new Set<string>();

    function visit(goal: Goal, path: RequirementPath<Goal>): RequirementStep<Goal, Source> | undefined {
        const id = key(goal);
        if (goals.has(id)) {
            onSkip?.([...path, { goal }], 'cycle');
            return;
        }
        if (met(goal)) return;
        goals.add(id);
        try {
            const candidates = sources(goal, usedSources);
            if (!candidates.length) onSkip?.([...path, { goal }], 'no-source');
            for (const source of candidates) {
                const branch = [...path, { goal, source: source.id }];
                if (usedSources.has(source.id)) {
                    onSkip?.(branch, 'repeated-source');
                    continue;
                }
                if (unavailable?.(goal, source)) {
                    onSkip?.(branch, 'source-unavailable');
                    continue;
                }
                const missing = source.requires?.find(requirement => !met(requirement));
                if (!missing) return { goal, source, path: branch };
                usedSources.add(source.id);
                try {
                    const step = visit(missing, branch);
                    if (step) return step;
                } finally {
                    usedSources.delete(source.id);
                }
            }
        } finally {
            goals.delete(id);
        }
    }

    return visit(goal, []);
}
