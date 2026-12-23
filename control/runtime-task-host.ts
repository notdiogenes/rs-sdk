// A Fleet Desk task group is one OS process; each run has its own Bun worker,
// module registry, credentials and SDK connection. Only the supervisor has IPC.
import { sdkHostSampler } from './runtime-sdk-host-profile';
import { useSmallHeap } from './runtime-profile';
import { isAbsolute, join } from 'node:path';

type Start = { type: 'sdk-start'; sessionId: string; bot: string; script: string; env: Record<string, string | undefined>; cwd: string };
type Command = Start | { type: 'sdk-stop'; sessionId: string; force?: boolean }
    | { type: 'sdk-message'; sessionId: string; message: unknown };

type Run = { bot: string; worker: Worker; script: string; smol: boolean; forced: boolean };
const runs = new Map<string, Run>();
const send = (message: object) => process.send?.(message);

function start(command: Start) {
    const { sessionId, bot, script, env, cwd } = command;
    if (runs.has(sessionId)) return; // A repeated start must not replace a live run.
    try {
        if (!isAbsolute(script) || !isAbsolute(cwd)) throw new Error('Expected an absolute task script and working directory.');
        if (Array.from(runs.values()).some(run => run.bot === bot)) throw new Error('This bot already has a running SDK task.');
        // Bun workers stringify undefined environment values; preserve absent values across IPC.
        const workerEnv = Object.fromEntries(Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined));
        // Pair identical tasks in this pool. Keep the first on its existing small heap.
        const peers = [...runs.values()];
        const smol = !peers.some(r => r.script === script && r.smol)
            || useSmallHeap(process.env.RS_FLEET_HEAP_MODE, peers.filter(r => !r.smol).length);
        const offset = [...bot].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 8000, 0);
        const worker = new Worker(join(import.meta.dir, 'runtime-task-worker.ts'), {
            name: bot, smol,
            env: { ...workerEnv, RS_HEAP_SAMPLE_OFFSET: String(offset), RS_HEAP_KIND: smol ? 'small' : 'default',
                RS_FLEET_TASK_ENTRY: script, RS_FLEET_TASK_DIR: cwd },
        });
        const run = { bot, worker, script, smol, forced: false };
        runs.set(sessionId, run);
        // Coalesce bursts only. Drain before other IPC and before reporting exit.
        let pending = '';
        let timer: ReturnType<typeof setTimeout> | undefined;
        function flush() {
            if (timer) clearTimeout(timer);
            timer = undefined;
            if (pending) send({ type: 'sdk-stdout', sessionId, chunk: pending });
            pending = '';
        }
        worker.onmessage = ({ data }) => {
            if (runs.get(sessionId) !== run) return;
            if (data.type === 'stdout') {
                pending += data.chunk;
                if (pending.length >= 32_768) flush();
                else timer ??= setTimeout(flush, 8);
                return;
            }
            flush();
            if (data.type === 'ready') send({ type: 'sdk-started', sessionId });
            if (data.type === 'stderr') send({ type: 'sdk-' + data.type, sessionId, chunk: data.chunk });
            if (data.type === 'message') send({ type: 'sdk-message', sessionId, message: data.message });
        };
        worker.onerror = event => {
            flush();
            send({ type: 'sdk-stderr', sessionId, chunk: String(event.message) + '\n' });
        };
        worker.addEventListener('close', event => {
            flush();
            runs.delete(sessionId);
            send({ type: 'sdk-ended', sessionId, exitCode: run.forced ? 137 : (event as CloseEvent).code });
        });
    } catch (error) {
        send({ type: 'sdk-ended', sessionId, exitCode: 1, error: error instanceof Error ? error.message : String(error) });
    }
}

process.on('message', (command: Command) => {
    if (!command || typeof command.sessionId !== 'string') return;
    if (command.type === 'sdk-start') return start(command);
    const run = runs.get(command.sessionId);
    if (!run) return;
    if (command.type === 'sdk-stop' && command.force) {
        run.forced = true;
        run.worker.terminate();
    } else if (command.type === 'sdk-stop') {
        run.worker.postMessage({ type: 'stop' });
    } else if (command.type === 'sdk-message') {
        run.worker.postMessage({ type: 'message', message: command.message });
    }
});

process.on('disconnect', () => process.exit(0));
const sampleHost = sdkHostSampler();
setInterval(() => {
    const profile = sampleHost(runs.size);
    if (runs.size) send({ type: 'sdk-host-profile', profile });
}, 1000).unref();
send({ type: 'sdk-ready' });
