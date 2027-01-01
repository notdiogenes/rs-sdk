import { expect, test } from 'bun:test';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statfsSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { statfs } from 'node:fs/promises';
import type { BotWorldState } from '../sdk/types';
import { parseSteps } from './dashboard-plan';
import { createPlanManager, type PlanBackend } from './dashboard-plan-runner';
import { dashboardRevisions } from './dashboard-revisions';

function fixture(mounts?: { runtime: string; cache: string }, readSpace?: Parameters<typeof dashboardRevisions>[3]) {
    const root = mkdtempSync(join(process.cwd(), '.fleet-revision-test-'));
    const source = join(root, 'control');
    const runtime = mounts?.runtime ?? join(root, 'runtime');
    const cache = mounts?.cache ?? join(root, 'cache');

    function put(path: string, contents: string) {
        const target = join(root, path);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, contents);
    }

    function git(...args: string[]) {
        const result = Bun.spawnSync(['git', '-c', 'user.name=Fleet Desk test', '-c', 'user.email=fleet@example.test',
            '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, stderr: 'pipe' });
        if (!result.success) throw new Error(result.stderr.toString());
        return result.stdout.toString().trim();
    }

    mkdirSync(source);
    mkdirSync(runtime, { recursive: true });
    const revisions = dashboardRevisions(source, runtime, cache, readSpace);
    function commit(label: string) {
        git('add', 'control', 'sdk', 'server', 'wiki');
        git('commit', '-qm', label);
        return git('rev-parse', 'HEAD');
    }

    return { root, runtime, cache, put, git, commit, revisions, close: () => rmSync(root, { recursive: true, force: true }) };
}

function snapshotFixture(mounts?: { runtime: string; cache: string }, readSpace?: Parameters<typeof dashboardRevisions>[3]) {
    const repo = fixture(mounts, readSpace);
    repo.git('init', '-q');
    repo.put('control/tasks/work.ts', `
        import { readFileSync } from 'node:fs';
        import { version } from '../../sdk/input';
        const asset = new URL('../../wiki/items/resource.md', import.meta.url);
        const report = () => process.send!([version, readFileSync(asset).length]);
        process.on('message', report);
        process.on('disconnect', () => process.exit(0));
        report();
    `);
    repo.put('server/vendor/rsmod-pathfinder/file.js', '');
    repo.put('server/content/pack/loc.pack', '7=test_stairs\n');
    repo.put('server/content/scripts/test.loc', '[test_stairs]\n');
    repo.put('wiki/items/resource.md', 'x'.repeat(256 * 1024));
    const commits = Array.from({ length: 5 }, (_, revision) => {
        repo.put('sdk/input.ts', `export const version = ${revision + 1};`);
        return repo.commit(`Revision ${revision + 1}`);
    });
    return { ...repo, commits };
}

function availableBytes(path: string) {
    const { bavail, bsize } = statfsSync(path);
    return bavail * bsize;
}

function launchSnapshotTask(path: string) {
    const reports: unknown[] = [];
    const child = Bun.spawn([process.execPath, '--no-env-file', path], {
        stdout: 'ignore', stderr: 'inherit', ipc: message => reports.push(message),
    });
    async function reportAt(index: number) {
        const deadline = performance.now() + 2_000;
        while (reports.length <= index) {
            if (child.exitCode !== null || performance.now() > deadline) throw new Error('Pinned task did not report.');
            await Bun.sleep(10);
        }
        return reports[index];
    }
    return {
        ready: () => reportAt(0),
        async probe() {
            const index = reports.length;
            child.send('probe');
            return reportAt(index);
        },
        async stop() {
            child.kill();
            await child.exited;
        },
    };
}

const constrainedMounts = process.env.RS_FLEET_TEST_MOUNTS;

async function waitForPlan(condition: () => boolean) {
    const deadline = performance.now() + 5_000;
    while (!condition()) {
        if (performance.now() >= deadline) throw new Error('Expected plan state did not arrive.');
        await Bun.sleep(20);
    }
}

test('startup and periodic cleanup protect task, planner and warm adapter pins with ample space', async () => {
    const repo = snapshotFixture();
    let stop: (() => void) | undefined;
    try {
        const [task, warm, planner] = await Promise.all([
            repo.revisions.pinTask(repo.commits[0]!, 'work.ts'),
            repo.revisions.pinTask(repo.commits[1]!, 'work.ts'),
            repo.revisions.pinToolkitPlanner(repo.commits[2]!),
        ]);
        const releaseWarm = warm.retain!();
        await warm.release();
        const duplicate = join(repo.cache, '.fleet-tasks-' + task.revision + '-Old123');
        const later = join(repo.cache, '.fleet-tasks-' + 'b'.repeat(64) + '-Next12');
        const unrelated = join(repo.cache, 'unrelated');
        const link = join(repo.cache, '.fleet-tasks-' + task.revision + '-Link12');
        const file = join(repo.cache, '.fleet-tasks-' + task.revision + '-File12');
        mkdirSync(duplicate);
        mkdirSync(unrelated);
        symlinkSync(unrelated, link);
        symlinkSync(unrelated, join(duplicate, 'node_modules'));
        writeFileSync(file, 'keep');
        stop = repo.revisions.startSnapshotCleanup(50);
        await waitForPlan(() => !existsSync(duplicate));
        mkdirSync(later);
        const concurrent = await repo.revisions.pinTask(repo.commits[3]!, 'work.ts');
        await waitForPlan(() => !existsSync(later));
        stop();
        for (const path of [task.path, warm.path, concurrent.path, join(dirname(dirname(planner.path)), 'input.ts'),
            unrelated, link, file]) expect(existsSync(path)).toBe(true);
        await Promise.all([task.release(), releaseWarm(), planner.release(), concurrent.release()]);
        expect(readdirSync(repo.cache)).toHaveLength(3);
    } finally {
        stop?.();
        repo.close();
    }
});

test('cleanup ignores a missing or symlinked cache root and retries after the cache appears', async () => {
    const repo = fixture();
    const outside = join(repo.runtime, '.fleet-tasks-' + 'c'.repeat(40) + '-ABC123');
    mkdirSync(outside);
    const stop = repo.revisions.startSnapshotCleanup(20);
    try {
        await Bun.sleep(30);
        expect(existsSync(repo.cache)).toBe(false);
        symlinkSync(repo.runtime, repo.cache);
        await Bun.sleep(80);
        expect(existsSync(outside)).toBe(true);
        unlinkSync(repo.cache);
        const stale = join(repo.cache, '.fleet-tasks-' + 'c'.repeat(40) + '-DEF456');
        mkdirSync(stale, { recursive: true });
        await waitForPlan(() => !existsSync(stale));
    } finally {
        stop();
        repo.close();
    }
});

test('starts a fifth revision with four running tasks on a separate cache when /run is constrained', async () => {
    const repo = snapshotFixture(constrainedMounts ? { runtime: join(constrainedMounts, 'run'), cache: join(constrainedMounts, 'disk') } : undefined);
    const tasks: ReturnType<typeof launchSnapshotTask>[] = [];
    const pins: Awaited<ReturnType<typeof repo.revisions.pinTask>>[] = [];
    try {
        if (constrainedMounts) expect(availableBytes(repo.runtime)).toBeLessThan(256 * 1024);
        for (const [index, revision] of repo.commits.entries()) {
            const pin = await repo.revisions.pinTask(revision, 'work.ts');
            pins.push(pin);
            expect(pin.path.startsWith(repo.cache + '/')).toBe(true);
            const task = launchSnapshotTask(pin.path);
            tasks.push(task);
            expect(await task.ready()).toEqual([index + 1, 256 * 1024]);
        }
        expect(readdirSync(repo.cache)).toHaveLength(5);
        expect(readdirSync(repo.runtime)).toEqual([]);
        expect(await Promise.all(tasks.slice(0, 4).map(task => task.probe()))).toEqual([
            [1, 256 * 1024], [2, 256 * 1024], [3, 256 * 1024], [4, 256 * 1024],
        ]);
    } finally {
        await Promise.all(tasks.map(task => task.stop()));
        await Promise.all(pins.map(pin => pin.release()));
        repo.close();
    }
});

async function verifyReclaimAndRetry(realMount: boolean) {
    // Exercise the same production capacity, reclamation and retry path on an ordinary
    // filesystem. Only the available block count is simulated. All archives,
    // pins, orphan directories and launched tasks are real.
    const repo = snapshotFixture(realMount ? { runtime: join(constrainedMounts!, 'run'), cache: join(constrainedMounts!, 'limited-cache') } : undefined,
        realMount ? undefined : async path => {
            const space = await statfs(path);
            const filler = join(path, 'unrelated-filler');
            if (!existsSync(filler)) return space;
            const orphan = join(path, `.fleet-tasks-${'a'.repeat(40)}-orphan`);
            const bytes = 64 * 1024 + (existsSync(orphan) ? 0 : 128 * 1024);
            return { bsize: space.bsize, bavail: Math.floor(bytes / space.bsize) };
        });
    const pins: Awaited<ReturnType<typeof repo.revisions.pinTask>>[] = [];
    const oldSnapshot = join(repo.cache, `.fleet-tasks-${'a'.repeat(40)}-orphan`);
    const filler = join(repo.cache, 'unrelated-filler');
    const bot = 'Test Bot';
    const status: ReturnType<PlanBackend['status']> = { bot, tasks: [], client: null, task: null };
    const world = {
        tick: 0, inGame: true, player: { worldX: 3100, worldZ: 3222, level: 0 },
        skills: [{ name: 'Thieving', baseLevel: 10 }, { name: 'Hitpoints', baseLevel: 20 }],
    } as BotWorldState;
    let fifthTask: ReturnType<typeof launchSnapshotTask> | undefined;
    const backend: PlanBackend = {
        status: () => status,
        async prepare() { status.client = { startedAt: new Date().toISOString(), stopping: false }; },
        async observe() { world.tick++; return world; },
        async start(name) {
            const pin = await repo.revisions.pinTask(repo.commits[4]!, 'work.ts');
            pins.push(pin);
            fifthTask = launchSnapshotTask(pin.path);
            await fifthTask.ready();
            status.task = { name, startedAt: new Date().toISOString(), stopping: false };
        },
        async stop() {
            await fifthTask?.stop();
            fifthTask = undefined;
            status.task = null;
        },
    };
    const plans = createPlanManager(repo.root, async () => backend);
    try {
        for (const revision of repo.commits.slice(0, 4)) {
            try { pins.push(await repo.revisions.pinTask(revision, 'work.ts')); }
            catch (error) { throw Error('Could not pin initial fixture ' + revision, { cause: error }); }
        }
        mkdirSync(oldSnapshot);
        writeFileSync(join(oldSnapshot, 'asset'), Buffer.alloc(128 * 1024));
        writeFileSync(filler, Buffer.alloc(realMount ? availableBytes(repo.cache) - 64 * 1024 : 4096));
        const [first, second] = await Promise.allSettled([
            repo.revisions.pinTask(repo.commits[4]!, 'work.ts'),
            repo.revisions.pinTask(repo.commits[4]!, 'work.ts'),
        ]);
        expect(first.status).toBe('rejected');
        expect(second).toEqual(first);
        if (first.status !== 'rejected') throw new Error('The full cache accepted the snapshot.');
        expect(first.reason.message).toContain(`(${repo.cache}) has `);
        if (realMount) expect(first.reason.message).toContain(`on mount ${repo.cache} (${repo.cache})`);
        expect(first.reason.message).toMatch(/has [\d,]+ bytes available\. [\d,]+ bytes are required/);
        expect(existsSync(filler)).toBe(true);
        expect(existsSync(oldSnapshot)).toBe(false);
        expect(readdirSync(repo.cache)).toHaveLength(5);
        expect(pins.every(pin => existsSync(pin.path))).toBe(true);
        plans.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'forever' } }]));
        await waitForPlan(() => plans.get(bot)?.status === 'blocked' && !plans.active(bot));
        expect(plans.get(bot)).toMatchObject({ index: 0, message: first.reason.message });
        expect(fifthTask).toBeUndefined();

        rmSync(filler);
        plans.resume(bot);
        await waitForPlan(() => Boolean(status.task));
        expect(await fifthTask?.probe()).toEqual([5, 256 * 1024]);
        expect(plans.get(bot)).toMatchObject({ index: 0, status: 'running' });
    } finally {
        if (plans.active(bot)) await plans.pause(bot);
        plans.close();
        await fifthTask?.stop();
        rmSync(filler, { force: true });
        await Promise.all(pins.map(pin => pin.release()));
        repo.close();
    }
}
test('reclaims only unused snapshots and permits a retry after a reported snapshot cache shortage', () => verifyReclaimAndRetry(false), 15_000);
test.skipIf(!constrainedMounts)('reclaims only unused snapshots and permits a retry on a physically full mounted cache',
    () => verifyReclaimAndRetry(true), 15_000);

