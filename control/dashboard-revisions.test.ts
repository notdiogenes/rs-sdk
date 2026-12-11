import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { dashboardRevisions } from './dashboard-revisions';

function fixture() {
    const root = mkdtempSync(join(process.cwd(), '.fleet-revision-test-'));
    const source = join(root, 'control');
    const runtime = join(root, 'runtime');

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
    mkdirSync(runtime);
    const revisions = dashboardRevisions(source, runtime);
    function commit(label: string) {
        git('add', 'control', 'sdk', 'server', 'wiki');
        git('commit', '-qm', label);
        return git('rev-parse', 'HEAD');
    }

    return { root, put, git, commit, revisions, close: () => rmSync(root, { recursive: true, force: true }) };
}

test('reloads a committed module as a unit, retaining the last compatible policy', async () => {
    const repo = fixture();
    try {
        repo.git('init', '-q');
        repo.put('control/policy.ts', "export { label } from './catalog';");
        repo.put('control/catalog.ts', "export const label = 'first';");
        repo.put('sdk/file.ts', '');
        repo.put('server/vendor/rsmod-pathfinder/file.js', '');
        repo.put('wiki/items/file.md', '');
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

test('hot-loads committed transports over the existing planner socket and retains the last valid catalog', async () => {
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
            'process.send({ type: "ready", hotTransportCatalog: true });',
        ].join('\n'));
        const original = repo.commit('Original solver and records');
        repo.put('driver.ts', [
            'import { dashboardToolkitPlanner } from ' + JSON.stringify(plannerModule) + ';',
            'import { dashboardRevisions } from ' + JSON.stringify(revisionModule) + ';',
            'const planner = dashboardToolkitPlanner(' + JSON.stringify(socket) + ', dashboardRevisions("control", "runtime"));',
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
        expect(await launch(incompatible)).toBeUndefined();
        expect(events().some(entry => JSON.stringify(entry.catalog) === '["incompatible solver"]')).toBe(false);
    } finally {
        if (controller) {
            controller.kill();
            await controller.exited;
        }
        repo.close();
    }
}, 30_000);
