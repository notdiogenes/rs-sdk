import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { abortable, executionContext } from '../sdk/execution-context';
import type { BotSDK } from '../sdk/index';
import type { BotActions } from '../sdk/actions';
import { catalog, describeMethod, invokeMethod } from './sdk-methods';
import { runSnippet } from './sdk-sandbox';

export type Client = { sdk: BotSDK; bot: BotActions };
export type Grant = { bot: string; methods: string[] };
export type Access = { sha256: string; grants: Grant[] };
export function validateAccess(access: Access) {
    if (!/^[0-9a-f]{64}$/.test(access.sha256) || !Array.isArray(access.grants) ||
        !access.grants.length || access.grants.length > 32) throw Error('Invalid SDK access configuration');
    const names = new Set<string>();
    for (const g of access.grants) {
        if (typeof g.bot !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 ]{0,11}$/.test(g.bot) ||
            g.bot.trim() !== g.bot || names.has(g.bot.toLowerCase()) ||
            !Array.isArray(g.methods) || !g.methods.length || !g.methods.every(m => catalog.has(m)))
            throw Error('Invalid bot or method in SDK access configuration');
        names.add(g.bot.toLowerCase());
    }
    return access;
}

export function hostedClient(root: string, fleetRuntime?: string) {
    return async (name: string): Promise<Client> => {
        const { BotSDK } = await import('../sdk/index');
        const { BotActions } = await import('../sdk/actions');
        const { gatewayCredentials } = await import('./hosted-bot');
        const { username, password, gatewayUrl } = await gatewayCredentials(name, join(root, 'bots', name), fleetRuntime);
        const sdk = new BotSDK({ botUsername: username, password, connectionMode: 'control',
            gatewayUrl, autoLaunchBrowser: false,
            autoReconnect: false, connectTimeout: 8000, readyTimeout: 4000, showChat: false });
        return { sdk, bot: new BotActions(sdk) };
    };
}

