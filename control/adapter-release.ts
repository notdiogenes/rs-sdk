import { adapterUpdateBlock as legacyBlock, checkAdapterRelease as legacyCheck } from './adapter-compatibility';
import type { DashboardWorkerUpdates, WorkerRelease } from './dashboard-task-policy-contract';
import type { ActiveTaskUpdate } from './dashboard-task-update';

type Source = Pick<DashboardWorkerUpdates, 'changedPaths'>;
export const snapshotProtocol = 1;
export type AdapterRun = ActiveTaskUpdate & { snapshotProtocol?: number };

// runPinnedActivity imports both sides of the script/runner call from the same
// immutable snapshot. Neither module supplies the resident execution context,
// local frames, gateway, SDK wire format, or checkpoint messages.
const snapshotOnly = new Set(['control/fleet-task.ts', 'sdk/runner.ts']);
export function adapterInputs(paths: readonly string[], protocol?: number) {
    // An older task tree lacks this module. Use the original boundary whenever
    // either endpoint predates or differs from the resident protocol.
    if (protocol !== snapshotProtocol || paths.includes('control/adapter-release.ts')) return paths;
    return paths.filter(path => !snapshotOnly.has(path));
}

function inputs(source: Source | undefined, protocol?: number): Source {
    return { async changedPaths(from, to) {
        if (!source?.changedPaths) throw Error('Missing adapter comparison');
        return adapterInputs(await source.changedPaths(from, to), protocol);
    } };
}

export function checkAdapterRelease(source: Source | undefined, runtime?: string, task?: string) {
    return legacyCheck(inputs(source, snapshotProtocol), runtime, task);
}

export function adapterUpdateBlock(running: AdapterRun, release: WorkerRelease, source?: Source) {
    // A hot-loaded supervisor may be newer than the process hosting this run.
    return legacyBlock(running, release, inputs(source, running.snapshotProtocol));
}
