import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, statfs, symlink, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

type Loaded<T> = { revision: string | undefined; value: T };
type TaskRelease = { revision: string | undefined; path: string; sha: string; retain?(): () => Promise<void>; release(): Promise<void> };
type Snapshot = { directory: Promise<string>; references: number };
type LoadOptions<T> = {
    taskScripts?(policy: T): readonly string[];
    resolveRevision?(): Promise<string | undefined>;
    lastGoodPath?: string;
};
type PolicyBundle = { revision: string; code: string };

const commitHash = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const snapshotDirectoryName = /^\.fleet-tasks-(?:[a-f0-9]{40}|[a-f0-9]{64})-[a-zA-Z0-9]{6}$/;
const snapshotPaths = ['control', 'sdk', 'server/vendor/rsmod-pathfinder', 'wiki/items', 'server/content/pack/loc.pack'];
const locationScripts = 'server/content/scripts';
const enrollment = 'control/dashboard-enrollment.json';

export function taskSnapshotCache(stateDirectory: string) {
    return join(stateDirectory, 'task-snapshots');
}

type SnapshotSpace = (path: string) => Promise<{ bavail: number; bsize: number }>;
export function dashboardRevisions(sourceDirectory: string, runtimeDirectory: string, snapshotCache = runtimeDirectory,
    readSpace: SnapshotSpace = statfs) {
    const source = resolve(sourceDirectory);
    const root = dirname(source);
    const gitDirectory = join(root, '.git');
    const snapshots = new Map<string, Snapshot>();
    const comparisons = new Map<string, Promise<string[]>>();
    const activeDirectories = new Set<string>();
    let snapshotOperations = Promise.resolve();

    function serializeSnapshotOperation<T>(operation: () => Promise<T>) {
        const result = snapshotOperations.then(operation);
        snapshotOperations = result.then(() => {}, () => {});
        return result;
    }

    async function git(...args: string[]) {
        const child = Bun.spawn(['git', ...args], { cwd: root, stdout: 'pipe', stderr: 'pipe' });
        const [stdout, stderr, exitCode] = await Promise.all([
            new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited,
        ]);
        if (exitCode !== 0) throw new Error(`Could not read the Fleet Desk checkout: ${stderr.trim()}`);
        return stdout;
    }

    async function head() {
        const read = (path: string) => readFile(join(gitDirectory, path), 'utf8').then(text => text.trim()).catch(() => '');
        const file = await read('HEAD');
        const ref = /^ref: (refs\/heads\/[a-z0-9_./-]+)$/i.exec(file)?.[1];
        const direct = ref && !ref.includes('..') ? await read(ref) : file;
        if (commitHash.test(direct)) return direct;
        // Packed refs and linked worktrees do not have this checkout's loose ref.
        const [detectedRoot, revision] = (await git('rev-parse', '--show-toplevel', '--verify', 'HEAD')).trim().split('\n');
        if (detectedRoot !== root || !revision || !commitHash.test(revision)) {
            throw new Error('The Fleet Desk source is not a Git checkout.');
        }
        return revision;
    }

    async function changedPaths(from: string, to: string): Promise<readonly string[]> {
        if (!commitHash.test(from) || !commitHash.test(to)) throw new Error('Unknown task release.');
        if (from === to) return [];
        const key = `${from}:${to}`;
        let result = comparisons.get(key);
        if (!result) {
            result = git('diff', '--no-renames', '--name-only', '-z', from, to, '--').then(body => body.split('\0').filter(Boolean));
            comparisons.set(key, result);
            if (comparisons.size > 32) comparisons.delete(comparisons.keys().next().value!);
        }
        try { return await result; }
        catch (error) { comparisons.delete(key); throw error; }
    }

    function toolkitTransportCatalog(revision: string) {
        if (!commitHash.test(revision)) throw new Error('Unknown toolkit transport release.');
        return git('show', revision + ':sdk/navgrid/transports.json');
    }

    async function build(entry: string, revision: string, label: string): Promise<PolicyBundle> {
        // Read source inputs from one immutable commit, even while Git updates the checkout.
        const result = await Bun.build({
            entrypoints: [join(source, entry)],
            target: 'bun',
            format: 'esm',
            packages: 'external',
            // Preserve the matching browser revision in the last-good supervisor bundle too.
            define: entry === 'dashboard-supervisor-policy.ts'
                ? { 'process.env.FLEET_SUPERVISOR_BUILD': JSON.stringify(revision) } : undefined,
            plugins: [{
                name: 'fleet-desk-revision',
                setup(builder) {
                    builder.onLoad({ filter: /\.[cm]?[jt]s$|\.json$/ }, async ({ path }) => {
                        const filename = relative(root, path);
                        const suffix = filename.split('.').at(-1);
                        const loader = suffix === 'json' ? 'json' : suffix?.endsWith('ts') ? 'ts' : 'js';
                        return { contents: await git('show', `${revision}:${filename}`), loader };
                    });
                },
            }],
        });
        const output = result.outputs[0];
        if (!result.success || result.outputs.length !== 1 || !output) throw new Error(`Fleet Desk ${label} did not build as one module.`);
        return { revision, code: await output.text() };
    }

    async function instantiate<T>({ revision, code }: PolicyBundle, valid: (module: unknown) => boolean, label: string): Promise<Loaded<T>> {
        const directory = await mkdtemp(join(resolve(runtimeDirectory), '.fleet-policy-'));
        const modulePath = join(directory, 'policy.mjs');
        try {
            await symlink(join(root, 'node_modules'), join(directory, 'node_modules'), 'dir');
            await writeFile(modulePath, code, { mode: 0o600 });
            const value: unknown = await import(pathToFileURL(modulePath).href);
            if (!valid(value)) throw new Error(`Fleet Desk ${label} is incompatible with the running worker.`);
            return { revision, value: value as T };
        } finally {
            // Each bundle is imported exactly once. Active releases and in-flight
            // requests own their exports, so Bun need not retain the temporary URL.
            delete createRequire(import.meta.url).cache[modulePath];
            await rm(directory, { recursive: true, force: true });
        }
    }

    // Verify committed source without executing tasks in the controller. Once a
    // release is active, a later release only has to scan changed script blobs.
    let verifiedTasks = new Map<string, string>();
    async function verifyTaskEntries(revision: string, scripts: readonly string[]) {
        const files = new Set(scripts.map(script => {
            if (!/^[a-z0-9-]+(?:\/[a-z0-9-]+)*\.ts$/.test(script)) throw new Error('Invalid Fleet Desk task script.');
            return 'control/tasks/' + script;
        }));
        const tree = await git('ls-tree', '-r', '-z', revision, '--', ...files);
        const verified = new Map<string, string>();
        const scanner = new Bun.Transpiler({ loader: 'ts' });
        for (const row of tree.split('\0')) {
            const match = /^100(?:644|755) blob ([a-f0-9]+)\t(.+)$/.exec(row);
            if (!match || !files.delete(match[2]!)) continue;
            const path = match[2]!, blob = match[1]!;
            if (verifiedTasks.get(path) !== blob &&
                !scanner.scan(await git('cat-file', 'blob', blob)).exports.includes('runFleetTask')) {
                throw new Error(path + ' must export runFleetTask for the shared adapter.');
            }
            verified.set(path, blob);
        }
        if (files.size) throw new Error('Missing Fleet Desk task script: ' + [...files].join(', '));
        verifiedTasks = verified;
    }

    function load<T>(entry: string, valid: (module: unknown) => boolean, label: string, fallback?: T, options: LoadOptions<T> = {}) {
        let current: Loaded<T> | undefined;
        let failedRevision: string | undefined;
        let retryAfter = 0;
        let loading: Promise<Loaded<T>> | undefined;

        return function loadCurrent() {
            if (loading) return loading;
            loading = (async () => {
                let revision: string | undefined;
                try {
                    revision = options.resolveRevision ? await options.resolveRevision() : await head();
                    if (current && current.revision === revision) return current;
                    if (revision === undefined && fallback !== undefined) return { revision, value: fallback };
                    if (!revision || !commitHash.test(revision)) throw new Error('Unknown Fleet Desk revision.');
                    if (current && revision === failedRevision && Date.now() < retryAfter) return current;
                    const bundle = await build(entry, revision, label);
                    const candidate = await instantiate<T>(bundle, valid, label);
                    if (options.taskScripts) await verifyTaskEntries(revision, options.taskScripts(candidate.value));
                    current = candidate;
                    failedRevision = undefined;
                    if (options.lastGoodPath) {
                        const path = options.lastGoodPath;
                        const temporary = path + '.' + crypto.randomUUID();
                        try {
                            await writeFile(temporary, JSON.stringify(bundle) + '\n', { mode: 0o600, flag: 'wx' });
                            await rename(temporary, path);
                        } catch {
                            await rm(temporary, { force: true }).catch(() => {});
                            console.error(`Could not record the last compatible Fleet Desk ${label}.`);
                        }
                    }
                    return current;
                } catch (error) {
                    if (!current && options.lastGoodPath) {
                        const previous = await readFile(options.lastGoodPath, 'utf8')
                            .then((value): Partial<PolicyBundle> | null => JSON.parse(value)).catch(() => null);
                        if (typeof previous?.revision === 'string' && commitHash.test(previous.revision) && typeof previous.code === 'string') {
                            current = await instantiate<T>({ revision: previous.revision, code: previous.code }, valid, label);
                        }
                    }
                    if (!current) {
                        if (revision === undefined && fallback !== undefined) return { revision, value: fallback };
                        throw error;
                    }
                    console.error(`Keeping the previous Fleet Desk ${label}`, error);
                    failedRevision = revision;
                    retryAfter = Date.now() + 30_000;
                    return current;
                } finally {
                    loading = undefined;
                }
            })();
            return loading;
        };
    }

    async function snapshotBytes(revision: string, blockSize: number) {
        const tree = await git('ls-tree', '-rlz', revision, '--', ...snapshotPaths, locationScripts);
        const directories = new Set<string>(['.']);
        let bytes = 0;
        for (const entry of tree.split('\0').filter(Boolean)) {
            const tab = entry.indexOf('\t');
            const filename = entry.slice(tab + 1);
            if (filename === enrollment || (filename.startsWith(locationScripts + '/') && !filename.endsWith('.loc'))) continue;
            const size = / blob [a-f0-9]+\s+(\d+)$/.exec(entry.slice(0, tab))?.[1];
            if (size === undefined) continue;
            bytes += Math.ceil(Number(size) / blockSize) * blockSize;
            for (let parent = dirname(filename); !directories.has(parent); parent = dirname(parent)) directories.add(parent);
        }
        // Allow one block per directory, the dependency symlink and filesystem metadata.
        return bytes + (directories.size + 1) * blockSize + 1024 * 1024;
    }

    async function snapshotShortage(path: string, required: number) {
        const { bavail, bsize } = await readSpace(path);
        const findmnt = Bun.which('findmnt');
        const mount = findmnt && Bun.spawnSync([findmnt, '--noheadings', '--output', 'TARGET', '--target', path], { stderr: 'ignore' });
        const mountPath = mount && mount.success ? mount.stdout.toString().trim() : path;
        const available = (bavail * bsize).toLocaleString('en-US');
        return new Error(`Fleet Desk task snapshot cache on mount ${mountPath} (${snapshotCache}) has ${available} bytes available. ${required.toLocaleString('en-US')} bytes are required. Free space and retry the launch.`);
    }

    // Only the worker owns the cache. Its pins include adapter and planner
    // references that are invisible to the Monitor task list.
    async function reclaimSnapshots(background: boolean) {
        const root = await lstat(snapshotCache).catch((error: NodeJS.ErrnoException) => {
            if (error.code !== 'ENOENT') throw error;
        });
        if (!root?.isDirectory()) return 0;
        let removed = 0;
        for (const entry of await readdir(snapshotCache, { withFileTypes: true })) {
            if (!entry.isDirectory() || !snapshotDirectoryName.test(entry.name)) continue;
            const path = join(snapshotCache, entry.name);
            const reclaim = async () => {
                if (activeDirectories.has(path)) return;
                await rm(path, { recursive: true, force: true });
                removed++;
            };
            // Extraction already holds the queue when it needs space. Background
            // work takes one turn per directory so launches can run between them.
            if (!background) await reclaim();
            else await serializeSnapshotOperation(reclaim).catch(error =>
                console.error('[fleet-snapshots] Could not reclaim', entry.name, error));
        }
        return removed;
    }

    function startSnapshotCleanup(intervalMs = 60 * 60 * 1000) {
        let stopped = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        async function sweep() {
            try {
                const count = await reclaimSnapshots(true);
                if (count) console.log('[fleet-snapshots] Removed unused snapshot directories:', count);
            } catch (error) {
                console.error('[fleet-snapshots] Cache scan failed.', error);
            }
            if (!stopped) {
                timer = setTimeout(sweep, intervalMs);
                timer.unref();
            }
        }
        void sweep();
        return () => {
            stopped = true;
            clearTimeout(timer);
        };
    }

    async function ensureSnapshotSpace(revision: string) {
        try {
            await mkdir(snapshotCache, { recursive: true, mode: 0o700 });
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'ENOSPC') throw error;
            const parent = dirname(snapshotCache);
            throw await snapshotShortage(parent, await snapshotBytes(revision, (await readSpace(parent)).bsize));
        }
        const space = await readSpace(snapshotCache);
        const required = await snapshotBytes(revision, space.bsize);
        if (space.bavail * space.bsize >= required) return required;

        await reclaimSnapshots(false);
        const afterCleanup = await readSpace(snapshotCache);
        if (afterCleanup.bavail * afterCleanup.bsize < required) throw await snapshotShortage(snapshotCache, required);
        return required;
    }

    async function extractTaskSnapshot(revision: string) {
        const required = await ensureSnapshotSpace(revision);
        let directory: string | undefined;
        try {
            directory = await mkdtemp(join(snapshotCache, `.fleet-tasks-${revision}-`));
            // Include script imports and runtime assets such as gear wiki pages and the
            // local pathfinder and its location metadata. Exclude profiles, credentials, and Git metadata.
            // Keep the archive in a kernel pipe. Forwarding Git's stdout through a
            // Bun ReadableStream can surface an unhandled EPIPE if the extractor
            // closes stdin. pipefail preserves errors from either process.
            const extraction = Bun.spawn(['bash', '-o', 'pipefail', '-c',
                'destination=$1; shift; git archive --format=tar "$@" | tar -xf - -C "$destination"',
                'fleet-snapshot-extraction', directory, revision, '--',
                ...snapshotPaths, `:(glob)${locationScripts}/**/*.loc`, `:(exclude)${enrollment}`], {
                cwd: root, stdout: 'ignore', stderr: 'pipe', env: { ...process.env, LC_ALL: 'C' },
            });
            const [exitCode, errorText] = await Promise.all([extraction.exited, new Response(extraction.stderr).text()]);
            if (exitCode !== 0) {
                if (errorText.includes('No space left on device')) throw await snapshotShortage(snapshotCache, required);
                throw new Error(`Could not extract Fleet Desk tasks at ${revision}: ${errorText.trim()}`);
            }
            await symlink(join(root, 'node_modules'), join(directory, 'node_modules'), 'dir');
            activeDirectories.add(directory);
            return directory;
        } catch (error) {
            if (directory) await rm(directory, { recursive: true, force: true });
            if ((error as NodeJS.ErrnoException).code === 'ENOSPC') throw await snapshotShortage(snapshotCache, required);
            throw error;
        }
    }

    async function taskHash(path: string) {
        return createHash('sha256').update(new Uint8Array(await Bun.file(path).arrayBuffer())).digest('hex');
    }

    async function pinSnapshot(revision: string, filename: string) {
        if (!commitHash.test(revision)) throw new Error('Invalid Fleet Desk task revision.');
        const commit = revision;
        let snapshot = snapshots.get(commit);
        if (!snapshot) {
            snapshot = { directory: serializeSnapshotOperation(() => extractTaskSnapshot(commit)), references: 0 };
            snapshots.set(commit, snapshot);
        }
        const pinned = snapshot;
        function retain() {
            pinned.references++;
            let released = false;
            return async () => {
                if (released) return;
                released = true;
                if (--pinned.references === 0) await remove();
            };
        }
        async function remove() {
            snapshots.delete(commit);
            await serializeSnapshotOperation(async () => {
                const directory = await pinned.directory.catch(() => undefined);
                if (!directory) return;
                try { await rm(directory, { recursive: true, force: true }); }
                finally { activeDirectories.delete(directory); }
            });
        }
        const release = retain();
        try {
            return { path: join(await pinned.directory, filename), release, retain };
        } catch (error) {
            await release();
            throw error;
        }
    }

    async function pinTask(revision: string | undefined, script: string): Promise<TaskRelease> {
        if (!/^[a-z0-9-]+(?:\/[a-z0-9-]+)*\.ts$/.test(script)) throw new Error('Invalid Fleet Desk task script.');
        if (revision === undefined) {
            const path = join(source, 'tasks', script);
            return { revision, path, sha: await taskHash(path), async release() {} };
        }
        const pin = await pinSnapshot(revision, join('control', 'tasks', script));
        try { return { ...pin, revision, sha: await taskHash(pin.path) }; }
        catch (error) { await pin.release(); throw error; }
    }

    return { head, load, pinTask, startSnapshotCleanup, changedPaths, toolkitTransportCatalog,
        pinToolkitPlanner: (revision: string) => pinSnapshot(revision, 'sdk/navgrid/planner-service.ts') };
}
