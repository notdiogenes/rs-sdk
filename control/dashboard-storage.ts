import { execFile } from 'node:child_process';
import { lstat, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';

type Root = { path: string; label: string; kind: 'state' | 'checkout' | 'config' | 'cache' | 'system' };
type Size = { label: string; bytes: number; updated: number };
type Group = Size & { children: Size[] };
const MiB = 1024 * 1024;

export async function storageRoots(state: string, home = homedir()): Promise<Root[]> {
    const roots: Root[] = [{ path: state, label: '/state', kind: 'state' }];
    for (const entry of await readdir(home, { withFileTypes: true })) {
        if (entry.isDirectory() && /^rs-sdk(?:[_.-][a-zA-Z0-9_.-]+)?$/.test(entry.name))
            roots.push({ path: join(home, entry.name), label: '/' + entry.name, kind: 'checkout' });
    }
    for (const name of ['.config/rs-sdk-control', '.config/rs-sdk-github-sync', '.bun/install/cache', '.cargo', '.rustup', '.cache']) {
        roots.push({ path: join(home, name), label: '/' + name.replace('.config/', '').replace('.bun/install/cache', 'bun-cache'), kind: name.startsWith('.config/') ? 'config' : 'cache' });
    }
    for (const path of ['/var/log', '/var/cache', '/var/lib', '/usr', '/opt'])
        roots.push({ path, label: path.replace('/var/', '/var-'), kind: 'system' });
    const present: Root[] = [];
    for (const root of roots) {
        if (await lstat(root.path).then(s => s.isDirectory(), () => false)) present.push(root);
    }
    return present;
}

// Show only known project categories. Never publish arbitrary file names or absolute home paths.
function category(kind: Root['kind'], path: string) {
    if (kind === 'state') {
        const snapshot = /^task-snapshots\/\.fleet-tasks-([a-f0-9]{40}|[a-f0-9]{64})-[a-zA-Z0-9]{6}$/.exec(path);
        if (snapshot) return 'task-snapshots/' + snapshot[1]!.slice(0, 12) + path.slice(-7);
        if (/^(task-snapshots|bots|fleet-gateways|logs|backups|[a-z-]+\.sqlite(?:-wal|-shm)?|supervisor\.last-good)$/.test(path)) return path;
    }
    if (kind === 'checkout' && /^([\w.-]+|\.git\/objects|server\/(engine|webclient|lite-rust))$/.test(path)
        && /^(\.git|control|sdk|server|node_modules|wiki|bots|logs|tmp|dist|target|training|pvp|artifacts|data|tools|bench|reports|castle-wars)(\/|$)/.test(path)) return path;
    if (kind === 'config' && /^(lite|pathfinder)-releases\/[a-f0-9]{40,64}$/.test(path)) return path;
    if (kind === 'config' && /^(lite-releases|pathfinder-releases|logs)$/.test(path)) return path;
    if (kind === 'system' && /^(journal|apt|snapd|docker|lib|share|local|log|atop|syslog|sysstat|systemd|amazon|containerd)$/.test(path)) return path;
    return undefined;
}

// One GNU du traversal counts hard-linked blocks once. Depth limits report detail, not subtree accounting.
export async function measureStorage(roots: Root[]) {
    if (!roots.length) throw new Error('No storage roots');
    const idle = await lstat('/usr/bin/ionice').then(() => ['/usr/bin/ionice', '-c', '3'], () => []);
    const { stdout, partial } = await new Promise<{ stdout: string; partial: boolean }>((resolve, reject) => {
        execFile('/usr/bin/nice', ['-n', '15', ...idle, '/usr/bin/du', '--one-file-system', '--no-dereference',
            '--block-size=1', '--all', '--max-depth=2', '--null', '--time', '--time-style=+%s',
            '--threshold=1M', '--', ...roots.map(root => root.path)],
        { encoding: 'utf8', timeout: 90_000, maxBuffer: 8 * MiB, env: { LC_ALL: 'C' } }, (error, stdout) => {
            if (error && (error.killed || error.code !== 1)) return reject(new Error('Storage scan failed'));
            resolve({ stdout, partial: !!error });
        });
    });
    const groups: Group[] = [];
    const rows = stdout.split('\0').flatMap(line => {
        const match = /^(\d+)\t(-?\d+)\t([\s\S]+)$/.exec(line);
        return match ? [{ bytes: Number(match[1]), updated: Number(match[2]) * 1000, path: match[3]! }] : [];
    });
    for (const root of roots) {
        const total = rows.find(row => row.path === root.path);
        if (!total) continue;
        const children: Size[] = [];
        for (const row of rows) {
            if (!row.path.startsWith(root.path + '/')) continue;
            const label = category(root.kind, relative(root.path, row.path));
            if (label) children.push({ label, bytes: row.bytes, updated: row.updated });
        }
        groups.push({ label: root.label, bytes: total.bytes, updated: total.updated,
            children: children.sort((a, b) => b.bytes - a.bytes).slice(0, 2000) });
    }
    return { sampledAt: Date.now(), partial, groups: groups.sort((a, b) => b.bytes - a.bytes) };
}

// Keep the inventory off the half-second monitor path. Poll a single, bounded job.
export function storageReport(scan: () => ReturnType<typeof measureStorage>) {
    let busy = false;
    let last: Awaited<ReturnType<typeof measureStorage>> | undefined;
    let failed = 0;
    return async (request: Request, authenticate: (request: Request) => Promise<unknown>) => {
        const reply = (data: unknown, status = 200) => Response.json(data, {
            status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
        });
        if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
        if (!request.headers.get('Origin') || !await authenticate(request).catch(() => undefined))
            return reply({ error: 'Sign in to Fleet Desk to scan storage.' }, 401);
        if (new URL(request.url).search !== '?view=storage-report' ||
            request.headers.get('Content-Type')?.split(';')[0] !== 'application/json' ||
            (await request.text()).trim() !== '{}') return reply({ error: 'This report takes no options.' }, 400);
        if (last && Date.now() - last.sampledAt < 300_000) return reply(last);
        if (failed && Date.now() - failed < 60_000) return reply({ error: 'Storage scan unavailable. Retry in a minute.' }, 503);
        if (!busy) {
            busy = true;
            void scan().then(value => { last = value; }, () => { failed = Date.now(); }).finally(() => { busy = false; });
        }
        return reply({ pending: true }, 202);
    };
}