test('reloads a committed module as a unit, retaining the last compatible policy', async () => {
    const repo = fixture();
    try {
        repo.git('init', '-q');
        repo.put('control/policy.ts', "export { label } from './catalog';");
        repo.put('control/catalog.ts', "export const label = 'first';");
        repo.put('sdk/file.ts', '');
        repo.put('server/vendor/rsmod-pathfinder/file.js', '');
        repo.put('wiki/items/file.md', '');
        const cachedPolicies = () => Object.keys(createRequire(import.meta.url).cache)
            .filter(path => path.startsWith(join(repo.runtime, '.fleet-policy-')));
        const firstRevision = repo.commit('First');
        repo.git('pack-refs', '--all');
        const load = repo.revisions.load<{ label: string }>('policy.ts', module =>
            typeof (module as { label?: unknown }).label === 'string', 'test policy');
        const first = await load();
        expect(first).toEqual({ revision: firstRevision, value: { label: 'first' } });

        repo.put('control/catalog.ts', "export const label = 'second';");
        expect(await load()).toBe(first);
        const secondRevision = repo.commit('Second');
        repo.put('control/catalog.ts', "export const label = 'uncommitted';");
        const [second, same] = await Promise.all([load(), load()]);
        expect(second).toBe(same);
        expect(second).toEqual({ revision: secondRevision, value: { label: 'second' } });

        repo.put('control/catalog.ts', 'export const label = 3;');
        repo.commit('Incompatible');
        expect(await load()).toBe(second);

        repo.put('control/catalog.ts', "export const label = 'third';");
        const fixedRevision = repo.commit('Fixed');
        expect(await load()).toEqual({ revision: fixedRevision, value: { label: 'third' } });
        expect(first.value.label).toBe('first');
        expect(cachedPolicies()).toEqual([]);
    } finally {
        repo.close();
    }
});

