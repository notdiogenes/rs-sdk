import type { checkStepCompatibility, evaluateFinish, evaluateStep, finished, nextWork } from './dashboard-plan';
import type { activity, activityIds, isActivity } from './dashboard-task-catalog';
import type { taskEnvironment } from './dashboard-task-policy';

// Increment when the hot-loaded policy needs a different runtime contract.
export const workerPolicyVersion = 4;

export type DashboardTaskPolicy = {
    workerPolicyVersion: typeof workerPolicyVersion;
    finishRulesVersion?: number;
    activity: typeof activity;
    activityIds: typeof activityIds;
    isActivity: typeof isActivity;
    finished: typeof finished;
    nextWork: typeof nextWork;
    evaluateFinish?: typeof evaluateFinish;
    evaluateStep?: typeof evaluateStep;
    checkStepCompatibility: typeof checkStepCompatibility;
    taskEnvironment: typeof taskEnvironment;
};

export type WorkerRelease = { revision: string | undefined; value: DashboardTaskPolicy };
export type TaskRelease = {
    revision: string | undefined;
    path: string;
    sha: string | null;
    retain?(): () => Promise<void>;
    release(): Promise<void>;
};

export type DashboardWorkerUpdates = {
    load(): Promise<WorkerRelease>;
    current(): DashboardTaskPolicy;
    pinTask(revision: string | undefined, script: string): Promise<TaskRelease>;
    changedPaths?(from: string, to: string): Promise<readonly string[]>;
};

export function isTaskPolicy(value: unknown): value is DashboardTaskPolicy {
    if (!value || typeof value !== 'object') return false;
    const policy = value as Partial<DashboardTaskPolicy>;
    return policy.workerPolicyVersion === workerPolicyVersion && Array.isArray(policy.activityIds) &&
        typeof policy.activity === 'function' && typeof policy.isActivity === 'function' &&
        typeof policy.finished === 'function' && typeof policy.nextWork === 'function' &&
        (policy.evaluateFinish === undefined || typeof policy.evaluateFinish === 'function') &&
        (policy.evaluateStep === undefined || typeof policy.evaluateStep === 'function') &&
        typeof policy.checkStepCompatibility === 'function' && typeof policy.taskEnvironment === 'function';
}