type Run = {
    id: string; session: string; requestId: string; fingerprint: string;
    status: 'running' | 'completed' | 'failed' | 'cancelled';
    logs: string[]; result?: unknown; error?: string; startedAt: number; finishedAt?: number;
    controller: AbortController; tick?: number; calls: number;
};
type Lease = {
    id: string; grant: Grant; expires: number; client?: Client; active?: Run; closing?: boolean;
};
const live = (sdk: BotSDK) => {
    const state = sdk.getState();
    return sdk.isAuthenticated() && state?.inGame && !!state.player &&
        sdk.getStateAge() >= 0 && sdk.getStateAge() <= 5000;
};
function available(status: Awaited<ReturnType<BotSDK['checkBotStatus']>>) {
    return status.status === 'active' && status.inGame && status.stateAge != null &&
        status.stateAge >= 0 && status.stateAge <= 5000 && Array.isArray(status.controllers) && !status.controllers.length;
}
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (error: string, status = 400) => reply({ error }, status);
const invalid = () => fail('Invalid SDK request');
function receipt(run: Run) {
    const { controller, session, fingerprint, ...data } = run;
    return reply(data, run.status === 'running' ? 202 : 200);
}
export function sdkService(access: Access, create: (name: string) => Promise<Client>, busy: (bot: string) => boolean) {
    validateAccess(access);
    const leases = new Map<string, Lease>();
    const runs = new Map<string, Run>();
    const key = Buffer.from(access.sha256, 'hex');
    function cancel(run: Run, message: string) {
        if (run.status !== 'running') return;
        run.status = 'cancelled';
        run.error = message;
        run.finishedAt = Date.now();
        run.controller.abort();
    }
    async function close(lease: Lease, reason: string) {
        if (lease.closing) return;
        lease.closing = true;
        if (lease.active) cancel(lease.active, reason);
        try { await lease.client?.sdk.disconnect(); }
        finally { leases.delete(lease.grant.bot); }
    }
    const sweep = setInterval(() => {
        for (const lease of leases.values()) {
            if (lease.client && (!live(lease.client.sdk) || (!lease.active && Date.now() >= lease.expires)))
                void close(lease, 'Client lost or session expired').catch(() => {});
        }
        for (const [id, run] of runs)
            if (run.finishedAt && Date.now() - run.finishedAt > 600000) runs.delete(id);
    }, 1000);
    sweep.unref();

    async function describe({ bot }: Grant) {
        const lease = leases.get(bot);
        if (lease || busy(bot)) return { bot, availability: 'reserved', tick: lease?.client?.sdk.getState()?.tick };
        try {
            const { sdk } = await create(bot);
            const state = await abortable(sdk.checkBotStatus(), AbortSignal.timeout(4000));
            return { bot, availability: available(state) ? 'live' : state.controllers?.length ? 'busy' : 'unavailable',
                stateAgeMs: state.stateAge };
        } catch { return { bot, availability: 'unavailable' }; }
    }

    async function connect(grant: Grant) {
        const name = grant.bot;
        if (leases.has(name) || busy(name)) return fail('Bot reserved', 409);
        const lease: Lease = { grant, id: randomUUID(), expires: Date.now() + 120000 };
        leases.set(name, lease);
        let client: Client | undefined;
        try {
            client = await create(name);
            const { sdk } = client;
            const status = await abortable(sdk.checkBotStatus(), AbortSignal.timeout(4000));
            if (!available(status) || busy(name)) return fail('No free live client', 409);
            await sdk.connect();
            const tick = sdk.getState()?.tick;
            if (tick == null) return fail('No initial game frame', 409);
            await sdk.waitForCondition(s => s.inGame && !!s.player && s.tick !== tick, 5000);
            if (!live(sdk) || busy(name) || lease.closing) return fail('Client unavailable', 409);
            lease.client = client;
            return reply({ bot: name, session: lease.id, tick: sdk.getState()?.tick, idleSeconds: 120 });
        } catch { return fail('Could not attach to a live SDK client', 503); }
        finally {
            if (!lease.client) {
                leases.delete(name);
                await client?.sdk.disconnect().catch(() => {});
            }
        }
    }

    async function execute(lease: Lease, client: Client, run: Run, body: Record<string, any>, script: boolean) {
        const signal = run.controller.signal;
        const timeout = body.timeoutMs ?? 60000;
        const timer = setTimeout(() => cancel(run, 'Run deadline reached'), timeout);
        function checkDeadline() {
            if (Date.now() - run.startedAt >= timeout) cancel(run, 'Run deadline reached');
            signal.throwIfAborted();
        }
        function invoke(method: string, args: unknown[]) {
            checkDeadline();
            if (!lease.grant.methods.includes(method) || ++run.calls > 2048 || !live(client.sdk))
                throw Error('Method unavailable or stale client');
            const result = invokeMethod(client, method, args);
            return result instanceof Promise ? abortable(result, signal) : result;
        }
        try {
            const result = await executionContext.run({ signal }, async () => script
                ? runSnippet(body.code, body.args, lease.grant.methods, invoke,
                    line => { if (run.logs.length < 64) run.logs.push(line); }, signal)
                : invoke(body.method, body.args ?? []));
            checkDeadline();
            const json = JSON.stringify(result ?? null);
            if (json.length > 1048576) throw Error('Result too large');
            run.result = JSON.parse(json);
            run.status = 'completed';
        } catch (error) {
            if (!signal.aborted) {
                run.status = 'failed';
                run.error = script && error instanceof Error ? error.message.slice(0, 1000) : 'SDK call failed or invalid arguments';
            }
        } finally {
            clearTimeout(timer);
            run.finishedAt = Date.now();
            run.tick = client.sdk.getState()?.tick;
            run.controller.abort();
            lease.active = undefined;
            lease.expires = Date.now() + 120000;
        }
    }

    async function route(verb: string, path: string, body: Record<string, any>): Promise<Response> {
        if (verb === 'GET' && path === '/bots') return reply(await Promise.all(access.grants.map(describe)));
        if (verb === 'GET' && path === '/methods') return reply(access.grants.map(g => ({
            bot: g.bot, methods: Object.fromEntries(g.methods.map(m => [m, describeMethod(m)])),
        })));
        const match = /^\/runs\/([a-f0-9-]{36})(\/cancel)?$/.exec(path);
        if (match && verb === (match[2] ? 'POST' : 'GET')) {
            const run = runs.get(match[1]!);
            if (!run) return fail('Run not found', 404);
            if (match[2]) cancel(run, 'Cancelled by operator');
            return receipt(run);
        }
        if (verb !== 'POST' || !['/connect', '/disconnect', '/call', '/execute'].includes(path))
            return fail('Unknown route', 404);
        if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid();
        if (path === '/connect') {
            const grant = access.grants.find(g => g.bot === body.bot);
            return grant ? connect(grant) : fail('Bot unavailable', 403);
        }
        const lease = [...leases.values()].find(l => l.id === body.session);
        if (!lease?.client || lease.closing || (!lease.active && Date.now() >= lease.expires)) return fail('No session', 404);
        if (path === '/disconnect') {
            await close(lease, 'Disconnected');
            return reply({ released: true });
        }
        const script = path === '/execute';
        if (typeof body.requestId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(body.requestId) ||
            (body.timeoutMs !== undefined && (!Number.isInteger(body.timeoutMs) || body.timeoutMs < 100 || body.timeoutMs > 300000)))
            return invalid();
        if (script) {
            if (typeof body.code !== 'string' || !body.code.trim() || body.code.length > 24576) return invalid();
        } else if (!lease.grant.methods.includes(body.method) || !Array.isArray(body.args ?? [])) return invalid();
        const fingerprint = createHash('sha256').update(path + JSON.stringify(body)).digest('hex');
        for (const r of runs.values()) {
            if (r.session === lease.id && r.requestId === body.requestId)
                return r.fingerprint === fingerprint ? receipt(r) : fail('Request ID reused', 409);
        }
        if (lease.active || !live(lease.client.sdk) || busy(lease.grant.bot)) return fail('Busy or stale client', 409);
        if (runs.size >= 128) return fail('Run history full. Retry later.', 429);
        const run: Run = { id: randomUUID(), session: lease.id, requestId: body.requestId,
            fingerprint, status: 'running', startedAt: Date.now(), logs: [], calls: 0, controller: new AbortController() };
        runs.set(run.id, run);
        lease.active = run;
        void execute(lease, lease.client, run, body, script);
        return receipt(run);
    }

    return {
        reserved: (bot: string) => [...leases.keys()].some(name => name.toLowerCase() === bot.toLowerCase()),
        async shutdown() {
            clearInterval(sweep);
            await Promise.all([...leases.values()].map(l => close(l, 'Shutdown')));
        },
        async handle(request: Request) {
            const offered = request.headers.get('authorization') ?? '';
            if (!/^Bearer [a-f0-9]{64}$/.test(offered) ||
                !timingSafeEqual(key, createHash('sha256').update(offered).digest())) return fail('Unauthorized', 401);
            const path = new URL(request.url).pathname.slice('/v1/sdk'.length);
            if (request.headers.has('origin')) return fail('Use a server-side SDK caller', 403);
            if (path === '/mcp') {
                const { handleMcp } = await import('./sdk-mcp');
                return handleMcp(request, route);
            }
            let body = {};
            if (request.method === 'POST') {
                try { body = await request.json(); } catch { return invalid(); }
            }
            return route(request.method, path, body);
        },
    };
}
