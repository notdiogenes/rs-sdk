import { expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const burstSource = `
    for (let i = 0; i < 3; i++) console.log('[rs-activity-audit] ' + i);
    process.send({ type: 'ack' });
    console.log('[rs-activity-audit] last');
    process.exit(0);
`;

test('worker batches audit lines before the host and flushes before IPC and exit', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'fleet-burst-'));
    const script = join(dir, 'burst.ts');
    try {
        await Bun.write(script, burstSource);
        const worker = new Worker(join(import.meta.dir, 'runtime-task-worker.ts'), {
            env:{RS_FLEET_TASK_ENTRY:script, RS_FLEET_TASK_DIR:dir},
        });
        const messages: unknown[] = [];
        worker.on('message', message => messages.push(message));
        const code = await new Promise<number>((resolve,reject) => {
            worker.once('error',reject);
            worker.once('exit',resolve);
        });
        expect(code).toBe(0);
        expect(messages).toEqual([
            {type:'ready'},
            {type:'stdout',chunk:[0,1,2].map(i => '[rs-activity-audit] ' + i + '\n').join('')},
            {type:'message',message:{type:'ack'}},
            {type:'stdout',chunk:'[rs-activity-audit] last\n'},
        ]);
    } finally {
        await rm(dir,{recursive:true,force:true});
    }
});

test('a pooled SDK worker owns its environment, script entry, output, IPC and exit', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'fleet-sdk-[test]-'));
    const script = join(dir, 'activity.ts');
    const messages: Array<{ type: string; sessionId?: string; exitCode?: number; chunk?: string;
        message?: { type?: string; bot?: string; pid?: number; cwd?: string; helperIsMain?: boolean; toolkitSocket?: string } }> = [];
    const pool = Bun.spawn([process.execPath, '--no-env-file', join(import.meta.dir, 'runtime-task-host.ts')], {
        ipc: message => messages.push(message),
        stdout: 'ignore', stderr: 'inherit',
    });

    async function received(type: string, sessionId?: string, detail?: string) {
        const deadline = Date.now() + 5000;
        while (Date.now() < deadline) {
            const match = messages.find(event => event.type === type && event.sessionId === sessionId &&
                (!detail || event.message?.type === detail || event.chunk?.includes(detail)));
            if (match) return match;
            await Bun.sleep(5);
        }
        throw new Error(`Timed out waiting for ${type} from ${sessionId ?? 'host'}`);
    }

    function start(sessionId: string, task = script, toolkitSocket?: string) {
        pool.send({ type: 'sdk-start', sessionId, bot: sessionId, script: task, cwd: dir,
            env: { BOT_USERNAME: sessionId, PASSWORD: '', RS_ACTIVITY_AUDIT: '1', RS_TOOLKIT_PLANNER_SOCKET: toolkitSocket } });
    }

    try {
        await Bun.write(join(dir, 'helper.ts'), 'export const isMain = import.meta.main;');
        await Bun.write(script, `
            import { isMain } from './helper';
            if (import.meta.main) {
                const bot = process.env.BOT_USERNAME;
                process.stderr.write('worker ' + bot + '\\n');
                await new Promise(resolve => {
                    if (bot !== 'unhandled') process.on('SIGTERM', () => {
                        if (bot === 'graceful') { process.exitCode = 23; resolve(); }
                    });
                    process.on('message', command => {
                        if (command.type === 'ping') process.send({ type: 'pong', bot });
                        if (command.type === 'exit') process.exit(7);
                    });
                    process.send({ type: 'running', pid: process.pid, cwd: process.cwd(), bot, helperIsMain: isMain,
                        ...(Object.hasOwn(process.env, 'RS_TOOLKIT_PLANNER_SOCKET') && { toolkitSocket: process.env.RS_TOOLKIT_PLANNER_SOCKET }) });
                });
                console.log('finished ' + bot);
            }
        `);
        await received('sdk-ready');
        start('graceful');
        start('forced', script, '/fleet/toolkit.sock');
        for (const bot of ['graceful', 'forced']) {
            const ready = await received('sdk-message', bot, 'running');
            expect(ready.message).toEqual({ type: 'running', pid: pool.pid, bot, cwd: dir, helperIsMain: false,
                ...(bot === 'forced' && { toolkitSocket: '/fleet/toolkit.sock' }) });
            expect((await received('sdk-stderr', bot)).chunk).toBe('worker ' + bot + '\n');
        }

        pool.send({ type: 'sdk-stop', sessionId: 'graceful' });
        expect((await received('sdk-ended', 'graceful')).exitCode).toBe(23);
        expect((await received('sdk-stdout', 'graceful')).chunk).toBe('finished graceful\n');
        pool.send({ type: 'sdk-message', sessionId: 'forced', message: { type: 'ping' } });
        expect((await received('sdk-message', 'forced', 'pong')).message?.bot).toBe('forced');
        pool.send({ type: 'sdk-stop', sessionId: 'forced', force: true });
        expect((await received('sdk-ended', 'forced')).exitCode).toBe(137);

        start('unhandled');
        await received('sdk-message', 'unhandled', 'running');
        pool.send({ type: 'sdk-stop', sessionId: 'unhandled' });
        expect((await received('sdk-ended', 'unhandled')).exitCode).toBe(143);

        start('exits');
        await received('sdk-message', 'exits', 'running');
        pool.send({ type: 'sdk-message', sessionId: 'exits', message: { type: 'exit' } });
        expect((await received('sdk-ended', 'exits')).exitCode).toBe(7);

        const burst = join(dir, 'burst.ts');
        await Bun.write(burst, burstSource);
        start('burst', burst);
        await received('sdk-ended', 'burst');
        const outputs = messages.filter(e => e.sessionId === 'burst' && e.type !== 'sdk-started');
        expect(outputs.map(e => e.message?.type ?? e.chunk ?? e.type)).toEqual([
            [0, 1, 2].map(i => '[rs-activity-audit] ' + i + '\n').join(''),
            'ack', '[rs-activity-audit] last\n', 'sdk-ended',
        ]);

        // Run a real, main-guarded catalog task through the same release entry
        // path. Its missing password must fail before any network connection.
        start('mining', join(import.meta.dir, 'tasks/mine-resources.ts'));
        expect((await received('sdk-ended', 'mining')).exitCode).toBe(1);
        await received('sdk-stderr', 'mining', 'Failed to connect');
    } finally {
        pool.kill();
        await pool.exited;
        await rm(dir, { recursive: true, force: true });
    }
}, 15000);

