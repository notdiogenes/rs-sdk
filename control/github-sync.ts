import { execFile } from 'node:child_process';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const shaPattern = /^[a-f0-9]{40}$/;
const execute = promisify(execFile);
const pollMs = 5 * 60_000;

export async function syncCheckout(checkout: string, repository: string, requested?: string) {
    async function git(...args: string[]) {
        const { stdout } = await execute('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
            cwd: checkout,
            env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
            timeout: 90_000,
            killSignal: 'SIGKILL',
        });
        return stdout.trim();
    }
    if (await git('config', '--local', '--get', 'remote.origin.url') !== `https://github.com/${repository}.git` ||
        await git('branch', '--show-current') !== 'main') {
        throw new Error('Expected the configured origin and main branch');
    }
    const previous = await git('rev-parse', 'HEAD');
    const upstream = 'refs/remotes/origin/main';
    await git('fetch', '--no-tags', '--no-auto-maintenance', 'origin', `+refs/heads/main:${upstream}`);
    const revision = await git('rev-parse', upstream);
    // A webhook may arrive before the remote advertises the commit.
    if (requested && requested !== revision) await git('merge-base', '--is-ancestor', requested, revision);
    if (previous === revision) return revision;
    await git('merge-base', '--is-ancestor', previous, revision);
    if (await git('branch', '--show-current') !== 'main' || await git('status', '--porcelain') !== '' ||
        await git('rev-parse', 'HEAD') !== previous) {
        throw new Error('Expected a clean unchanged main checkout');
    }
    await git('merge', '--ff-only', revision);
    if (await git('rev-parse', 'HEAD') !== revision) throw new Error('Checkout moved during sync');
    console.log('Synced', { requested, previous, revision });
    return revision;
}

// One timer for reconciliation and retries. A newer push always takes priority.
export function syncQueue(stateDir: string, sync: (revision?: string) => Promise<string>,
    schedule: typeof setTimeout = setTimeout) {
    const path = join(stateDir, 'pending');
    let pending = existsSync(path) ? readFileSync(path, 'utf8') : undefined;
    if (pending && !shaPattern.test(pending)) throw new Error('Invalid pending revision');
    let active = false;
    let retry = 3000;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function drain() {
        if (active) return;
        clearTimeout(timer);
        active = true;
        const requested = pending;
        let delay = pollMs;
        try {
            await sync(requested);
            if (requested && pending === requested) {
                unlinkSync(path);
                pending = undefined;
            }
            retry = 3000;
        } catch (error) {
            delay = retry;
            retry = Math.min(retry * 2, pollMs);
            console.error('Fleet checkout sync failed', { requested, retryMs: delay }, error);
        } finally {
            active = false;
            timer = schedule(drain, pending && pending !== requested ? 0 : delay);
        }
    }
    function enqueue(revision: string) {
        if (!shaPattern.test(revision)) throw new Error('Invalid requested revision');
        writeFileSync(path + '.tmp', revision, { mode: 0o600 });
        renameSync(path + '.tmp', path);
        pending = revision;
        void drain();
    }
    return { enqueue, drain };
}

type Webhook = { repository?: { full_name?: string }; ref?: string; after?: string; deleted?: boolean };

if (import.meta.main) {
    const [checkout, stateDir, repository] = process.argv.slice(2);
    if (!checkout || !stateDir || !repository || !/^[\w.-]+\/[\w.-]+$/.test(repository)) {
        throw new Error('Expected a checkout, state directory, and GitHub owner/repo');
    }
    const secret = readFileSync(join(stateDir, 'secret'), 'utf8').trim();
    if (!/^[a-f0-9]{64}$/.test(secret)) throw new Error('Invalid webhook secret');
    const queue = syncQueue(stateDir, requested => syncCheckout(checkout, repository, requested));

    Bun.serve({
        hostname: '127.0.0.1',
        port: 3720,
        maxRequestBodySize: 1024 * 1024,
        async fetch(request) {
            const path = new URL(request.url).pathname;
            if (path === '/health' && request.method === 'GET') return Response.json({ ok: true });
            if (path !== '/hooks/github-sync') return new Response(null, { status: 404 });
            if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });

            const signature = request.headers.get('X-Hub-Signature-256');
            if (!signature || !/^sha256=[a-f0-9]{64}$/.test(signature)) return new Response(null, { status: 401 });
            const body = Buffer.from(await request.arrayBuffer());
            const expected = createHmac('sha256', secret).update(body).digest();
            if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'))) {
                return new Response(null, { status: 401 });
            }
            const eventType = request.headers.get('X-GitHub-Event');
            if (eventType !== 'push') return new Response(null, { status: 204 });

            let event: Webhook | null;
            try {
                event = JSON.parse(body.toString());
            } catch {
                return new Response(null, { status: 400 });
            }
            if (event?.repository?.full_name !== repository) return new Response(null, { status: 403 });
            if (event.ref !== 'refs/heads/main' || event.deleted) {
                return new Response(null, { status: 204 });
            }
            if (typeof event.after !== 'string' || !shaPattern.test(event.after)) {
                return new Response(null, { status: 400 });
            }

            queue.enqueue(event.after);
            return new Response(null, { status: 202 });
        },
    });

    void queue.drain();
}
