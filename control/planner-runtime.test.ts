import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { plannerRollout, transportPath, type Saved, type Service } from './planner-rollout';

function fixture(saved?: Saved) {
    const changes: Record<string, string> = { a: 'one', b: 'two', c: 'three', docs: 'two', catalog: 'one' };
    const f = {
        clock: 1000, busy: false, response: undefined as (() => Response) | undefined,
        head: 'a', free: 800, log: [] as string[], live: 0, peak: 0, failed: '', low: '', badStart: '',
        gate: undefined as Promise<void> | undefined, catalog: '', saved, crash: () => {},
        draining: Promise.withResolvers<void>(), started: Promise.withResolvers<void>(),
    };
    const rollout = plannerRollout({
        now: () => f.clock, overloaded: () => f.busy,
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
                    if (id !== 1 && f.response) return f.response();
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
    assert.equal(await rollout.taskRevision(), f.head);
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
    assert.equal(await rollout.taskRevision(), f.head);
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
        assert.equal(await restored.rollout.taskRevision(), restored.f.head);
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

const search = () => new Request('http://planner/route', { method: 'POST', body: JSON.stringify({ id: 2, to: { x: 42 } }) });

for (const reason of ['cpu', 'memory', 'exit', 'http', 'invalid', 'unavailable']) {
    test('post-probe rollback with nine clients and durable catalog after ' + reason, async () => {
        const { f, rollout, route } = fixture();
        await rollout.check();
        f.head = 'catalog';
        await rollout.check();
        f.head = 'b';
        await rollout.check();
        assert.equal(f.saved?.fallback?.catalog, 'catalog');
        if (reason === 'exit') f.crash();
        else if (reason === 'cpu' || reason === 'memory') {
            f.busy = reason === 'cpu';
            f.free = f.busy ? 800 : 175;
            await rollout.check();
            f.clock += 29_999;
            await rollout.check();
            assert.equal(await (await route()).text(), 'b');
            f.clock++;
        } else {
            f.response = () => reason === 'http' ? new Response('', { status: 502 })
                : reason === 'invalid' ? new Response('{')
                : Response.json({ id: 2, plan: null, reason: 'route_search_unavailable' });
            await Promise.all(Array.from({ length: 9 }, () => rollout.request(search())));
        }
        await Promise.all(Array.from({ length: 9 }, () => rollout.check()));
        assert.equal(f.peak, 1);
        assert.equal(f.live, 1);
        assert.equal(f.saved?.rejected, 'b');
        assert.equal(f.catalog, 'catalog');
        assert.equal(await (await route()).text(), 'a');
        const next = fixture(f.saved);
        next.f.head = 'docs';
        await next.rollout.check();
        assert.deepEqual(next.f.log, ['start a']);
        assert.equal(next.f.catalog, 'catalog');
    });
}

test('normal misses, canceled requests, transient pressure and isolated failures do not reject a planner', async () => {
    const { f, rollout } = fixture();
    await rollout.check();
    f.head = 'b';
    await rollout.check();
    const next = fixture(f.saved);
    next.f.head = 'b';
    await next.rollout.check();
    for (const reason of [undefined, 'search_budget_exhausted', 'insufficient_transport_funds']) {
        next.f.response = () => Response.json({ id: 2, plan: null, reason });
        for (let i = 0; i < 4; i++) await next.rollout.request(search());
    }
    next.f.response = () => new Response(null, { status: 500 });
    const abort = new AbortController();
    abort.abort();
    for (let i = 0; i < 4; i++) await next.rollout.request(new Request(search(), { signal: abort.signal }));
    for (let i = 0; i < 3; i++) {
        next.f.busy = true;
        await next.rollout.check();
        next.f.busy = false;
        next.f.clock += 1_000;
        await next.rollout.check();
        await next.rollout.request(search());
        next.f.clock += 65_000;
    }
    await next.rollout.check();
    assert.equal(next.f.saved?.good, 'b');
    assert.equal(next.f.saved?.fallback?.revision, 'a');
});

test('one stalled queue with eleven expired requests is one failure, independent stalls still roll back', async () => {
    const { f, rollout } = fixture();
    await rollout.check();
    f.head = 'b';
    await rollout.check();
    const waits = [31788, 31787, 31785, 31784, 31783, 31783, 31781, 31781, 31781, 31360, 30543];
    f.response = () => Response.json({ id: 2, plan: null, reason: 'route_search_unavailable',
        error: 'The shared toolkit planner queue timed out.',
        shared: { pid: 116544, queueMs: waits.shift() ?? 30000, searchMs: 0 } });
    const batch = await Promise.all(waits.map(() => rollout.request(search())));
    for (const reply of batch) assert.equal((await reply.json() as { reason: string }).reason, 'route_search_unavailable');
    await rollout.check();
    assert.equal(f.saved?.good, 'b');
    for (let i = 0; i < 2; i++) {
        f.clock += 30_000;
        await rollout.request(search());
        await rollout.check();
        assert.equal(f.saved?.good, i === 0 ? 'b' : 'a');
    }
    assert.equal(f.saved?.reason, 'repeated route service failures');
});

test('verified NPC reach bypasses a stalled queue only for matching geometry on the same release', async () => {
    const { f, rollout } = fixture();
    await rollout.check();
    f.head = 'b';
    await rollout.check();
    const from = { x: 2647, z: 3296, level: 0 };
    const to = { x: 2648, z: 3296, level: 0 };
    const npc = (id: number, changes = {}) => new Request('http://planner/route', { method: 'POST',
        body: JSON.stringify({ id, from, to, queuedAt: Date.now(), queueDeadline: Date.now() + 30_000,
            opts: { npcSize: 1 }, ...changes }) });
    const shared = { pid: 116544, queueMs: 2, searchMs: 0 };
    let calls = 0;
    f.response = () => {
        calls++;
        return Response.json({ id: 2, plan: null, npcStand: from, shared });
    };
    await rollout.request(npc(2));
    f.response = () => { calls++; return Response.json({ id: 3, plan: null }); };
    const hit = await (await rollout.request(npc(3))).json() as { shared: { queueMs: number } };
    assert.deepEqual(hit, { id: 3, plan: null, npcStand: from, hotTransportCatalog: true,
        shared: { ...shared, queueMs: hit.shared.queueMs, cached: true } });
    assert.equal(calls, 1);
    for (const changes of [{ to: { ...to, x: 2646 } }, { from: to, to: from }, { queueDeadline: 1 },
        { opts: { npcSize: 2 } }, { opts: { npcSize: 1, npcRange: 10 } }, { opts: {} },
        { from: { ...from, level: 1 }, to: { ...to, level: 1 } }]) await rollout.request(npc(3, changes));
    assert.equal(calls, 8);
    f.head = 'c';
    await rollout.check();
    await rollout.request(npc(3));
    assert.equal(calls, 9);
});

test('Fishing Guild and Ardougne reach checks survive a shared queue timeout and a fresh walk', async () => {
    const { handleToolkitPlannerRequest } = await import('../sdk/navgrid/planner-service');
    const { warmToolkitPlanner } = await import('../sdk/navgrid/planner-engine');
    warmToolkitPlanner();
    let saved: Saved | undefined;
    const rollout = plannerRollout({
        source: {
            head: async () => 'new',
            changedPaths: async (a, b) => a === b ? [] : ['sdk/navgrid/planner-service.ts'],
            toolkitTransportCatalog: async () => '[]',
            pinToolkitPlanner: async path => ({ path, release: async () => {} }),
        },
        saved: { good: 'old' }, save(value) { saved = value; }, available: () => 900 * 1024 ** 2,
        launch: async () => ({ live: () => true, close: async () => {}, install: async () => true,
            request: request => handleToolkitPlannerRequest(request) }),
    });
    await rollout.check();
    let serial = 10;
    async function send([x, z, dx, dz]: readonly number[], wait = 0, opts: object = { npcSize: 1 }) {
        const queuedAt = Date.now() - wait;
        const id = ++serial;
        const reply = await rollout.request(new Request('http://planner/route', {
            method: 'POST', body: JSON.stringify({ id, from: { x, z, level: 0 }, to: { x: dx, z: dz, level: 0 },
                opts, queuedAt, queueDeadline: queuedAt + 30000 }),
        }));
        const body = await reply.json() as import('../sdk/navgrid/planner-client').RouteReply;
        assert.equal(body.id, id);
        return body;
    }
    const pairs = [[2605, 3415, 2605, 3416], [2647, 3296, 2648, 3296], [2648, 3295, 2648, 3296]];
    for (const pair of pairs) assert.ok((await send(pair)).npcStand);
    const batch = (count: number, wait: number) =>
        Promise.all(Array.from({ length: count }, (_, i) => send(pairs[i % pairs.length]!, wait)));
    assert.ok((await batch(11, 31780)).every(reply => reply.shared?.queueExpired));
    await rollout.check();
    assert.equal(saved?.good, 'new');
    assert.ok((await batch(1100, 0)).every(reply => reply.shared?.cached));
    const walk = await send([2611, 3414, 2655, 3284], 0, { graph: 'v3', maxMs: 8000 });
    assert.deepEqual(walk.plan?.at(-1)?.waypoints.at(-1), { x: 2655, z: 3284 });
    await rollout.check();
    assert.equal(saved?.good, 'new');
    assert.equal(saved?.rejected, undefined);
}, 30000);
