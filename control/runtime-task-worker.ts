// Worker globals belong to one task. Adapt the CLI's output, control IPC and
// termination signal here so pinned task modules keep their normal contracts.
import { workerProfile } from './runtime-profile';
import { basename } from 'node:path';
import { Console } from 'node:console';
import { Writable } from 'node:stream';
import { parentPort } from 'node:worker_threads';
import { pathToFileURL } from 'node:url';

const port = parentPort!;
const script = process.env.RS_FLEET_TASK_ENTRY!;
process.argv = [process.execPath, script];
// Eligible task files are absolute; SDK cwd-based path construction must
// likewise resolve relative to the managed bot directory.
process.cwd = () => process.env.RS_FLEET_TASK_DIR!;

// Batch only consecutive audit writes within this turn. Never hold a reply
// or unrelated log behind a timer, or wait for another tick to send evidence.
let pending = '';
let queued = false;
function flushAudit() {
    if (!pending) return;
    const start = performance.now();
    port.postMessage({ type: 'stdout', chunk: pending });
    pending = '';
    profile.observe('postMs', performance.now() - start);
    profile.observe('auditBatches', 1);
}
process.on('exit', flushAudit);

function output(type: 'stdout' | 'stderr') {
    return new Writable({
        decodeStrings: false,
        write(chunk, _encoding, done) {
            const text = typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString();
            if (type === 'stdout' && text.startsWith('[rs-activity-audit] ')) {
                profile.observe('auditLines', 1);
                pending += text;
                if (pending.length >= 32_768) flushAudit();
                else if (!queued) {
                    queued = true;
                    queueMicrotask(() => { queued = false; flushAudit(); });
                }
            } else {
                flushAudit();
                port.postMessage({ type, chunk: text });
            }
            done();
        },
    });
}

const stdout = output('stdout');
const stderr = output('stderr');
globalThis.console = new Console(stdout, stderr);
process.stdout.write = stdout.write.bind(stdout);
process.stderr.write = stderr.write.bind(stderr);
Object.defineProperties(process, {
    connected: { configurable: true, value: true },
    send: { configurable: true, value: (message: unknown) => {
        flushAudit();
        port.postMessage({ type: 'message', message });
        return true;
    } },
});
port.on('message', command => {
    flushAudit();
    if (command.type === 'message') process.emit('message', command.message, undefined);
    if (command.type === 'stop') {
        if (!process.listenerCount('SIGTERM')) process.exit(143);
        process.emit('SIGTERM', 'SIGTERM');
    }
});

// Worker-local JS heap only. RSS belongs to the host process.
const profile = workerProfile(basename(script), process.env.RS_HEAP_KIND === 'default' ? 'default' : 'small');
Object.defineProperty(globalThis, Symbol.for('rs-sdk.profile'), { value: profile.observe });
function reportHeap() {
    flushAudit();
    const usage = process.memoryUsage();
    process.send?.({ type: 'worker-heap', profile: { ...profile.sample(), measuredAt: Date.now(),
        heapTotal: usage.heapTotal, externalBytes: usage.external }, heapBytes: usage.heapUsed });
}
setTimeout(reportHeap, 2_000).unref();
setTimeout(() => {
    reportHeap();
    setInterval(reportHeap, 5_000).unref();
}, 5_000 + Number(process.env.RS_HEAP_SAMPLE_OFFSET ?? 0)).unref();

async function run() {
    port.postMessage({ type: 'ready' });
    try {
        // Bun's import.meta.main is false even for a worker entry. Apply CLI
        // semantics to just this pinned script, including older task revisions.
        const entry = new RegExp('^' + script.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$');
        Bun.plugin({
            name: 'fleet-sdk-task-entry',
            setup(build) {
                build.onLoad({ filter: entry }, async ({ path }) => {
                    const transpiler = new Bun.Transpiler({ loader: 'ts', define: { 'import.meta.main': 'true' } });
                    return { contents: transpiler.transformSync(await Bun.file(path).text()), loader: 'js' };
                });
            },
        });
        await import(pathToFileURL(script).href);
    } catch (error) {
        console.error(error instanceof Error ? error.stack : error);
        process.exitCode = 1;
    } finally {
        flushAudit();
        process.exit(Number(process.exitCode ?? 0));
    }
}

void run();
