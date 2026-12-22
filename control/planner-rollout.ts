import { hostMemory } from '../sdk/planner-memory';

export const transportPath = 'sdk/navgrid/transports.json';
export function toolkitPlannerInputChanged(path: string) {
    if (path === 'sdk/navgrid/planner-client.ts' || path === 'sdk/navgrid/travel-executor.ts') return false;
    return path.startsWith('sdk/navgrid/') || path === 'sdk/collision-data.json'
        || path === 'sdk/pathfinding.ts' || path === 'sdk/pathfinding-doors.ts'
        || path.startsWith('server/vendor/rsmod-pathfinder/')
        || path === 'server/content/pack/loc.pack' || (path.startsWith('server/content/scripts/') && path.endsWith('.loc'));
}
const solverChanged = (paths: readonly string[]) =>
    paths.some(path => path !== transportPath && toolkitPlannerInputChanged(path));

export type Pin = { path: string; release(): Promise<void> };
export type Service = {
    live(): boolean;
    request(request: Request): Promise<Response>;
    install(text: string): Promise<boolean>;
    close(): Promise<void>;
    compatibilityActive?(): boolean;
};
export type Saved = { good: string; rejected?: string; catalog?: string };
type Source = {
    head(): Promise<string>;
    changedPaths(from: string, to: string): Promise<readonly string[]>;
    pinToolkitPlanner(revision: string): Promise<Pin>;
    toolkitTransportCatalog(revision: string): Promise<string>;
};
type Options = {
    source: Source;
    launch(pin: Pin, revision: string, signal: AbortSignal): Promise<Service>;
    saved?: Saved;
    save?(value: Saved): void;
    available?(): number;
    changed?(message: string): void;
};
const MiB = 1024 ** 2;

// Probe the same v3 route API as a real task. A listening socket or ready IPC
// alone does not establish that the collision index can answer a search.
export async function probePlanner(service: Service, signal: AbortSignal) {
    const now = Date.now();
    const to = { x: 3222, z: 3218, level: 0 };
    const response = await service.request(new Request('http://toolkit-planner/route', {
        method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 1, from: { x: 3222, z: 3221, level: 0 }, to,
            opts: { graph: 'v3', cache: false, maxMs: 5000, travel: false },
            queuedAt: now, queueDeadline: now + 10000 }),
    }));
    if (!response.ok) throw Error('Route probe HTTP ' + response.status);
    const reply = await response.json() as { id?: number; error?: string; plan?: { waypoints?: {x:number; z:number}[] }[] };
    const last = reply.plan?.at(-1)?.waypoints?.at(-1);
    if (!service.live() || reply.id !== 1 || reply.error || last?.x !== to.x || last.z !== to.z)
        throw Error('Planner did not reach the probe destination');
}

