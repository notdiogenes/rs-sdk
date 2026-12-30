import type { BunPlugin } from 'bun';
import { dirname, join, relative } from 'node:path';
import { DEFAULT_RSA_EXPONENT, DEFAULT_RSA_MODULUS } from '../server/webclient/src/lite/net/login-config';

// Only bundle the checked-out client. Do not execute remotely supplied JS on the dashboard origin.
export function browserBundle(host = 'rs-sdk.maxbittker.com', secure = true,
    checkout?: { directory: string; revision?: string }) {
    const directory = checkout?.directory ?? import.meta.dir;
    const root = dirname(directory);
    // A pull can update the worktree while Bun resolves imports. Read tracked
    // inputs from a single commit, including the worker and MIDI binary.
    let pinned: Promise<string> | undefined;
    // Resolve imports without running a Bun shell inside each concurrent onLoad callback.
    async function git(...args: string[]) {
        const child = Bun.spawn(['git', ...args], { cwd: root, stdout: 'pipe', stderr: 'ignore' });
        const [data, code] = await Promise.all([new Response(child.stdout).arrayBuffer(), child.exited]);
        if (code !== 0) throw new Error('Cannot read the committed browser client.');
        return Buffer.from(data);
    }
    async function revision() {
        const sha = checkout?.revision || (await git('rev-parse', '--verify', 'HEAD')).toString().trim();
        if (!/^[0-9a-f]{40}$/.test(sha)) throw Error('Unknown browser client revision.');
        return sha;
    }
    const sources = new Map<string, Promise<string>>();
    async function build(file: string) {
        const sha = checkout ? await (pinned ??= revision().catch(error => { pinned = undefined; throw error; })) : undefined;
        const read = (path: string) => git('show', sha + ':' + relative(root, path));
        if (file === 'midi') {
            const path = join(directory, '../server/webclient/src/3rdparty/tinymidipcm/tinymidipcm.wasm');
            const bytes = sha ? await read(path) : Buffer.from(await Bun.file(path).arrayBuffer());
            return bytes.toString('base64');
        }
        const worker = file === 'worker';
        if (!worker && file !== 'game') throw new Error('Unknown browser module.');
        const committed: BunPlugin = {
            name: 'fleet-browser-release',
            setup(builder) {
                builder.onLoad({ filter: /\.(?:[cm]?[jt]s|json)$/ }, async ({ path }) => {
                    if (path.includes('/node_modules/')) return;
                    const loader = path.endsWith('.json') ? 'json' : path.endsWith('.ts') ? 'ts' : 'js';
                    return { contents: (await read(path)).toString(), loader };
                });
            },
        };
        const result = await Bun.build({
            entrypoints: [join(directory, worker ? '../server/webclient/src/io/OnDemandWorker.ts' : 'fleet-browser-game.js')],
            plugins: sha ? [committed] : [],
            target: 'browser', minify: true, drop: ['console'],
            define: {
                '__FLEET_BROWSER_REVISION__': JSON.stringify(sha?.slice(0, 8) ?? 'local'),
                'process.env.FLEET_BROWSER_REVISION': JSON.stringify(sha?.slice(0, 8) ?? 'local'),
                'process.env.ENABLE_BOT_SDK': '"true"', 'process.env.SECURE_ORIGIN': '"false"',
                'process.env.LOGIN_RSAE': JSON.stringify(DEFAULT_RSA_EXPONENT),
                'process.env.LOGIN_RSAN': JSON.stringify(DEFAULT_RSA_MODULUS),
                'process.env.BUILD_TIME': JSON.stringify('Fleet Desk'),
                'window.location.host': JSON.stringify(host),
                'window.location.protocol': JSON.stringify(secure ? 'https:' : 'http:'),
                'window.location.search': '""',
                'process.env.FLEET_WORKER_URL': JSON.stringify('/bots/activity?view=browser&file=worker'),
            },
        });
        if (!result.success) throw new Error('Cannot build the browser client.');
        return result.outputs[0]!.text();
    }
    return (file: string) => {
        if (!sources.has(file)) sources.set(file, build(file).catch(error => { sources.delete(file); throw error; }));
        return sources.get(file)!;
    };
}
