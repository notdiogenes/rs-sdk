import { expect, test } from 'bun:test';
import { acceptsAdapterRelease, checkAdapterRelease } from './adapter-compatibility';
import { plannerRollout, type Saved } from './planner-rollout';

const old = 'a'.repeat(40);
const head = 'b'.repeat(40);
const solver = 'sdk/navgrid/planner-engine.ts';
const canifis = ['sdk/navgrid/travel-capabilities.ts', 'sdk/execution-context.ts', 'sdk/index.ts'];
function fixture(changes: string[], saved: Saved = { good: old }, free = 900) {
    const launches: string[] = [];
    const source = {
        head: async () => head,
        changedPaths: async (a: string, b: string) => a === b ? [] : changes,
        toolkitTransportCatalog: async () => '[]',
        pinToolkitPlanner: async (path: string) => ({ path, async release() {} }),
    };
    const rollout = plannerRollout({
        source, saved, save: next => { saved = next; }, available: () => free * 1024 ** 2,
        async launch(_, revision) {
            launches.push(revision);
            return {
                live: () => true, install: async () => true, async close() {},
                async request() {
                    if (revision === head) return new Response(null, { status: 503 });
                    return Response.json({ id: 1, plan: [{ waypoints: [{ x: 3222, z: 3218 }] }] });
                },
            };
        },
    });
    return { rollout, launches, source, state: () => saved };
}

test('a saved rejection for a quest capability change cannot pin tasks or restart the solver', async () => {
    const { rollout, launches, source, state } = fixture(canifis, { good: old, rejected: head });
    await rollout.check();
    expect(launches).toEqual([old]);
    expect(rollout.status()).toBe('');
    expect(state().rejected).toBeUndefined();
    const task = await rollout.taskRevision();
    expect(task).toBe(head);
    expect(acceptsAdapterRelease(await checkAdapterRelease(source, head, task), head, task)).toBeTrue();
    expect(acceptsAdapterRelease(await checkAdapterRelease(source, old, task), old, task)).toBeFalse();
});

test('low memory defers a new solver without reverting tasks', async () => {
    const { rollout, launches } = fixture([solver], { good: old }, 180);
    await rollout.check();
    expect(launches).toEqual([old]);
    expect(rollout.status()).toContain('waiting for memory');
    expect(await rollout.taskRevision()).toBe(head);
});

test('failed probe restores only the working planner and keeps its reason across a restart', async () => {
    const first = fixture([solver]);
    await first.rollout.check();
    expect(first.launches).toEqual([old, head, old]);
    expect(first.state()).toMatchObject({ good: old, rejected: head, reason: 'startup or route probe failed' });
    const restart = fixture([solver], first.state());
    await restart.rollout.check();
    expect(restart.launches).toEqual([old]);
    expect(restart.rollout.available()).toBeTrue();
    expect(restart.rollout.status()).toContain('startup or route probe failed');
    expect(await restart.rollout.taskRevision()).toBe(head);
});