export function plannerRollout(options: Options) {
    const { source } = options;
    const available = options.available ?? (() => process.platform === 'linux'
        ? hostMemory()?.available ?? 0 : Infinity);
    let pin: Pin | undefined;
    let service: Service | undefined;
    let good = options.saved?.good;
    let verified = !!good;
    let rejected = options.saved?.rejected;
    let catalog = options.saved?.catalog ?? good;
    let checked: string | undefined;
    let retryAfter = 0;
    let deferred: string | undefined;
    let operation: Promise<void> | undefined;
    let draining = false;
    let inflight = 0;
    let idle: (() => void) | undefined;
    let message = '';
    let until = 0;
    function show(text: string, duration = Infinity) {
        if (text !== message) options.changed?.(text);
        message = text;
        until = Date.now() + duration;
    }
    function persist() {
        if (good) options.save?.({ good, rejected, catalog });
    }
    async function drain() {
        draining = true;
        if (inflight) await new Promise<void>(resolve => { idle = resolve; });
        await service?.close();
        service = undefined;
    }

    async function boot(candidate: Pin, revision: string, upgrade: boolean) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(Error('Planner startup timed out')), 60_000);
        const pressure = upgrade ? setInterval(() => {
            if (available() < 256 * MiB) controller.abort(Error('Planner memory reserve exhausted'));
        }, 250) : undefined;
        let next: Service | undefined;
        try {
            next = await options.launch(candidate, revision, controller.signal);
            controller.signal.throwIfAborted();
            if (!upgrade && catalog && catalog !== revision) {
                const text = await source.toolkitTransportCatalog(catalog);
                if (!await next.install(text)) throw Error('Failed to restore the transport catalog');
            }
            await probePlanner(next, controller.signal);
            controller.signal.throwIfAborted();
            if (upgrade && available() < 256 * MiB) throw Error('Insufficient memory after probe');
            return next;
        } catch (error) {
            await next?.close();
            throw error;
        } finally {
            clearInterval(pressure);
            clearTimeout(timeout);
        }
    }

    async function recover() {
        if (!good) good = await source.head();
        pin ??= await source.pinToolkitPlanner(good);
        await drain();
        try {
            service = await boot(pin, good, false);
            verified = true;
        } catch (error) {
            if (!verified) {
                const failed = pin;
                pin = undefined;
                good = undefined;
                await failed.release();
            }
            throw error;
        }
        catalog ??= good;
        draining = false;
        checked = undefined;
        persist();
    }

    async function reconcile() {
        if (!service?.live()) await recover();
        const head = await source.head();
        if (!good || !pin || !service || head === checked) return;
        const changed = await source.changedPaths(good, head);
        if (!solverChanged(changed)) {
            if (deferred || message.startsWith('Updating route planner') || message.includes('waiting for memory')) {
                deferred = undefined;
                show('');
            }
            if (catalog && (await source.changedPaths(catalog, head)).includes(transportPath)) {
                const text = await source.toolkitTransportCatalog(head);
                if (head !== await source.head()) return;
                if (!await service.install(text)) {
                    show('Transport update failed. Retaining the working catalog.', 60_000);
                    return;
                }
                catalog = head;
            }
            if (rejected) { rejected = undefined; show(''); }
            persist();
            checked = head;
            return;
        }
        if (rejected && !solverChanged(await source.changedPaths(rejected, head))) {
            show('Route planner rolled back · using ' + good.slice(0, 8));
            checked = head;
            return;
        }
        if (deferred === head && Date.now() < retryAfter) return;
        if (available() < 384 * MiB) {
            show('Route planner update waiting for memory');
            return;
        }
        show('Updating route planner · preparing ' + head.slice(0, 8));
        const candidate = await source.pinToolkitPlanner(head);
        try {
            if (await source.head() !== head) { show(''); return; }
            if (available() < 384 * MiB) { show('Route planner update waiting for memory'); return; }
            show('Updating route planner · finishing active searches');
            await drain();
            try {
                if (available() < 512 * MiB) throw Error('Insufficient memory to start a new planner');
                show('Updating route planner · checking a route');
                service = await boot(candidate, head, true);
            } catch (error) {
                console.error('[fleet-toolkit-planner] Rolling back', head, error);
                const retry = available() < 512 * MiB || /memory/i.test(String(error));
                if (!retry) rejected = head;
                else {
                    deferred = head;
                    retryAfter = Date.now() + 120_000;
                }
                persist();
                show('Updating route planner · restoring previous version');
                await recover();
                show(retry ? 'Route planner restored · waiting for memory' : 'Route planner rolled back · using ' + good.slice(0, 8));
                return;
            }
            const previous = pin;
            pin = candidate;
            good = catalog = checked = head;
            deferred = undefined;
            rejected = undefined;
            draining = false;
            persist();
            show('Route planner updated · ' + head.slice(0, 8), 60_000);
            await previous.release();
        } finally {
            if (candidate !== pin) await candidate.release();
        }
    }

    function check() {
        return operation ??= reconcile().catch(error => {
            show(service?.live() && !draining ? 'Route planner update deferred · retrying' :
                'Updating route planner · recovering service');
            throw error;
        }).finally(() => { operation = undefined; });
    }
    async function taskRevision() {
        const head = await source.head();
        const approved = good;
        if (!approved || !verified) return undefined;
        return solverChanged(await source.changedPaths(approved, head)) ? approved : head;
    }
    async function request(request: Request) {
        if (draining || !service?.live()) {
            return new Response(null, { status: 503, headers: { 'X-Fleet-Planner': 'updating' } });
        }
        inflight++;
        try {
            const response = await service.request(request);
            // Hold the lease through the response body, including native fallback searches.
            return new Response(response.body ? await response.arrayBuffer() : null, {
                status: response.status, headers: { 'Content-Type': 'application/json' },
            });
        } finally {
            if (--inflight === 0) { idle?.(); idle = undefined; }
        }
    }
    return {
        check, taskRevision, request,
        available: () => !!service?.live() && !draining,
        compatibilityActive: () => service?.compatibilityActive?.() ?? false,
        status: () => Date.now() < until ? message : '',
    };
}
