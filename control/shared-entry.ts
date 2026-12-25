import { basename, dirname, isAbsolute, join, sep } from 'node:path';
import { activity, isActivity } from './dashboard-task-catalog';

// The controller binds the activity to its selected policy. The pinned adapter
// independently checks that pair against its own catalog before importing code.
export type TaskBinding = { id: string; script: string };

export function taskControlDirectory(script: string, revision?: string, configDir?: string) {
    if (script === join(import.meta.dir, 'bench/active-fleet-worker.ts')) return import.meta.dir;
    const index = script.lastIndexOf(sep + 'tasks' + sep);
    if (index < 0) return;
    const control = script.slice(0, index);
    if (control === import.meta.dir) return control;
    if (!revision || !configDir || !isAbsolute(configDir) || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(revision)) return;
    const root = dirname(control);
    if (dirname(root) !== join(dirname(configDir), 'rs-sdk-public-status', 'task-snapshots') ||
        !new RegExp('^\\.fleet-tasks-' + revision + '-[a-zA-Z0-9]{6}$').test(basename(root)) ||
        control !== join(root, 'control')) return;
    return control;
}

export function sharedEntry(script: unknown, env: Record<string, string | undefined>, revision?: string, configDir?: string,
    binding?: TaskBinding) {
    if (typeof script !== 'string' || !env || env.RS_ACTIVITY_AUDIT !== '1' || !env.RS_PATHFINDING_SOCKET ||
        !env.RS_TOOLKIT_PLANNER_SOCKET || !/^ws:\/\/127\.0\.0\.1:\d+\/gateway$/.test(env.GATEWAY_URL ?? '')) return;
    const control = taskControlDirectory(script, revision, configDir);
    if (!control) return;
    if (!binding && script === join(import.meta.dir, 'bench/active-fleet-worker.ts') && env.RS_BENCH_ROLE) return 'bench';
    const id = env.RS_ACTIVITY;
    if (!id || (binding && binding.id !== id)) return;
    const file = binding?.script ?? (isActivity(id) ? activity(id).script : undefined);
    if (!file || !/^[a-z0-9-]+(?:\/[a-z0-9-]+)*\.ts$/.test(file) || script !== join(control, 'tasks', file)) return;
    return file;
}
