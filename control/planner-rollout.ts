import { npcReachCache } from '../sdk/navgrid/npc-reach-cache';
import { hostMemory } from '../sdk/planner-memory';

export const transportPath = 'sdk/navgrid/transports.json';
export function toolkitPlannerInputChanged(path: string) {
    if (path === 'sdk/navgrid/travel-capabilities.ts' || path === 'sdk/navgrid/planner-client.ts' || path === 'sdk/navgrid/travel-executor.ts') return false;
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
type Fallback = { revision: string; catalog: string; since: number };
export const rejectionReasons = ['sustained resource pressure', 'worker exited', 'recovery failed',
    'repeated route service failures', 'startup or route probe failed'] as const;
type Reason = typeof rejectionReasons[number];
export type Saved = { good: string; rejected?: string; reason?: Reason; catalog?: string; fallback?: Fallback };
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
    now?(): number;
    overloaded?(): boolean;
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
    let reach = npcReachCache();
    let good = options.saved?.good;
    let verified = !!good;
    let rejected = options.saved?.rejected;
    let reason = options.saved?.reason;
    function rejectionStatus() {
        return 'Route planner rolled back · ' + (reason ? reason + ' · ' : '') + 'using ' + good!.slice(0, 8);
    }
    let catalog = options.saved?.catalog ?? good;
    const now = options.now ?? Date.now;
    let fallback = options.saved?.fallback;
    let pressureSince: number | undefined;
    let failedAt: number[] = [];
    let admission = 0;
    let expiredThrough = 0;
    let rollback: Reason | undefined;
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
        if (good) options.save?.({ good, rejected, reason, catalog, fallback });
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
            reach = npcReachCache();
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

    function resetHealth() {
        pressureSince = undefined;
        rollback = undefined;
        expiredThrough = 0;
        failedAt = [];
    }
    async function restore(previous: Fallback, cause: Reason) {
        // Resolve the immutable snapshot before draining. Never run two solvers.
        const target = await source.pinToolkitPlanner(previous.revision);
        const failed = pin;
        show('Updating route planner · restoring previous version');
        try {
            await drain();
        } catch (error) {
            await target.release();
            throw error;
        }
        rejected = good;
        reason = cause;
        good = previous.revision;
        catalog = previous.catalog;
        pin = target;
        fallback = checked = deferred = undefined;
        resetHealth();
        persist(); // A supervisor restart during recovery must not retry the bad release.
        await failed?.release();
        await recover();
        show(rejectionStatus());
    }
    async function reconcile() {
        if (fallback) {
            const time = now();
            const recent = time - fallback.since < 300_000;
            if (recent && (available() < 256 * MiB || options.overloaded?.())) {
                pressureSince ??= time;
                if (time - pressureSince >= 30_000) rollback ||= 'sustained resource pressure';
            } else pressureSince = undefined;
            if (recent && service && !service.live()) rollback ||= 'worker exited';
            if (rollback) return restore(fallback, rollback);
        }
        if (!service?.live()) {
            try { await recover(); }
            catch (error) {
                if (fallback) return restore(fallback, 'recovery failed');
                throw error;
            }
        }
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
            if (rejected) { rejected = reason = undefined; show(''); }
            persist();
            checked = head;
            return;
        }
        if (rejected && !solverChanged(await source.changedPaths(rejected, head))) {
            show(rejectionStatus());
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
                if (!retry) {
                    rejected = head;
                    reason = 'startup or route probe failed';
                } else {
                    deferred = head;
                    retryAfter = Date.now() + 120_000;
                }
                persist();
                show('Updating route planner · restoring previous version');
                await recover();
                show(retry ? 'Route planner restored · waiting for memory' : rejectionStatus());
                return;
            }
            const previous = pin;
            // A second rapid deployment must not displace the stable baseline.
            if (!fallback || now() - fallback.since >= 300_000)
                fallback = { revision: good, catalog: catalog ?? good, since: now() };
            else fallback = { ...fallback, since: now() };
            resetHealth();
            pin = candidate;
            good = catalog = checked = head;
            deferred = undefined;
            rejected = reason = undefined;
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
        // The planner pin controls only the service behind the stable route socket.
        // Task policy, entry points and adapter dependencies have their own checks.
        if (!good || !verified) return undefined;
        return source.head();
    }
    async function request(request: Request) {
        if (draining || !service?.live()) {
            return new Response(null, { status: 503, headers: { 'X-Fleet-Planner': 'updating' } });
        }
        inflight++;
        const route = request.method === 'POST' && new URL(request.url).pathname === '/route';
        const watch = fallback && route;
        const ticket = watch ? ++admission : 0;
        let cached = false;
        let queueExpired = false;
        let failed = true;
        try {
            const checkReach = route ? await reach(request) : undefined;
            if (checkReach?.hit) {
                cached = true;
                return checkReach.hit;
            }
            const response = await service.request(request);
            // Hold the lease through the response body, including native fallback searches.
            const body = response.body ? await response.arrayBuffer() : null;
            failed = response.status >= 500;
            if ((watch || checkReach) && response.ok) {
                try {
                    const reply = JSON.parse(new TextDecoder().decode(body ?? new ArrayBuffer(0)));
                    checkReach?.remember(reply);
                    queueExpired = Number.isSafeInteger(reply?.id) && reply.plan === null
                        && reply.reason === 'route_search_unavailable' && reply.shared?.queueMs > 0
                        && (reply.shared.queueExpired === true || reply.error === 'The shared toolkit planner queue timed out.');
                    failed = !Number.isSafeInteger(reply?.id) || reply.reason === 'route_search_unavailable'
                        || (!reply.reason && (!!reply.error || (reply.plan !== null && !Array.isArray(reply.plan))));
                } catch { failed = true; }
            }
            return new Response(body, {
                status: response.status, headers: { 'Content-Type': 'application/json' },
            });
        } finally {
            if (watch && !cached && !draining && !request.signal.aborted) {
                const time = now();
                if (!failed) failedAt = [];
                // A single blocked worker can release the entire expired queue at
                // once. Count that stall once, without grouping subsequent arrivals
                // or suppressing actual search, protocol or transport failures.
                else if (!queueExpired || ticket > expiredThrough) {
                    if (queueExpired) expiredThrough = admission;
                    failedAt = failedAt.filter(at => time - at <= 60_000);
                    failedAt.push(time);
                    if (failedAt.length >= 3) rollback ||= 'repeated route service failures';
                }
            }
            if (--inflight === 0) { idle?.(); idle = undefined; }
            if (rollback && !operation) void check().catch(error =>
                console.error('[fleet-toolkit-planner] Load rollback deferred', error));
        }
    }
    return {
        check, taskRevision, request,
        available: () => !!service?.live() && !draining,
        compatibilityActive: () => service?.compatibilityActive?.() ?? false,
        status: () => Date.now() < until ? message : '',
    };
}
