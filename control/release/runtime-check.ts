import { execFileSync } from 'node:child_process';
import { relative, resolve } from 'node:path';
import { adapterInputs, snapshotProtocol } from '../adapter-release';
import { checkAdapterRelease } from '../adapter-compatibility';
import { toolkitPlannerInputChanged, transportPath } from '../planner-rollout';

const root = resolve(import.meta.dir, '../..');
function run(command: string, ...args: string[]) {
    return execFileSync(command, args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
}
function commit(ref: string) {
    return run('git', 'rev-parse', '--verify', '--end-of-options', ref + '^{commit}').trim();
}
function changes(base: string, tree: string) {
    return run('git', 'diff', '--no-renames', '--name-only', '-z', base, tree, '--').split('\0').filter(Boolean);
}

function workerInputs() {
    const files = run('bash', 'control/dashboard-revision.sh', root + '/control', '-', 'inputs', 'worker');
    const paths = new Set(files.split('\0').filter(Boolean).map(file => relative(root, file)));
    if (!paths.has('control/dashboard-worker.ts')) throw Error('No Fleet Desk worker inventory');
    return paths;
}

// Dynamic inputs can disappear from the checkout on deletion or rename.
// The split runtime also loads these owners outside the legacy stamp.
function owned(path: string, inputs: Set<string>) {
    return inputs.has(path) || /^control\/(planner-rollout|planner-inputs|dashboard-native-routes|fleet-health)\.ts$/.test(path) ||
        /^server\/lite-rust\/src\/.*\.rs$/.test(path) || path.startsWith('sdk/native-pathfinder/src/') ||
        /^sdk\/pathfinding[^/]*\.ts$/.test(path) || /^server\/webclient\/src\/lite\/native-[^/]+(?<!\.test)\.ts$/.test(path);
}

export async function impact(base: string, target: string, runtimePaths: string[], plannerPaths = runtimePaths) {
    const inputs = workerInputs();
    const adapter: string[] = [];
    // Ask the production check about each changed path to name the blockers.
    // The source supplies this exact path instead of reading a mutable checkout.
    const shared = adapterInputs(runtimePaths, snapshotProtocol);
    for (const path of shared) {
        const result = await checkAdapterRelease({ changedPaths: async () => [path] }, base, target);
        if (result?.issue === 'dependencies') adapter.push(path);
        else if (!result || result.issue) throw Error('Could not verify ' + path);
    }
    const solver = plannerPaths.filter(path => path !== transportPath && toolkitPlannerInputChanged(path));
    const runtime = shared.filter(path => owned(path, inputs) && !adapter.includes(path) &&
        !solver.includes(path) && !path.startsWith('sdk/navgrid/'));
    return { adapter, solver, runtime, catalog: plannerPaths.includes(transportPath) };
}

export async function check(base: string, target: string, plannerBase = base) {
    const runtime = commit(base);
    const planner = commit(plannerBase);
    const tree = target === '--staged' ? run('git', 'write-tree').trim() : commit(target);
    console.log('Comparing candidate', tree, 'with runtime', runtime, 'and planner', planner);
    const paths = changes(runtime, tree);
    const report = await impact(runtime, tree, paths, planner === runtime ? paths : changes(planner, tree));
    for (const [label, files] of [
        ['Shared adapter boundary', report.adapter],
        ['Planner replacement', report.solver],
        ['Resident worker inputs', report.runtime],
    ] as const) console.log(label, files.length ? files.map(f => JSON.stringify(f)).join(', ') : 'unchanged');
    if (report.catalog) console.log('Transport catalog changed. Verify a live catalog update in the local planner tests.');
    return report.adapter.length + report.solver.length + report.runtime.length === 0;
}

if (import.meta.main) {
    try {
        const [base, target = 'HEAD', planner, ...rest] = process.argv.slice(2);
        if (!base || rest.length) throw Error('Usage: bun control/release/runtime-check.ts BASE [HEAD|--staged|COMMIT] [PLANNER_BASE]');
        if (!await check(base, target, planner)) {
            console.log('Review the listed changes against active pins. See control/README.md for checkpoint recovery.');
        } else console.log('No adapter, resident runtime or solver changes detected in this comparison.');
    } catch (error) {
        console.error('Runtime compatibility unverified.', error instanceof Error ? error.message : error);
        process.exitCode = 2;
    }
}