test('pins source and assets until the last task or shared toolkit planner releases that revision', async () => {
    const repo = fixture();
    try {
        repo.git('init', '-q');
        const script = "import { readFileSync } from 'node:fs';\n" +
            "import { version } from '../../sdk/input';\n" +
            "console.log(version + ' ' + readFileSync(new URL('../../wiki/items/item.md', import.meta.url), 'utf8'));";
        repo.put('control/tasks/work.ts', script);
        repo.put('control/dashboard-enrollment.json', '{}');
        repo.put('sdk/input.ts', "export const version = 'first';");
        repo.put('sdk/navgrid/planner-service.ts', "import { version } from '../input'; console.log(version);");
        repo.put('server/vendor/rsmod-pathfinder/file.js', '');
        repo.put('server/content/pack/loc.pack', '7=test_stairs\n');
        repo.put('server/content/scripts/area/config/test.loc', '[test_stairs]\nwidth=2\nforceapproach=north\n');
        repo.put('server/content/scripts/area/config/unrelated.rs2', 'unused');
        repo.put('wiki/items/item.md', 'old asset');
        const first = repo.commit('First');
        const old = await repo.revisions.pinTask(first, 'work.ts');
        const same = await repo.revisions.pinTask(first, 'work.ts');
        const planner = await repo.revisions.pinToolkitPlanner(first);
        expect(old.path).toBe(same.path);
        expect(old.sha).toBe(createHash('sha256').update(script).digest('hex'));
        expect(await Bun.file(join(dirname(old.path), '../dashboard-enrollment.json')).exists()).toBe(false);

        repo.put('sdk/input.ts', "export const version = 'second';");
        repo.put('wiki/items/item.md', 'new asset');
        const second = repo.commit('Second');
        repo.put('sdk/input.ts', "export const version = 'uncommitted';");
        const next = await repo.revisions.pinTask(second, 'work.ts');
        expect(next.path).not.toBe(old.path);
        function scriptOutput(path: string) {
            const result = Bun.spawnSync([process.execPath, '--no-env-file', path], { cwd: repo.root, stderr: 'pipe' });
            if (!result.success) throw new Error(result.stderr.toString());
            return result.stdout.toString().trim();
        }
        await old.release();
        expect(scriptOutput(same.path)).toBe('first old asset');
        expect(scriptOutput(next.path)).toBe('second new asset');
        await same.release();
        await same.release();
        expect(await Bun.file(old.path).exists()).toBe(true);
        expect(scriptOutput(planner.path)).toBe('first');
        await planner.release();
        expect(await Bun.file(old.path).exists()).toBe(false);
        expect(await Bun.file(planner.path).exists()).toBe(false);
        expect(await Bun.file(next.path).exists()).toBe(true);
        await next.release();
        expect(await Bun.file(next.path).exists()).toBe(false);
    } finally {
        repo.close();
    }
});

