import { expect, spyOn, test } from 'bun:test';
import { join } from 'node:path';
import * as runner from '../sdk/runner';
import { executionContext } from '../sdk/execution-context';
import { activity, activityIds } from './dashboard-task-catalog';
import { taskDirectory, taskEnv } from './fleet-task';
import { sharedEntry } from './shared-entry';
import { loadFleetTask } from './shared-tasks';

const env = { RS_ACTIVITY_AUDIT: '1', GATEWAY_URL: 'ws://127.0.0.1:3131/gateway',
    RS_PATHFINDING_SOCKET: '/fleet/routes', RS_TOOLKIT_PLANNER_SOCKET: '/fleet/toolkit' };

test('every catalog activity imports without running and passes its adapter connection to the SDK', async () => {
    const calls: unknown[] = [];
    const start = spyOn(runner, 'runScript').mockImplementation(async (_body, options) => {
        calls.push(options?.connection);
        return { success: true, duration: 0, finalState: null };
    });
    try {
        const scan = new Bun.Transpiler({ loader: 'ts' });
        const scripts = new Set<string>();
        for (const id of activityIds) {
            const file = activity(id).script;
            const path = join(import.meta.dir, 'tasks', file);
            const settings = { ...env, RS_ACTIVITY: id, BOT_USERNAME: id, RS_PLANNED: '1' };
            const binding = { id, script: file };
            expect(sharedEntry(path, settings)).toBe(file);
            expect(sharedEntry(path, settings, undefined, undefined, binding)).toBe(file);
            if (!scripts.has(file)) {
                expect(scan.scan(await Bun.file(path).text()).exports).toContain('runFleetTask');
                scripts.add(file);
            }
            const index = calls.length;
            const run = await loadFleetTask(id, file);
            expect(calls.length).toBe(index);
            const connection = { sdk: {}, bot: {} } as runner.ScriptContext;
            const result = await executionContext.run({
                signal: new AbortController().signal, fleet: { env: settings, cwd: '/fleet/' + id,
                    send: () => true, subscribe: () => () => {} },
            }, () => run(connection));
            expect(result.success).toBe(true);
            expect(calls.length).toBe(index + 1);
            expect(calls[index]).toBe(connection);
        }
    } finally { start.mockRestore(); }
});

test('the adapter rejects the wrong catalog pairing and paths outside the exact pinned checkout', async () => {
    const revision = 'a'.repeat(40);
    const dir = '/fleet/rs-sdk-control';
    const base = '/fleet/rs-sdk-public-status/task-snapshots/.fleet-tasks-' + revision + '-Ab12XY/control/tasks/';
    const settings = { ...env, RS_ACTIVITY: 'dorics-quest' };
    const file = 'quests/dorics-quest.ts';
    expect(sharedEntry(base + file, settings, revision, dir)).toBe(file);
    for (const bad of ['dorics-quest.ts', 'quests/../quests/dorics-quest.ts', 'quests/shared.ts', 'pickpocket.ts']) {
        expect(sharedEntry(base + bad, settings, revision, dir)).toBeUndefined();
    }
    expect(sharedEntry(base + file, env, revision, dir)).toBeUndefined();
    expect(sharedEntry(base + file, settings, 'b'.repeat(40), dir)).toBeUndefined();
    expect(sharedEntry(base + file, settings, revision, dir, { id: 'train-cows', script: file })).toBeUndefined();
    await expect(loadFleetTask('train-cows', file)).rejects.toThrow('disagree');
    await expect(loadFleetTask('dorics-quest', 'quests/shared.ts')).rejects.toThrow('disagree');
});

test('overlapping runs use their own settings and directory and cannot open a second connection', async () => {
    const run = (name: string) => executionContext.run({
        signal: new AbortController().signal, fleet: { env: { BOT_USERNAME: name }, cwd: '/fleet/' + name,
            send: () => true, subscribe: () => () => {} },
    }, async () => {
        await Bun.sleep(1);
        expect(taskEnv().BOT_USERNAME).toBe(name);
        expect(taskDirectory()).toBe('/fleet/' + name);
        await expect(runner.runScript(async () => {})).rejects.toThrow('adapter connection');
    });
    await Promise.all([run('Scout'), run('Ranger')]);
    expect(taskDirectory()).toBe(process.cwd());
});
