// Exercise Fleet Desk's actual revision pin and pathfinder launch in a disposable
// snapshot. Offline checks stop at a real route, without connecting to a game.
import { createHash } from 'node:crypto';
import { mkdtemp, rm, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const [mode, revision] = process.argv.slice(2);
assert(revision && /^[0-9a-f]{40}$/.test(revision));
assert(mode === '--offline' || (mode === '--load' && process.env.RS_BENCH_STOP === 'load' &&
    /^127\.0\.0\.1:\d+$/.test(process.env.SERVER ?? '') &&
    /^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '')), 'Expected a local fixture');
const control = resolve('control');
const { dashboardRevisions } = await import(join(control, 'dashboard-revisions.ts'));
const { bunPathfinder } = await import(join(control, 'dashboard-pathfinder.ts'));
const cache = await mkdtemp(join(tmpdir(), 'falador-fleet-'));
const releases = dashboardRevisions(control, cache);
const asset = 'sdk/collision-data.json';
const script = 'falador-steel-cannonballs.ts';
const socket = join(cache, 'route.sock');
const digest = async (file: string) => createHash('sha256').update(await Bun.file(file).bytes()).digest('hex');
const mark = (name: string, data: object) => console.log('[rs-activity-audit] ' +
    JSON.stringify({ kind: 'check', name, revision, asset, ...data }));

async function run(missing: boolean) {
    const pin = await releases.pinTask(revision, script);
    try {
        const snapshot = dirname(dirname(dirname(pin.path)));
        assert(dirname(snapshot) === cache && basename(snapshot).startsWith('.fleet-tasks-' + revision + '-'));
        assert(pin.revision === revision && pin.sha === await digest(join(control, 'tasks', script)));
        const file = join(snapshot, asset);
        const hash = await digest(file);
        assert(hash === await digest(resolve(asset)));
        if (missing) await unlink(file);
        const service = bunPathfinder(snapshot, socket);
        // Invoke the worker's real request handler directly. No shared socket,
        // warmed service or unpinned planner may supply collision information.
        const entry = service.command[2];
        assert(entry === join(snapshot, 'sdk/pathfinding-server.ts'));
        const request = new Request('http://pathfinding/query', {
            method: 'POST',
            body: JSON.stringify({ type: 'route', level: 0, srcX: 3012, srcZ: 3355,
                destX: 2974, destZ: 3368, maxWaypoints: 256 }),
        });
        let worker;
        try {
            worker = await import(entry);
        } catch (error) {
            if (!missing) throw error;
            const diagnostic = String(error).replaceAll(snapshot, '<snapshot>');
            assert(/collision-data\.json/.test(diagnostic) &&
                /cannot find|could not resolve|not found|enoent/i.test(diagnostic), diagnostic);
            mark('worker-blocked', { sha: pin.sha, assetSha: hash, diagnostic });
            return;
        }
        assert(!missing, 'Missing asset did not block worker startup');
        const result = await worker.handlePathfindingRequest(request);
        assert(result.ok, 'Pathfinding request failed');
        const route = await result.json();
        const last = route.waypoints.at(-1);
        assert(route.sourceAllocated && route.destinationAllocated && route.destinationWalkable &&
            last?.x === 2974 && last.z === 3368, JSON.stringify(route));
        mark('worker-ready', { sha: pin.sha, assetSha: hash, from: [3012,3355], to: [last.x,last.z],
            waypoints: route.waypoints.length });
        if (mode === '--load') {
            const task = Bun.spawn([process.execPath, '--no-env-file', pin.path], {
                stdin: 'ignore', stdout: 'inherit', stderr: 'inherit', ipc() {},
            });
            assert.equal(await task.exited, 0, 'Pinned task did not finish');
            mark('worker-exit', { sha: pin.sha, code: task.exitCode });
        }
    } finally {
        await pin.release();
    }
}
try {
    await run(true);
    await run(false);
} finally {
    await rm(cache, { recursive: true, force: true });
}