test('reads door and stairs metadata inside an extracted task snapshot', async () => {
    const repo = fixture();
    try {
        repo.git('init', '-q');
        repo.put('control/tasks/route.ts', `import { locDims, locForceApproach } from '../../sdk/navgrid/locmeta';
console.log(JSON.stringify([locDims(7), locForceApproach(7)]));`);
        repo.put('sdk/navgrid/locmeta.ts', readFileSync(new URL('../sdk/navgrid/locmeta.ts', import.meta.url), 'utf8'));
        repo.put('server/vendor/rsmod-pathfinder/file.js', '');
        repo.put('server/content/pack/loc.pack', '7=test_stairs\n');
        repo.put('server/content/scripts/area/config/test.loc', '[test_stairs]\nwidth=2\nforceapproach=north\n');
        repo.put('server/content/scripts/area/config/unrelated.rs2', 'unused');
        repo.put('wiki/items/file.md', '');
        const pin = await repo.revisions.pinTask(repo.commit('Navigation assets'), 'route.ts');
        try {
            const result = Bun.spawnSync([process.execPath, '--no-env-file', pin.path], { cwd: repo.root, stderr: 'pipe' });
            if (!result.success) throw new Error(result.stderr.toString());
            expect(JSON.parse(result.stdout.toString())).toEqual([{ w: 2, l: 1 }, 14]);
            expect(await Bun.file(join(dirname(pin.path), '../../server/content/scripts/area/config/unrelated.rs2')).exists()).toBe(false);
        } finally {
            await pin.release();
        }
    } finally {
        repo.close();
    }
});

