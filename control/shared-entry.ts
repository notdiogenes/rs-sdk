import { isFletchingTask } from './fletching-selection';
import { basename, dirname, isAbsolute, join } from 'node:path';

// The pool and child both check the exact checkout or the selected
// revision in Fleet Desk's private task cache. A filename alone never opts in.
export function taskControlDirectory(script: string, revision?: string, configDir?: string) {
    const control = dirname(dirname(script));
    if (control === import.meta.dir) return control;
    if (!revision || !configDir || !isAbsolute(configDir) || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(revision)) return;
    const root = dirname(control);
    if (dirname(root) !== join(dirname(configDir), 'rs-sdk-public-status', 'task-snapshots') ||
        !new RegExp('^\\.fleet-tasks-' + revision + '-[a-zA-Z0-9]{6}$').test(basename(root)) ||
        control !== join(root, 'control')) return;
    return control;
}

export function sharedEntry(script: unknown, env: Record<string, string | undefined>, revision?: string, configDir?: string) {
    if (typeof script !== 'string' || !env || env.RS_ACTIVITY_AUDIT !== '1' || !env.RS_PATHFINDING_SOCKET ||
        !env.RS_TOOLKIT_PLANNER_SOCKET || !/^ws:\/\/127\.0\.0\.1:\d+\/gateway$/.test(env.GATEWAY_URL ?? '')) return;
    const control = taskControlDirectory(script, revision, configDir);
    if (!control) return;
    if (script === join(control, 'tasks/fish-sharks.ts')) return 'fishing';
    if (script === join(control, 'tasks/train-cows.ts')) return 'cows';
    if (script === join(control, 'tasks/train-hill-giants.ts') && env.RS_ACTIVITY === 'train-hill-giants') return 'hill-giants';
    if (script === join(control, 'tasks/train-artisan.ts') &&
        (env.RS_ACTIVITY === 'train-fletching' || isFletchingTask(env.RS_ACTIVITY ?? '')) &&
        (!env.RS_ACTIVITY_SKILL || env.RS_ACTIVITY_SKILL === 'Fletching')) return 'fletching';
    if (script === join(control, 'tasks/pickpocket.ts')) return 'pickpocket';
    if (script === join(import.meta.dir, 'bench/active-fleet-worker.ts') && env.RS_BENCH_ROLE) return 'bench';
}
