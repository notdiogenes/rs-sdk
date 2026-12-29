// Run with bun control/benchmark-supervisor-memory.ts [deployments] in a fresh process.
// Exercise the live loader and database code with isolated Git, SQLite and runtime state.
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { supervisorMemory } from './dashboard-memory';
import type { RuntimeCall } from './dashboard-runtime-transport';
import { createDashboardSupervisorHandler } from './dashboard-supervisor-service';

const deployments = Number(process.argv[2] ?? 30);
assert(Number.isSafeInteger(deployments) && deployments > 0);
assert(!process.env.RS_FLEET_SUPERVISOR_REVISION, 'Run without a pinned supervisor revision');
const root = mkdtempSync(join(process.cwd(), '.fleet-memory-test-'));
const source = join(root, 'control');
const state = join(root, 'state');
const entry = 'dashboard-supervisor-policy.ts';
function git(...args: string[]) {
    const child = Bun.spawnSync(['git', '-c', 'user.name=Fleet test', '-c', 'user.email=fleet@example.test',
        '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, stderr: 'pipe' });
    if (!child.success) throw new Error(child.stderr?.toString() || `git failed with exit code ${child.exitCode}`);
    return child.stdout.toString().trim();
}
const call = (async (op: string) => {
    if (op === 'authenticate') return 'fixture';
    if (op === 'monitor') return { sampledAt: Date.now(), sampleIntervalMs: 500, processes: [], history: [], downsampled: false };
    if (op === 'monitorEvents') return [];
    throw new Error('Unexpected runtime call ' + op);
}) as RuntimeCall;

try {
    mkdirSync(state);
    // Copy only the actual policy inputs, then let dashboardRevisions rebuild from Git each time.
    const build = await Bun.build({
        entrypoints: [join(import.meta.dir, entry)], target: 'bun', packages: 'external',
        plugins: [{
            name: 'benchmark-inputs',
            setup(builder) {
                builder.onLoad({ filter: /\.[cm]?[jt]s$|\.json$/ }, async ({ path }) => {
                    const name = relative(join(import.meta.dir, '..'), path);
                    assert(!name.startsWith('..'));
                    const contents = await Bun.file(path).text();
                    await Bun.write(join(root, name), contents);
                    return { contents, loader: path.endsWith('.ts') ? 'ts' : path.endsWith('.json') ? 'json' : 'js' };
                });
            },
        }],
    });
    assert(build.success);
    git('init', '-q');
    git('add', '.');
    git('commit', '-qm', 'Initial policy');
    const handle = await createDashboardSupervisorHandler(source, state, {
        health: async () => ({ protocol: 1, pid: 1 }), call,
    });
    async function request(path: string) {
        const response = await handle(new Request('http://fleet.test/' + path));
        assert.equal(response.status, 200);
        return response.json();
    }
    console.log('deploy\tms\tRSS MiB\tmodules\tdb\twal\topen');
    for (let i = 0; i <= deployments; i++) {
        if (i) {
            appendFileSync(join(source, entry), '\nexport const revision' + i + ' = ' + i + ';\n');
            git('commit', '-qam', 'Revision ' + i);
        }
        const expected = git('rev-parse', 'HEAD');
        const start = performance.now();
        // An interval poll may have started just before HEAD moved.
        const health = () => request('internal/supervisor-health');
        if ((await health()).revision !== expected) assert.equal((await health()).revision, expected);
        const [metrics, monitor] = await Promise.all([
            request('bots/activity?view=aws-metrics'), request('bots/activity?view=monitor'),
        ]);
        assert(Array.isArray(metrics.rows));
        assert.equal(monitor.supervisor.pid, process.pid);
        const ms = Math.round(performance.now() - start);
        const { bytes, counts } = await supervisorMemory();
        console.log([i, ms, (bytes.rss! / 1048576).toFixed(2), counts.policyModules,
            counts.metricsFiles, counts.writeAheadLogs, counts.openDescriptors].join('\t'));
        assert.equal(counts.policyModules, 0);
        if (counts.openDescriptors !== undefined) {
            assert.equal(counts.metricsFiles, 1);
            assert.equal(counts.writeAheadLogs, 1);
        }
    }
} finally {
    rmSync(root, { recursive: true, force: true });
}