test('uses the supplied legacy policy and script paths outside a Git checkout', async () => {
    const repo = fixture();
    try {
        const fallback = { label: 'legacy' };
        const load = repo.revisions.load('policy.ts', () => false, 'test policy', fallback);
        expect(await load()).toEqual({ revision: undefined, value: fallback });
        repo.put('control/tasks/work.ts', 'export {};');
        const release = await repo.revisions.pinTask(undefined, 'work.ts');
        expect(release.path).toBe(join(repo.root, 'control/tasks/work.ts'));
        await release.release();
        expect(await Bun.file(release.path).exists()).toBe(true);
        await expect(repo.revisions.pinTask(undefined, '../not-a-task.ts')).rejects.toThrow('Invalid Fleet Desk task script.');
    } finally {
        repo.close();
    }
});

async function verifyHotLoadTransport(transport: 'tcp' | 'unix') {
    const repo = fixture();
    const transportPath = 'sdk/navgrid/transports.json';
    const socket = join(repo.root, 'toolkit.sock');
    const eventPath = join(repo.root, 'planner-events.jsonl');
    const gate = join(repo.root, 'hold-install');
    type PlannerEvent = { type: 'start' | 'candidate' | 'install'; pid: number; catalog: unknown };
    const launches = new Map<string, { socket?: string; error?: string }>();
    const plannerModule = new URL('./dashboard-toolkit-planner.ts', import.meta.url).href;
    const revisionModule = new URL('./dashboard-revisions.ts', import.meta.url).href;
    let controller: { send(message: unknown): void; kill(): void; exited: Promise<number> } | undefined;
    let ready = false;
    let requests = 0;
    async function until<T>(read: () => T | undefined): Promise<T> {
        const deadline = performance.now() + 10_000;
        for (;;) {
            const value = read();
            if (value !== undefined) return value;
            if (performance.now() >= deadline) throw new Error('Timed out waiting for test planner');
            await Bun.sleep(20);
        }
    }
    function events() {
        if (!existsSync(eventPath)) return [];
        return readFileSync(eventPath, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line) as PlannerEvent);
    }
    function event(type: PlannerEvent['type'], catalog: unknown) {
        return until(() => events().find(entry => entry.type === type && JSON.stringify(entry.catalog) === JSON.stringify(catalog)));
    }
    async function launch(revision: string) {
        const id = String(++requests);
        controller!.send({ revision, id });
        const result = await until(() => launches.get(id));
        if (result.error) throw new Error(result.error);
        return result.socket;
    }

    try {
        repo.git('init', '-q');
        repo.put('control/placeholder.ts', '');
        repo.put('server/vendor/rsmod-pathfinder/file.js', '');
        repo.put('server/content/pack/loc.pack', '7=test_stairs\n');
        repo.put('server/content/scripts/area/config/test.loc', '[test_stairs]\n');
        repo.put('wiki/items/file.md', '');
        repo.put(transportPath, '["original"]');
        repo.put('sdk/navgrid/planner-service.ts', [
            "import { appendFileSync, existsSync, readFileSync } from 'node:fs';",
            'let catalog = JSON.parse(readFileSync(new URL("./transports.json", import.meta.url), "utf8"));',
            'const record = (type, value) => appendFileSync("planner-events.jsonl", JSON.stringify({ type, pid: process.pid, catalog: value }) + "\\n");',
            'record("start", catalog);',
            'process.on("disconnect", () => process.exit(0));',
            'process.on("message", async ({ type, token, text }) => {',
            '    if (type !== "install-transports") return;',
            '    const candidate = JSON.parse(text);',
            '    record("candidate", candidate);',
            '    while (existsSync("hold-install")) await Bun.sleep(20);',
            '    if (!Array.isArray(candidate)) {',
            '        process.send({ type: "transports-installed", token, ok: false, error: "invalid test catalog" });',
            '        return;',
            '    }',
            '    catalog = candidate;',
            '    record("install", catalog);',
            '    process.send({ type: "transports-installed", token, ok: true, changed: true });',
            '});',
            'const server = Bun.serve({ ' + (transport === 'tcp' ? 'port: 0, hostname: "127.0.0.1",' : 'unix: process.argv[2],') + ' async fetch(request) {',
            '    const { id, to } = await request.json();',
            '    return Response.json({ id, plan: [{ waypoints: [to] }] });',
            '} });',
            ...(transport === 'tcp' ? [
                'import { writeFileSync } from "node:fs";',
                'writeFileSync(process.argv[2], String(server.port));',
            ] : []),
            'process.send({ type: "ready", hotTransportCatalog: true });',
        ].join('\n'));
        const original = repo.commit('Original solver and records');
        repo.put('driver.ts', [
            'import { dashboardToolkitPlanner } from ' + JSON.stringify(plannerModule) + ';',
            'import { dashboardRevisions } from ' + JSON.stringify(revisionModule) + ';',
            ...(transport === 'tcp' ? [
                'import { rmSync, readFileSync, writeFileSync } from "node:fs";',
                'const transport = {',
                '    clear(endpoint) { rmSync(endpoint, { force: true }); },',
                '    listen(endpoint, handle) { const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: handle }); writeFileSync(endpoint, String(server.port)); },',
                '    request(endpoint, path, init) { return fetch("http://127.0.0.1:" + readFileSync(endpoint, "utf8") + path, init); },',
                '};',
            ] : []),
            'const planner = dashboardToolkitPlanner(' + JSON.stringify(socket) + ', dashboardRevisions("control", "runtime")' +
                (transport === 'tcp' ? ', undefined, undefined, transport' : '') + ');',
            'process.on("disconnect", () => process.exit(0));',
            'process.on("message", async ({ id, revision }) => {',
            '    try { process.send({ id, socket: await planner.socketFor(revision) }); }',
            '    catch (error) { process.send({ id, error: String(error) }); }',
            '});',
            'await planner.prepare(); process.send({ ready: true });',
        ].join('\n'));
        controller = Bun.spawn([process.execPath, '--no-env-file', join(repo.root, 'driver.ts')], {
            cwd: repo.root, stdout: 'ignore', stderr: 'inherit',
            ipc(message: { ready?: boolean; id?: string; socket?: string; error?: string }) {
                if (message.ready) ready = true;
                if (message.id) launches.set(message.id, message);
            },
        });
        await until(() => ready || undefined);
        const first = await event('start', ['original']);
        expect(await launch(original)).toBe(socket);

        repo.put(transportPath, '["committed update"]');
        const updated = repo.commit('Change transport data');
        repo.put(transportPath, '["uncommitted edit"]');
        writeFileSync(gate, '');
        try {
            expect(await launch(updated)).toBe(socket);
            expect((await event('candidate', ['committed update'])).pid).toBe(first.pid);
            expect(events().filter(entry => entry.type === 'install')).toHaveLength(0);
        } finally {
            rmSync(gate, { force: true });
        }
        expect((await event('install', ['committed update'])).pid).toBe(first.pid);
        expect(await launch(original)).toBe(socket);

        repo.put(transportPath, '{"invalid":true}');
        const invalid = repo.commit('Invalid transport data');
        expect(await launch(invalid)).toBe(socket);
        await event('candidate', { invalid: true });

        repo.put(transportPath, '["background update"]');
        repo.commit('Change transport data without a launch');
        expect((await event('install', ['background update'])).pid).toBe(first.pid);
        expect(events().filter(entry => entry.type === 'start')).toHaveLength(1);

        repo.put(transportPath, '{"invalid":true}');
        const rejected = repo.commit('Keep the last accepted catalog on restart');
        expect(await launch(rejected)).toBe(socket);
        await until(() => events().filter(entry => entry.type === 'candidate' &&
            JSON.stringify(entry.catalog) === '{"invalid":true}').length === 2 || undefined);
        process.kill(first.pid, 'SIGTERM');
        const replay = await until(() => events().find(entry => entry.type === 'install' && entry.pid !== first.pid));
        expect(replay.catalog).toEqual(['background update']);
        expect(await launch(rejected)).toBe(socket);

        repo.put('sdk/navgrid/levels.ts', 'export {};');
        repo.put(transportPath, '["incompatible solver"]');
        const incompatible = repo.commit('Change solver and transport data');
        expect(await launch(incompatible)).toBe(socket);
        const replacement = await event('start', ['incompatible solver']);
        expect(replacement.pid).not.toBe(replay.pid);
        expect(await launch(original)).toBe(socket);
    } finally {
        if (controller) {
            controller.kill();
            await controller.exited;
        }
        repo.close();
    }
}
test('hot-loads committed transports through a local TCP planner and retains the last valid catalog', () => verifyHotLoadTransport('tcp'), 30_000);
test('hot-loads committed transports over the existing planner socket and retains the last valid catalog', () => verifyHotLoadTransport('unix'), 30_000);

