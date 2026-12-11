import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { ScriptContext } from '../../sdk/runner';
import { nextRequirement } from '../requirements';
import { TaskUpdateAccepted, type TaskCheckpoint } from './update-checkpoint';

export type ItemSupplySource = {
    id: string;
    acquire(missing: number): Promise<unknown>;
    unavailable?(): string | undefined;
    recover?(error: unknown): boolean;
};

type ItemSupplyOptions = {
    name: string;
    itemId?: number;
    target?: number;
    count(): number;
    sources: readonly ItemSupplySource[];
    checkpoint?: TaskCheckpoint;
};

/**
 * Try ranked providers against an observed shortage. Each provider owns its
 * local interactions, including waiting for a known respawn or restock.
 */
export async function resolveItemSupply(ctx: ScriptContext, {
    name, itemId, target = 1, count, sources, checkpoint,
}: ItemSupplyOptions) {
    if (!Number.isSafeInteger(target) || target < 0) throw new Error('Invalid target for ' + name);
    const used = new Set<string>();
    const skipped = new Set<string>();
    const ranked = sources.map(source => ({ ...source, work: source.acquire }));
    const failures: { source: string; reason: string }[] = [];
    const details = { goal: name, itemId, target };
    const entry = ctx.sdk.getState?.()?.player;
    const lifeId = entry?.lifeId;
    let source: string | undefined;
    function read() {
        throwIfExecutionAborted();
        const current = ctx.sdk.getState?.();
        if (entry && (current?.inGame === false || !current?.player || current.player.isDead ||
            current.player.lifeId !== lifeId || (ctx.sdk.getStateAge?.() ?? 0) > 10_000)) {
            throw new Error('Item supply requires fresh state from the same living player.');
        }
        return count();
    }
    let held = read();
    while (held < target) {
        const reasons = new Map<string, string>();
        const step = nextRequirement(name, {
            key: goal => goal,
            met: () => held >= target,
            sources: () => ranked,
            unavailable: (_goal, candidate) => {
                if (used.has(candidate.id)) return true;
                const reason = candidate.unavailable?.();
                if (reason === undefined) return false;
                reasons.set(candidate.id, reason);
                return true;
            },
            onSkip(path) {
                const id = path.at(-1)?.source;
                if (!id || skipped.has(id) || !reasons.has(id)) return;
                skipped.add(id);
                auditEvent('decision', 'requirement-source-skipped', { ...details, path, source: id, reason: reasons.get(id) });
            },
        });
        if (!step) break;
        const provider = step.source;
        used.add(provider.id);
        const before = held;
        const requested = target - before;
        let reason: string | undefined;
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
        if (acquired > 0) source = provider.id;
        else {
            reason ??= 'No item gain observed';
            failures.push({ source: provider.id, reason });
        }
        auditEvent(acquired > 0 ? 'milestone' : 'setback', 'requirement-source-outcome', {
            ...details, path: step.path, source: provider.id, before, requested, after: held, acquired, remaining,
            outcome: !remaining ? 'complete' : acquired > 0 ? 'partial' : 'failed', reason,
        });
        if (remaining) {
            await checkpoint?.();
            held = read();
        }
    }
    return { count: held, shortage: Math.max(0, target - held), source, failures };
}
