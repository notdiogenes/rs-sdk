export interface RequirementSource<Goal, Work> {
    id: string;
    requires?: readonly Goal[];
    work: Work;
}

/** Return the first executable step toward a goal using the caller's ranked sources. */
export function nextRequirement<Goal, Work>(
    goal: Goal,
    { key, met, sources }: {
        key(goal: Goal): string;
        met(goal: Goal): boolean;
        sources(goal: Goal, usedSources: ReadonlySet<string>): readonly RequirementSource<Goal, Work>[];
    },
): { goal: Goal; source: RequirementSource<Goal, Work> } | undefined {
    const goals = new Set<string>();
    const usedSources = new Set<string>();

    function visit(goal: Goal): { goal: Goal; source: RequirementSource<Goal, Work> } | undefined {
        const id = key(goal);
        if (goals.has(id) || met(goal)) return;
        goals.add(id);
        try {
            for (const source of sources(goal, usedSources)) {
                if (usedSources.has(source.id)) continue;
                const missing = source.requires?.find(requirement => !met(requirement));
                if (!missing) return { goal, source };
                usedSources.add(source.id);
                try {
                    const step = visit(missing);
                    if (step) return step;
                } finally {
                    usedSources.delete(source.id);
                }
            }
        } finally {
            goals.delete(id);
        }
    }

    return visit(goal);
}
