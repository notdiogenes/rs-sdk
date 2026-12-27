import { requireFreshSupply } from './supply-freshness';
import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { ScriptContext } from '../../sdk/runner';
import { nextRequirement, routeCost, type RouteCost } from '../requirements';
import { TaskUpdateAccepted, type TaskCheckpoint } from './update-checkpoint';

export type ItemSupplySource = {
    id: string;
    /** Consecutive priced alternatives compete after earlier mandatory checks. */
    estimate?(missing: number): RouteCost;
    acquire(missing: number): Promise<unknown>;
    unavailable?(): string | undefined;
    recover?(error: unknown): boolean;
    /** Only for verified incremental sources that can be safely repeated. */
    repeatPartial?: boolean;
};

type ItemSupplyOptions = {
    name: string;
    itemId?: number;
    target?: number;
    count(): number;
    sources: readonly ItemSupplySource[];
    checkpoint?: TaskCheckpoint;
    weights?: RouteCost;
};

/**
 * Try ranked providers against an observed shortage. Each provider owns its
 * local interactions, including waiting for a known respawn or restock.
 */
export async function resolveItemSupply(ctx: ScriptContext, {
    name, itemId, target = 1, count, sources, checkpoint, weights,
}: ItemSupplyOptions) {
    if (!Number.isSafeInteger(target) || target < 0) throw new Error('Invalid target for ' + name);
    const used = new Set<string>();
    const skipped = new Set<string>();
    const candidates = sources.map(source => ({ ...source, work: source.acquire }));
    const excluded = new Map<string, string>();
    const failures: { source: string; reason: string }[] = [];
    const details = { goal: name, itemId, target };
    const entry = ctx.sdk.getState?.()?.player;
    const lifeId = entry?.lifeId;
    let source: string | undefined;
    function read() {
        throwIfExecutionAborted();
        const current = ctx.sdk.getState?.();
        if (entry && (current?.inGame === false || !current?.player || current.player.isDead ||
            current.player.lifeId !== lifeId)) {
            throw new Error('Item supply requires fresh state from the same living player.');
        }
        if (entry) requireFreshSupply(ctx.sdk.getStateAge?.() ?? 0, 'Item supply requires fresh state from the same living player.');
        return count();
    }
    let held = read();
    while (held < target) {
        const ranked: typeof candidates = [];
        const quotes: { id: string; estimate: RouteCost; score: number }[] = [];
        // Inspect each group only when it is eligible to run. The bank may
        // satisfy the entire need before a shop quote is available.
        for (let i = 0; i < candidates.length && !ranked.length;) {
            const start = i++;
            if (candidates[start]!.estimate) while (candidates[i]?.estimate) i++;
            for (const candidate of candidates.slice(start, i)) {
                if (used.has(candidate.id)) continue;
                const reason = candidate.unavailable?.();
                if (reason !== undefined) {
                    excluded.set(candidate.id, reason);
                    if (!skipped.has(candidate.id)) {
                        skipped.add(candidate.id);
                        auditEvent('decision', 'requirement-source-skipped', { ...details, source: candidate.id,
                            path: [{ goal: name, source: candidate.id }], reason });
                    }
                    continue;
                }
                excluded.delete(candidate.id);
                if (candidate.estimate) {
                    const estimate = candidate.estimate(target - held);
                    quotes.push({ id: candidate.id, estimate, score: routeCost(candidate.id, estimate, weights) });
                }
                ranked.push(candidate);
            }
        }
        if (quotes.length) {
            const scores = new Map(quotes.map(q => [q.id, q.score]));
            ranked.sort((a, b) => scores.get(a.id)! - scores.get(b.id)!);
            auditEvent('decision', 'requirement-source-cost', { ...details, quotes, selected: ranked[0]!.id });
        }
        held = read();
        const step = nextRequirement(name, {
            key: goal => goal, met: () => held >= target, sources: () => ranked,
        });
        if (!step) break;
        const provider = step.source;
        used.add(provider.id);
        const before = held;
        const requested = target - before;
        let reason: string | undefined;
        auditEvent('decision', 'requirement-source', { ...details, need: provider.id, source: provider.id,
            path: step.path, before, requested });
        try {
            await provider.work(requested);
        } catch (error) {
            read();
            if (error instanceof TaskUpdateAccepted) throw error;
            reason = error instanceof Error ? error.message : String(error);
            if (!provider.recover?.(error)) {
                auditEvent('failure', 'requirement-source-outcome', {
                    ...details, path: step.path, source: provider.id, before, requested, outcome: 'failed', reason,
                });
                throw error;
            }
        }
        held = read();
        const acquired = held - before;
        const remaining = Math.max(0, target - held);
        if (acquired > 0) {
            source = provider.id;
            if (remaining && !reason && provider.repeatPartial) used.delete(provider.id);
        }
        else {
            reason ??= 'No item gain observed';
            failures.push({ source: provider.id, reason });
        }
        auditEvent(acquired > 0 ? 'milestone' : 'setback', 'requirement-source-outcome', {
            ...details, need: provider.id, path: step.path, source: provider.id, before, requested, after: held, acquired, remaining,
            outcome: !remaining ? 'complete' : acquired > 0 ? 'partial' : 'failed', reason,
        });
        if (remaining) {
            await checkpoint?.();
            held = read();
        }
    }
    const blocker = held >= target ? undefined : [
        ...failures.map(f => f.source + ' (' + f.reason + ')'),
        ...[...excluded].map(([id, reason]) => id + ' (' + reason + ')'),
        ...[...used].filter(id => !failures.some(f => f.source === id)).map(id => id + ' (partial)'),
    ].join(', ') || 'no registered source';
    auditEvent(blocker ? 'failure' : 'milestone', blocker ? 'requirement-blocked' : 'requirement-satisfied', {
        ...details, source, carried: held, remaining: Math.max(0, target - held), blocker,
    });
    return { count: held, ...(blocker && { blocker }), shortage: Math.max(0, target - held), source, failures };
}
