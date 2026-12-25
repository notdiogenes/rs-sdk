import type { DashboardWorkerUpdates, WorkerRelease } from './dashboard-task-policy-contract';
import type { ActiveTaskUpdate } from './dashboard-task-update';

// The adapter imports the pinned task's own modules. Only the boundary between
// those modules and the live process must match. Compare committed paths, never
// the mutable checkout (the worker can outlive many Git updates).
const boundary = new Set([
    'control/adapter-compatibility.ts', 'control/fleet-task.ts', 'control/shared-entry.ts', 'control/shared-tasks.ts',
    'control/dashboard-runtime-pools.ts', 'control/dashboard-task-policy-contract.ts',
    'control/dashboard-task-update.ts', 'control/tasks/update-checkpoint.ts', 'control/fletching-selection.ts',
    'sdk/execution-context.ts', 'sdk/local-sdk-frames.ts', 'sdk/index.ts', 'sdk/runner.ts',
    'control/fleet-gateway.ts', 'sdk/state-stream.ts', 'sdk/chunking.ts', 'sdk/chat-history.ts',
    'sdk/types.ts', 'sdk/fleet-telemetry.ts', 'sdk/audit-trace.ts',
    'server/webclient/src/lite/pool.ts', 'server/webclient/src/lite/native-session.ts',
]);
const commit = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
type Source = Pick<DashboardWorkerUpdates, 'changedPaths'>;
export type AdapterCheck = { runtime: string; task: string; issue?: 'dependencies' | 'unverified' };
export type AdapterPlacement = {
    mode: 'adapter' | 'sdk' | 'dedicated';
    reason?: string;
    restartRequired?: true;
    runtime?: string;
    task?: string;
};

export async function checkAdapterRelease(source: Source | undefined, runtime?: string, task?: string): Promise<AdapterCheck | undefined> {
    if (!runtime || !task) return;
    const check = { runtime, task };
    if (!commit.test(runtime) || !commit.test(task)) return { ...check, issue: 'unverified' };
    if (runtime === task) return check;
    try {
        const changes = await source?.changedPaths?.(runtime, task);
        if (changes && changes.every(path => typeof path === 'string')) {
            const mismatch = changes.some(path => boundary.has(path) ||
                (path.startsWith('server/gateway/') && !path.endsWith('.test.ts') && /\.(?:[cm]?[jt]s|json|lock)$/.test(path)));
            return mismatch ? { ...check, issue: 'dependencies' } : check;
        }
    } catch { /* A missing Git object cannot prove compatibility. */ }
    return { ...check, issue: 'unverified' };
}

export function acceptsAdapterRelease(check: AdapterCheck | undefined, runtime?: string, task?: string) {
    if (!runtime || !task || !commit.test(runtime) || !commit.test(task)) return false;
    if (!check) return runtime === task;
    return check.runtime === runtime && check.task === task && !check.issue;
}

export function releaseIssue(check?: AdapterCheck) {
    return check?.issue === 'dependencies' ? 'Shared adapter dependencies changed' : 'Adapter compatibility unverified';
}

/** Apply the same gate in the Updates view and the controller before requesting any stop. */
export async function adapterUpdateBlock(running: ActiveTaskUpdate, release: WorkerRelease, source?: Source) {
    const placement = running.placement;
    if (placement?.mode !== 'adapter' && !placement?.restartRequired) return;
    if (running.script && running.activity && (!release.value.isActivity(running.activity) ||
        release.value.activity(running.activity).script !== running.script)) {
        return 'The shared activity entry point changed. Restart the bot runtime to align releases.';
    }
    const check = await checkAdapterRelease(source, placement.runtime, release.revision);
    if (!check || check.issue) return releaseIssue(check) + '. Restart the bot runtime to align releases.';
}
