import { plannerBlock } from '../sdk/planner-memory';
import { Worker } from 'node:worker_threads';
import { dirname, join } from 'node:path';
import { prepareToolkitTransportCatalog } from '../sdk/navgrid/transport-catalog';

export function compatibilitySearch(entry: string, idleMs = 30_000) {
    let worker: Worker | undefined;
    let idle: ReturnType<typeof setTimeout> | undefined;
    let retired: Promise<unknown> = Promise.resolve();
    let serial = 0;
    const pending = new Map<number, (response: Response) => void>();
    function stop(current: Worker) {
        if (worker !== current) return;
        worker = undefined;
        for (const resolve of pending.values()) resolve(new Response(null, { status: 503 }));
        pending.clear();
        retired = Promise.allSettled([retired, current.terminate()]).then(() => undefined);
    }
    function start() {
        const current = new Worker(join(dirname(entry), 'compatibility-worker.ts'));
        current.on('error', () => stop(current));
        current.on('exit', () => stop(current));
        current.on('message', ({ id, status, reply }) => {
            if (worker !== current) return;
            pending.get(id)?.(new Response(reply, { status, headers: { 'Content-Type': 'application/json' } }));
            if (!pending.size) idle = setTimeout(() => stop(current), idleMs);
        });
        return current;
    }
    const search = (body: string, text?: string) => {
        clearTimeout(idle);
        if (!worker && process.platform === 'linux') {
            const error = plannerBlock('compatibility');
            if (error) {
                let id: unknown;
                try { id = JSON.parse(body).id; }
                catch { return Promise.resolve(new Response(null, { status: 400 })); }
                return Promise.resolve(Response.json({ id, plan: null, reason: 'route_search_unavailable', error }));
            }
        }
        const current = worker ??= start();
        const id = ++serial;
        return new Promise<Response>(resolve => {
            const timeout = setTimeout(() => stop(current), 55_000);
            pending.set(id, response => {
                clearTimeout(timeout);
                pending.delete(id);
                resolve(response);
            });
            try { current.postMessage({ id, body, text }); } catch { stop(current); }
        });
    };
    return Object.assign(search, { active: () => worker !== undefined, async close() {
        clearTimeout(idle);
        if (worker) stop(worker);
        await retired;
    } });
}

export type NativePlanner = { socket: string; pid: number };
export async function plannerAvailable(socket: string, fingerprint: string) {
    try {
        const result = await fetch('http://pathfinding/planner-health', { unix: socket, signal: AbortSignal.timeout(1000) });
        if (!result.ok) return false;
        const info = await result.json() as { version?: number; inputs?: string };
        return info.version === 1 && info.inputs === fingerprint;
    } catch { return false; }
}

// Keep the original toolkit socket and the versioned task contract. Only this
// supervisor endpoint may install a validated catalog. Each new PID needs a
// fresh copy before we can forward searches or answer transport checks.
export function nativeRoutes(entry: string, native: () => NativePlanner | undefined) {
    const compatibility = compatibilitySearch(entry);
    let installed: number | undefined;
    let accepted: { text: string; body: string } | undefined;
    let publishing = Promise.resolve(true);

    async function publish(target: NativePlanner, body: string) {
        const response = await fetch('http://pathfinding/install-transports', {
            unix: target.socket, method: 'POST', body, signal: AbortSignal.timeout(20_000),
        });
        return response.ok && (await response.json() as { ok?: boolean }).ok === true && native()?.pid === target.pid;
    }
    function serialize(action: () => Promise<boolean>) {
        publishing = publishing.then(action, action).catch(() => false);
        return publishing;
    }
    return {
        compatibilityActive: compatibility.active, close: compatibility.close,
        async install(text: string) {
            const target = native();
            if (!target) return;
            let body: string;
            try {
                body = JSON.stringify(prepareToolkitTransportCatalog(JSON.parse(text)).portals);
            } catch (error) {
                return { type: 'transports-installed' as const, token: '', ok: false, error: String(error) };
            }
            if (await serialize(async () => {
                if (!await publish(target, body)) return false;
                accepted = { text, body };
                installed = target.pid;
                return true;
            })) return { type: 'transports-installed' as const, token: '', ok: true };
        },
        async request(request: Request) {
            const path = new URL(request.url).pathname;
            if (request.method === 'GET' && path === '/health') return Response.json({ status: 'ok' });
            if (request.method !== 'POST' || !['/route', '/validate-transport'].includes(path)) return new Response(null, { status: 404 });
            const target = native();
            if (!target) return new Response(null, { status: 503 });
            const body = await request.text();
            if (accepted && installed !== target.pid && !await serialize(async () => {
                if (!accepted || installed === target.pid) return true;
                if (!await publish(target, accepted.body)) return false;
                installed = target.pid;
                return true;
            })) return new Response(null, { status: 503 });
            const response = await fetch('http://pathfinding' + path, {
                unix: target.socket, method: 'POST', body, signal: request.signal,
            });
            if (response.status !== 422 || path !== '/route') return response;
            await response.body?.cancel();
            return compatibility(body, accepted?.text);
        },
    };
}
