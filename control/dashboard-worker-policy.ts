import { isTaskPolicy, type DashboardTaskPolicy } from './dashboard-task-policy-contract';
import { handleWorkerRequest } from './dashboard-worker-api';

// Old worker processes expect plan policy and the request handler in one module.
export * from './dashboard-task-policy';
export type { DashboardWorkerUpdates, WorkerRelease, TaskRelease } from './dashboard-task-policy-contract';
export { handleWorkerRequest };

export type DashboardWorkerPolicy = DashboardTaskPolicy & { handleWorkerRequest: typeof handleWorkerRequest };

export function isWorkerPolicy(value: unknown): value is DashboardWorkerPolicy {
    return isTaskPolicy(value) && typeof (value as Partial<DashboardWorkerPolicy>).handleWorkerRequest === 'function';
}