test('coastal production binds the cyclic provider before the combat activity can await it', async () => {
    const source = await Bun.file(join(import.meta.dir, 'tasks/item-providers.ts')).text();
    // The import wait was runtime/entry-graph dependent; preserve the static
    // binding even on runtimes that happen to resolve the old dynamic import.
    expect(source).toMatch(/import\s+\{\s*fishSharks\s*\}\s+from\s+['"]\.\/fish-sharks['"]/);
    expect(source).not.toMatch(/import\s*\(\s*['"]\.\/fish-sharks['"]\s*\)/);
});

test.each([0, 225])('fresh Fleet SDK worker completes the Hill Giants 250-shark reserve from %i banked sharks', async banked => {
    const worker = new Worker(join(import.meta.dir, 'runtime-task-worker.ts'), {
        env: {
            RS_FLEET_TASK_ENTRY: join(import.meta.dir, 'test-fixtures/combat-food-worker.ts'),
            RS_FLEET_TASK_DIR: import.meta.dir,
            RS_ACTIVITY_AUDIT: '1', RS_PLANNED: '1', RS_TEST_COMBAT_BANKED: String(banked),
            RS_ACTIVITY_PENDING_FOOD_RESERVE: banked ? '250' : '0',
        },
    });
    let exited = false;
    const output: string[] = [];
    const errors: string[] = [];
    worker.on('message', message => {
        if (message.type === 'stdout') output.push(message.chunk);
        if (message.type === 'stderr') errors.push(message.chunk);
    });
    try {
        const code = await new Promise<number>((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('Combat reserve worker stalled: ' + output.join('').slice(-1500))), 8000);
            worker.once('error', error => { clearTimeout(timeout); reject(error); });
            worker.once('exit', code => { exited = true; clearTimeout(timeout); resolve(code); });
        });
        if (code !== 0) throw new Error(errors.join('') || output.join('').slice(-2000));
        const lines = output.join('').split('\n');
        const events = lines.filter(line => line.startsWith('[rs-activity-audit] ')).map(line => JSON.parse(line.slice('[rs-activity-audit] '.length)));
        const request = events.findIndex(e => e.name === 'combat-food-reserve-requested' && e.target === 250 && e.banked === banked);
        const acquire = events.findIndex(e => e.name === 'item-acquisition' && e.plan.provider === 'fish' &&
            e.plan.deficits[0].missing === 250 - banked);
        const partial = events.findIndex(e => e.name === 'fishing-production-order' && e.banked > banked && e.banked < 250);
        const ready = events.findIndex(e => e.name === 'combat-food-reserve-ready' && e.target === 250 && e.banked === 250);
        const supplies = events.findIndex(e => e.name === 'hill-giant-supplies' && e.food.length === 4 && e.hasBrassKey);
        expect(request).toBeGreaterThanOrEqual(0);
        expect(acquire).toBeGreaterThan(request);
        expect(partial).toBeGreaterThan(acquire);
        expect(ready).toBeGreaterThan(partial);
        expect(supplies).toBeGreaterThan(ready);
        expect(lines).toContain('Verified 250-shark reserve, 4 withdrawn, 246 banked, Hill Giants departure');
    } finally {
        if (!exited) void worker.terminate();
    }
}, 12_000);
