import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { plannerRollout, transportPath, type Saved, type Service } from './planner-rollout';

function fixture(saved?: Saved) {
    const changes: Record<string, string> = { a: 'one', b: 'two', c: 'three', docs: 'two', catalog: 'one' };
    const f = {
        head: 'a', free: 800, log: [] as string[], live: 0, peak: 0, failed: '', low: '', badStart: '',
        gate: undefined as Promise<void> | undefined, catalog: '', saved, crash: () => {},
        draining: Promise.withResolvers<void>(), started: Promise.withResolvers<void>(),
    };
    const rollout = plannerRollout({
        saved, save(value) { f.saved = value; }, available: () => f.free * 1024 ** 2,
        changed(value) { if (value.includes('finishing active')) f.draining.resolve(); },
        source: {
            head: async () => f.head,
            async changedPaths(a, b) {
                if (a === b) return [];
                return changes[a] !== changes[b] ? ['sdk/navgrid/planner-engine.ts']
                    : [a === 'catalog' || b === 'catalog' ? transportPath : 'control/README.md'];
            },
            async pinToolkitPlanner(id) {
                return { path: id, async release() { f.log.push('release ' + id); } };
            },
            async toolkitTransportCatalog(revision) { return revision; },
        },
        async launch(_, revision) {
            f.log.push('start ' + revision);
            if (f.badStart === revision) throw Error('Failed start');
            f.peak = Math.max(f.peak, ++f.live);
            if (f.low === revision) f.free = 204;
            let live = true;
            f.crash = () => { if (live) f.live--; live = false; };
            const close = f.crash;
            const service: Service = {
                live: () => live,
                async request(request) {
                    if (request.method === 'GET') {
                        f.started.resolve();
                        await f.gate;
                        assert.ok(live);
                        return new Response(revision);
                    }
                    const { id, to } = await request.json() as { id: number; to: object };
                    return Response.json({ id, plan: [{ waypoints: [f.failed === revision ? {} : to] }] });
                },
                async install(value) { f.catalog = value; return true; },
                async close() {
                    await Promise.resolve();
                    f.log.push('stop ' + revision);
                    if (f.low === revision) f.free = 780;
                    close();
                },
            };
            return service;
        },
    });
    return { f, rollout, route: () => rollout.request(new Request('http://planner/route')) };
}

test('drains an in-flight search and admits nine clients on one verified replacement', async () => {
    const { f, rollout, route } = fixture();
    await rollout.check();
    const hold = Promise.withResolvers<void>();
    f.gate = hold.promise;
    const running = route();
    await f.started.promise;
    f.head = 'b';
    assert.equal(await rollout.taskRevision(), 'a');
    const pending = Promise.all(Array.from({ length: 9 }, () => rollout.check()));
    await f.draining.promise;
    assert.match(rollout.status(), /Updating route planner/);
    for (let i = 0; i < 9; i++) assert.equal((await route()).headers.get('X-Fleet-Planner'), 'updating');
    assert.deepEqual(f.log, ['start a']);
    hold.resolve();
    assert.equal(await (await running).text(), 'a');
    await pending;
    assert.deepEqual(f.log, ['start a', 'stop a', 'start b', 'release a']);
    assert.equal(f.peak, 1);
    assert.equal(await rollout.taskRevision(), 'b');
    for (let i = 0; i < 9; i++) assert.equal(await (await route()).text(), 'b');
});

test('pressure before drain preserves service and pressure during startup restores it without thrashing', async () => {
    const { f, rollout, route } = fixture();
    await rollout.check();
    f.head = 'b';
    f.free = 204;
    await rollout.check();
    assert.equal(await (await route()).text(), 'a');
    assert.deepEqual(f.log, ['start a']);
    f.free = 659;
    f.low = 'b';
    await rollout.check();
    await rollout.check();
    assert.equal(await rollout.taskRevision(), 'a');
    assert.equal(f.peak, 1);
    assert.deepEqual(f.log, ['start a', 'stop a', 'start b', 'stop b', 'start a', 'release b']);
    assert.equal(await (await route()).text(), 'a');
    f.head = 'c';
    await rollout.check();
    assert.equal(await (await route()).text(), 'c');
});

for (const failure of ['failed', 'badStart'] as const) {
    test('rollback survives restart and unrelated pushes after ' + failure, async () => {
        const { f, rollout, route } = fixture();
        await rollout.check();
        f.head = f[failure] = 'b';
        await rollout.check();
        assert.equal(await (await route()).text(), 'a');
        assert.equal(f.live, 1);
        assert.equal(f.peak, 1);
        assert.equal(f.saved?.rejected, 'b');
        const restored = fixture(f.saved);
        restored.f.head = 'docs';
        await restored.rollout.check();
        assert.deepEqual(restored.f.log, ['start a']);
        assert.equal(await restored.rollout.taskRevision(), 'a');
        restored.f.head = 'c';
        await restored.rollout.check();
        assert.equal(await (await restored.route()).text(), 'c');
    });
}
test('catalog changes reuse the solver and replay on worker loss', async () => {
    const { f, rollout } = fixture();
    await rollout.check();
    f.head = 'catalog';
    await rollout.check();
    assert.equal(f.catalog, 'catalog');
    assert.deepEqual(f.log, ['start a']);
    f.crash();
    f.catalog = '';
    await rollout.check();
    assert.equal(f.catalog, 'catalog');
    assert.equal(f.live, 1);
    assert.equal(f.peak, 1);
});
