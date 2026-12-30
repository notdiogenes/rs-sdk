import { expect, test } from 'bun:test';
import { impact } from './runtime-check';

const baseline = 'a'.repeat(40);
const release = 'b'.repeat(40);
const compare = (paths: string[], planner?: string[]) => impact(baseline, release, paths, planner);
const compatible = { adapter: [], solver: [], runtime: [], catalog: false };

test('ordinary task work, client route execution and documentation stay on the running release', async () => {
    expect(await compare(['control/tasks/adventure.ts', 'sdk/navgrid/travel-executor.ts',
        'sdk/navgrid/travel-capabilities.ts', 'sdk/navgrid/planner-client.ts',
        'server/gateway/traffic.test.ts', 'control/README.md'])).toEqual(compatible);
    expect(await compare(['sdk/navgrid/transports.json'])).toEqual({ ...compatible, catalog: true });
});

test('the ring fix reports a planner replacement independently of adapter compatibility', async () => {
    const runtime = ['sdk/actions.ts', 'control/dashboard-command-actions.ts'];
    const solver = ['sdk/navgrid/teleport-dialog.ts', 'sdk/navgrid/teleports.ts'];
    expect(await compare([...runtime, ...solver, 'control/tasks/adventure.ts', 'sdk/navgrid/travel-executor.ts']))
        .toEqual({ ...compatible, runtime, solver });
});

test('shared interfaces and gateway changes require an aligned release', async () => {
    const adapter = ['sdk/index.ts', 'control/shared-entry.ts', 'server/gateway/traffic.ts', 'sdk/types.ts'];
    expect(await compare(adapter)).toEqual({ ...compatible, adapter });
});

test('an older planner and a newer runtime use separate comparisons', async () => {
    const solver = ['sdk/navgrid/planner-engine.ts'];
    expect(await compare(['control/tasks/pickpocket.ts'], solver)).toEqual({ ...compatible, solver });
    expect(await compare(solver, [])).toEqual(compatible);
});

test('removals from dynamic worker directories and protocol changes remain visible', async () => {
    const runtime = ['server/lite-rust/src/deleted.rs', 'sdk/native-pathfinder/src/deleted.rs',
        'server/webclient/src/lite/native-deleted.ts', 'control/dashboard-runtime-transport.ts', 'control/planner-rollout.ts'];
    expect(await compare(runtime)).toEqual({ ...compatible, runtime });
});

test('unknown baselines cannot pass as an empty comparison', () => {
    const result = Bun.spawnSync([process.execPath, 'control/release/runtime-check.ts', 'missing-fleet-ref-for-test', 'HEAD'],
        { stderr: 'pipe', stdout: 'pipe' });
    expect(result.exitCode).toBe(2);
    expect(result.stderr.toString()).toContain('compatibility unverified');
});

test('runner and fleet entry helpers are snapshot-local after protocol activation', async () => {
    const local = ['sdk/runner.ts', 'control/fleet-task.ts'];
    expect(await compare(local)).toEqual(compatible);
    expect(await compare([...local, 'sdk/execution-context.ts'])).toEqual({ ...compatible, adapter: ['sdk/execution-context.ts'] });
    const protocol = 'control/adapter-release.ts';
    expect(await compare([...local, protocol])).toEqual({ ...compatible, adapter: local, runtime: [protocol] });
});