test('the shared adapter keeps one immutable snapshot until its final release', async () => {
    const repo = snapshotFixture();
    try {
        const revision = repo.commits[0]!;
        const first = await repo.revisions.pinTask(revision, 'work.ts');
        const releaseAdapter = first.retain!();
        await first.release();
        await first.release();
        expect(existsSync(first.path)).toBeTrue();
        const next = await repo.revisions.pinTask(revision, 'work.ts');
        expect(next.path).toBe(first.path);
        await releaseAdapter();
        await releaseAdapter();
        expect(existsSync(next.path)).toBeTrue();
        await next.release();
        expect(existsSync(next.path)).toBeFalse();
    } finally {
        repo.close();
    }
});

test('a new policy cannot replace working tasks with a missing or CLI-only entry', async () => {
    const repo = fixture();
    try {
        repo.git('init', '-q');
        repo.put('sdk/file.ts', '');
        repo.put('server/vendor/rsmod-pathfinder/file.js', '');
        repo.put('wiki/items/file.md', '');
        repo.put('control/policy.ts', "export const scripts = ['quests/one.ts', 'quests/one.ts'];");
        repo.put('control/tasks/quests/one.ts', 'export async function runFleetTask() {}');
        const good = repo.commit('Valid catalog');
        const load = repo.revisions.load<{ scripts: string[] }>('policy.ts', () => true, 'fixture', undefined,
            { taskScripts: policy => policy.scripts });
        expect((await load()).revision).toBe(good);
        repo.put('control/tasks/quests/one.ts', 'if (import.meta.main) process.exit(0);');
        repo.commit('Drop shared entry from the existing file');
        expect((await load()).revision).toBe(good);
        repo.put('control/policy.ts', "export const scripts = ['new.ts'];");
        repo.commit('Missing file');
        expect((await load()).revision).toBe(good);
        repo.put('control/tasks/new.ts', 'export const runFleetTask = async () => {};');
        const repaired = repo.commit('Working replacement');
        expect((await load()).revision).toBe(repaired);
    } finally { repo.close(); }
});
