import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BotWorldState } from '../sdk/types';
import { createPlanManager, type PlanBackend } from './dashboard-plan-runner';
import { dashboardRuntimeHandler, type RuntimeOperations } from './dashboard-runtime-api';
import { dashboardRuntimeClient, fleetRuntimeProtocol } from './dashboard-runtime-transport';

async function until<T>(read: () => T | undefined | Promise<T | undefined>, deadline = Date.now() + 8000): Promise<T> {
    for (;;) {
        const result = await read();
        if (result !== undefined) return result;
        if (Date.now() >= deadline) throw new Error('Fleet Desk split did not reach the expected state.');
        await Bun.sleep(30);
    }
}

test('supervisor releases activate and recover without stopping clients or replaying a plan step', async () => {
    const directory = await mkdtemp(join(process.cwd(), '.fleet-split-'));
    const source = join(directory, 'control');
    const readyFile = join(directory, 'supervisor.port');
    const bot = 'Scout';
    const snapshot = { bots: [], checkedAt: new Date().toISOString() };

    function git(...args: string[]) {
        const result = Bun.spawnSync(['git', '-c', 'user.name=Fleet Desk test', '-c', 'user.email=fleet@example.test',
            '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: directory, stderr: 'pipe' });
        if (!result.success) throw new Error(result.stderr.toString());
        return result.stdout.toString().trim();
    }

    async function commit(protocol: number, label: string) {
        await writeFile(join(source, 'dashboard-supervisor-policy.ts'),
            `export * from './policy.js';\nexport const runtimeProtocol = ${protocol};\n`);
        git('add', 'control');
        git('commit', '-q', '--allow-empty', '-m', label);
        return git('rev-parse', 'HEAD');
    }

    const status: ReturnType<PlanBackend['status']> = { bot, tasks: [], client: null, task: null };
    type Child = ReturnType<typeof spawn>;
    function spawn(args: string[]) {
        return Bun.spawn([process.execPath, '--no-env-file', ...args], { cwd: directory, stdout: 'ignore', stderr: 'inherit',
            env: { ...process.env, RS_FLEET_SUPERVISOR_REVISION: undefined } });
    }
    let client: Child | undefined;
    const tasks: Child[] = [];
    let tick = 0;
    let attackLevel = 1;
    const manager = createPlanManager(directory, async () => ({
        status: () => status,
        async prepare() {
            client ??= spawn(['-e', 'await Bun.sleep(60000)']);
            status.client = { startedAt: new Date().toISOString(), stopping: false };
        },
        async observe() {
            return { tick: ++tick, inGame: true, player: { worldX: 3222, worldZ: 3222, level: 0 },
                skills: [{ name: 'Attack', baseLevel: attackLevel }, { name: 'Hitpoints', baseLevel: 20 }] } as BotWorldState;
        },
        async start(name) {
            const task = spawn(['-e', 'while (!await Bun.file(process.argv[1]).exists()) await Bun.sleep(30)',
                join(directory, `finish-${tasks.length + 1}`)]);
            tasks.push(task);
            status.task = { name, startedAt: new Date().toISOString(), stopping: false };
            status.lastTask = null;
            void task.exited.then(exitCode => {
                if (tasks.at(-1) !== task) return;
                if (tasks.length === 1 && exitCode === 0) attackLevel = 5;
                status.lastTask = { name, exitCode, finishedAt: new Date().toISOString() };
                status.task = null;
            });
        },
        async stop() {
            const task = tasks.at(-1);
            if (task?.exitCode === null) {
                task.kill('SIGTERM');
                await task.exited;
            }
        },
        activeUpdate: () => status.task ? { runId: `run-${tasks.length}`, supported: true } : undefined,
    }));

    const operations = {
        snapshot: () => snapshot,
        authenticate: () => 'test-session',
        demoAllowed: () => false,
        findBot: (name: string) => name === bot ? { name, directory } : null,
        commandBusy: () => false,
        controlMode: () => 'managed',
        startPlan: manager.start,
        plan: manager.get,
        activeUpdate: manager.activeUpdate,
        invalidateSnapshot: () => {},
    };
    const runtime = Bun.serve({ hostname: '127.0.0.1', port: 0,
        fetch: dashboardRuntimeHandler(operations as unknown as RuntimeOperations) });
    const runtimeOrigin = runtime.url.origin;
    let supervisor: Child | undefined;
    let supervisorOrigin: string;

    function request(path: string, init?: RequestInit) {
        return fetch(supervisorOrigin + path, init);
    }

    async function healthy() {
        return until(async () => {
            const port = await readFile(readyFile, 'utf8').catch(() => '');
            if (!port) return;
            supervisorOrigin = 'http://127.0.0.1:' + port;
            const response = await request('/internal/supervisor-health').catch(() => null);
            return response?.ok ? await response.json() as {
                revision: string; pid: number; runtimePid: number; runtimeProtocol: number;
            } : undefined;
        });
    }

    try {
        await mkdir(source);
        git('init', '-q');
        // Isolate the policy's Bun resolver from webclient package aliases in other tests.
        const bundle = spawn(['build', join(import.meta.dir, 'dashboard-supervisor-policy.ts'), '--target=bun',
            '--outfile', join(source, 'policy.js')]);
        expect(await bundle.exited).toBe(0);
        const game = join(source, 'fleet-browser-game.js');
        await writeFile(game, 'document.title = "Wilderness only " + process.env.FLEET_BROWSER_REVISION;');
        const initial = await commit(fleetRuntimeProtocol, 'Initial supervisor');
        const launcher = join(source, 'start.ts');
        await writeFile(launcher, `
            import { createDashboardSupervisorHandler } from ${JSON.stringify(join(import.meta.dir, 'dashboard-supervisor-service.ts'))};
            import { dashboardRuntimeClient } from ${JSON.stringify(join(import.meta.dir, 'dashboard-runtime-transport.ts'))};
            const runtime = dashboardRuntimeClient((path, options) => fetch(${JSON.stringify(runtimeOrigin)} + path, options));
            const fetchRequest = await createDashboardSupervisorHandler(${JSON.stringify(source)}, ${JSON.stringify(directory)}, runtime);
            const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: fetchRequest });
            await Bun.write(${JSON.stringify(readyFile)}, String(server.port));`);
        supervisor = spawn([launcher]);
        const first = await healthy();
        expect(first).toEqual({ revision: initial, pid: supervisor.pid, runtimePid: process.pid, runtimeProtocol: fleetRuntimeProtocol });
        const planPath = '/bots/activity?view=plan&bot=Scout';
        const started = await request(planPath, { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'start', steps: [
                { task: 'train-cows', finish: { type: 'level', skill: 'Attack', level: 5 } },
                { task: 'pickpocket-men', finish: { type: 'forever' } },
            ] }) });
        expect(started.status).toBe(202);
        await until(() => tasks[0]);
        const clientPid = client!.pid;
        const scriptPid = tasks[0]!.pid;
        const runtimeConnection = dashboardRuntimeClient((path, options) => fetch(runtimeOrigin + path, options));
        expect((await runtimeConnection.call('activeUpdate', bot)).running?.runId).toBe('run-1');

        // No browserModule operation on the test runtime. A supervisor upgrade
        // must replace the code served to new windows, even with a warm cache.
        const clientCode = async () => {
            const response = await request('/bots/activity?view=browser&file=game');
            expect(response.status).toBe(200);
            return response.text();
        };
        expect(await clientCode()).toContain('Wilderness only ' + initial.slice(0, 8));
        await writeFile(game, 'document.title = "Duel Arena " + process.env.FLEET_BROWSER_REVISION;');
        const next = await commit(fleetRuntimeProtocol, 'Compatible supervisor update');
        expect(await healthy()).toMatchObject({ revision: next, pid: supervisor.pid });
        await writeFile(game, 'document.title = "uncommitted";');
        expect(await clientCode()).toContain('Duel Arena ' + next.slice(0, 8));
        expect(client).toMatchObject({ pid: clientPid, exitCode: null });
        expect(tasks[0]).toMatchObject({ pid: scriptPid, exitCode: null });
        await commit(fleetRuntimeProtocol + 1, 'Incompatible runtime protocol');
        expect(await healthy()).toMatchObject({ revision: next, pid: supervisor.pid });
        expect(await clientCode()).toContain('Duel Arena ' + next.slice(0, 8));
        await rm(join(source, 'policy.js'));
        git('add', '-u', 'control');
        git('commit', '-qm', 'Missing supervisor dependency');
        expect(await healthy()).toMatchObject({ revision: next, pid: supervisor.pid });

        supervisor.kill('SIGKILL');
        await supervisor.exited;
        await rm(readyFile);
        supervisor = spawn([launcher]);
        expect(await healthy()).toMatchObject({ revision: next, pid: supervisor.pid, runtimePid: process.pid });
        expect(await clientCode()).toContain('Duel Arena ' + next.slice(0, 8));
        expect(client).toMatchObject({ pid: clientPid, exitCode: null });
        expect(tasks[0]).toMatchObject({ pid: scriptPid, exitCode: null });
        expect((await runtimeConnection.call('activeUpdate', bot)).running?.runId).toBe('run-1');

        supervisor.kill('SIGKILL');
        await supervisor.exited;
        await writeFile(join(directory, 'finish-1'), '');
        await until(() => tasks[1]);
        expect(manager.get(bot)).toMatchObject({ index: 1, status: 'running' });
        expect(client).toMatchObject({ pid: clientPid, exitCode: null });
        const successorPid = tasks[1]!.pid;

        await rm(readyFile);
        supervisor = spawn([launcher]);
        expect(await healthy()).toMatchObject({ revision: next, pid: supervisor.pid, runtimePid: process.pid });
        const resumed = await request(planPath);
        expect(resumed.status).toBe(200);
        expect(await resumed.json()).toMatchObject({ plan: { bot, index: 1, status: 'running' } });
        expect((await runtimeConnection.call('activeUpdate', bot)).running?.runId).toBe('run-2');
        expect(tasks).toHaveLength(2);
        expect(tasks[1]).toMatchObject({ pid: successorPid, exitCode: null });
    } finally {
        if (supervisor?.exitCode === null) supervisor.kill('SIGKILL');
        await supervisor?.exited;
        await manager.pause(bot);
        manager.close();
        if (client?.exitCode === null) client.kill('SIGTERM');
        await client?.exited;
        await runtime.stop(true);
        await rm(directory, { recursive: true, force: true });
    }
}, 26_000);
