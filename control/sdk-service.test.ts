import { afterEach, expect, test } from 'bun:test';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openFleetGateway, readFleetGateway } from './fleet-gateway';
import { BotSDK } from '../sdk/index';
import { BotActions } from '../sdk/actions';
import { sdkService, hostedClient, type Client } from './sdk-service';
import { catalog, describeMethod } from './sdk-methods';
import { runSnippet } from './sdk-sandbox';
import { Client as McpClient } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const token = 'Bearer ' + randomBytes(32).toString('hex');
const access = { sha256: createHash('sha256').update(token).digest('hex'), grants: [
    { bot: 'Test', methods: ['sdk.getBankItems', 'sdk.isBankOpen', 'bot.openBank', 'bot.withdrawItem', 'sdk.waitForTicks'] },
] };
const stack = { slot: 12, name: 'Example', id: 44, count: 7 };
const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });

function fixture() {
    let calls = 0, closed = 0, age = 0, busy = false;
    const status = { status: 'active', inGame: true, stateAge: 10, controllers: [] as string[] };
    const client = {
        sdk: {
            checkBotStatus: async () => status, connect: async () => {}, disconnect: async () => { closed++; },
            getState: () => ({ inGame: true, tick: 20, player: {} }), isAuthenticated: () => true,
            getStateAge: () => age, waitForCondition: async () => {}, isBankOpen: () => true,
            getBankItems: () => [stack], getBankItem: (slot: number) => slot === 12 ? stack : null,
            waitForTicks: () => new Promise(() => {}),
        },
        bot: {
            openBank: async () => { calls++; return { success: true }; },
            withdrawItem: async (item: unknown) => { calls++; return item === stack; },
        },
    } as unknown as Client;
    const service = sdkService(access, async () => client, () => busy);
    cleanup.push(service.shutdown);
    const request = (path: string, body?: unknown, auth = token) => service.handle(new Request('https://example.org/v1/sdk/' + path, {
        method: body ? 'POST' : 'GET', headers: { authorization: auth, 'content-type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
    }));
    async function result(id: string) {
        for (let i = 0; i < 200; ++i) {
            const r = await request('runs/' + id);
            if (r.status === 200) return await r.json();
            await Bun.sleep(5);
        }
        throw Error('Run never completed');
    }
    return { service, request, result, status, calls: () => calls, closed: () => closed,
        stale: () => age = 9000, reserve: () => busy = true };
}

test('grant and lease checks reject stale, unauthorized or occupied clients', async () => {
    const f = fixture();
    expect((await f.request('bots', undefined, 'Bearer invalid')).status).toBe(401);
    expect((await f.request('connect', { bot: 'Other' })).status).toBe(403);
    f.status.controllers.push('busy');
    expect((await f.request('connect', { bot: 'Test' })).status).toBe(409);
    f.status.controllers.pop();
    f.status.stateAge = 9000;
    expect((await f.request('connect', { bot: 'Test' })).status).toBe(409);
    f.status.stateAge = 10;
    const { session } = await (await f.request('connect', { bot: 'Test' })).json();
    expect((await f.request('connect', { bot: 'Test' })).status).toBe(409);
    expect((await f.request('call', { session, requestId: 'a', method: 'sdk.constructor' })).status).toBe(400);
    f.stale();
    expect((await f.request('call', { session, requestId: 'b', method: 'bot.openBank' })).status).toBe(409);
    expect(f.calls()).toBe(0);
});

test('checks item identity, deduplicates request IDs and releases control', async () => {
    const f = fixture();
    const { session } = await (await f.request('connect', { bot: 'Test' })).json();
    const input = { session, method: 'bot.withdrawItem', args: [stack, -1], requestId: 'one' };
    const { id } = await (await f.request('call', input)).json();
    expect((await f.result(id)).result).toBe(true);
    expect((await (await f.request('call', input)).json()).id).toBe(id);
    expect((await f.request('call', { ...input, args: [] })).status).toBe(409);
    const stale = await f.request('call', { ...input, requestId: 'two', args: [{ ...stack, count: 9 }] });
    expect((await f.result((await stale.json()).id)).status).toBe('failed');
    expect(f.calls()).toBe(1);
    expect((await f.request('disconnect', { session })).status).toBe(200);
    expect(f.closed()).toBe(1);
    expect((await f.request('call', input)).status).toBe(404);
});

test('TypeScript can await SDK actions, log and inspect ordered slots without host access', async () => {
    const f = fixture();
    const { session } = await (await f.request('connect', { bot: 'Test' })).json();
    const code = `
        const result: {success: boolean} = await bot.openBank();
        console.log("bank", result.success);
        const rows = sdk.getBankItems();
        return [rows[0].slot, args.tag, typeof Bun, typeof process, typeof fetch, typeof require,
            typeof sdk.config, typeof sdk.getState, typeof bot.dropItem];
    `;
    const r = await f.request('execute', { session, code, requestId: 'read', args: { tag: 'test' } });
    const run = await f.result((await r.json()).id);
    expect(run.logs.length).toBe(1);
    expect(run.result).toEqual([12, 'test', ...Array(7).fill('undefined')]);
    expect(f.calls()).toBe(1);
});

test('running scripts exclude competing calls, cancellation suppresses subsequent actions', async () => {
    const f = fixture();
    const { session } = await (await f.request('connect', { bot: 'Test' })).json();
    const r = await f.request('execute', { session, requestId: 'r', code: 'await sdk.waitForTicks(); await bot.openBank()' });
    const { id } = await r.json();
    await Bun.sleep(60);
    expect((await f.request('call', { session, requestId: 'c', method: 'bot.openBank' })).status).toBe(409);
    expect((await (await f.request('runs/' + id + '/cancel', {})).json()).status).toBe('cancelled');
    await Bun.sleep(20);
    expect(f.calls()).toBe(0);
});

test('unresolved promises, invalid syntax and infinite loops terminate', async () => {
    for (const code of ['await new Promise(() => {})', 'const =', 'for (;;) {}']) {
        await expect(runSnippet(code, {}, [], () => {}, () => {}, new AbortController().signal)).rejects.toThrow();
    }
});

test('MCP discovery and calls use the same authenticated HTTP boundary', async () => {
    const { service } = fixture();
    const http = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: req => service.handle(req) });
    const client = new McpClient({ name: 'local-test', version: '1' });
    try {
        await client.connect(new StreamableHTTPClientTransport(new URL('/v1/sdk/mcp', http.url),
            { requestInit: { headers: { authorization: token } } }));
        expect((await client.listTools()).tools.length).toBe(8);
        async function call(name: string, args: Record<string, unknown> = {}) {
            const result = await client.callTool({ name, arguments: args });
            expect(result.isError).toBe(false);
            const [content] = result.content as [{ text: string }];
            return JSON.parse(content.text);
        }
        expect((await call('sdk_bots'))[0].availability).toBe('live');
        const { session } = await call('sdk_connect', { bot: 'Test' });
        const { id } = await call('sdk_execute', { session, requestId: 'test', code: 'await bot.openBank(); return sdk.getBankItems()' });
        let run = await call('sdk_run', { id });
        for (let i = 0; run.status === 'running' && i < 100; i++) {
            await Bun.sleep(10);
            run = await call('sdk_run', { id });
        }
        expect(run.result).toEqual([stack]);
        expect((await call('sdk_disconnect', { session })).released).toBe(true);
    } finally { await client.close(); await http.stop(true); await service.shutdown(); }
});

test('real BotSDK takes live frames over loopback and disconnects without a game login', async () => {
    let connections = 0;
    const gateway = Bun.serve({ hostname: '127.0.0.1', port: 0,
        fetch(request, server) {
            if (server.upgrade(request)) return;
            return Response.json({ status: 'active', inGame: true, stateAge: 1, controllers: [] });
        },
        websocket: {
            message(ws, data) {
                if (JSON.parse(String(data)).type !== 'sdk_connect') return;
                connections++;
                ws.send(JSON.stringify({ type: 'sdk_connected', success: true }));
                for (const tick of [1, 2, 3]) setTimeout(() => ws.send(JSON.stringify({
                    type: 'sdk_state', stateReceivedAt: Date.now(),
                    state: { tick, inGame: true, player: { name: 'Test', worldX: 3185, worldZ: 3442 },
                        bank: { isOpen: true, items: [stack] }, inventory: [], nearbyLocs: [{}], skills: [] },
                })), tick * 30);
            },
        },
    });
    const service = sdkService(access, async () => {
        const sdk = new BotSDK({ botUsername: 'Test', password: 'fixture', gatewayUrl: 'ws://127.0.0.1:' + gateway.port,
            autoLaunchBrowser: false, autoReconnect: false, readyTimeout: 1000 });
        return { sdk, bot: new BotActions(sdk) };
    }, () => false);
    const post = (path: string, body: unknown) => service.handle(new Request('https://example.org/v1/sdk/' + path,
        { method: 'POST', body: JSON.stringify(body), headers: { authorization: token } }));
    try {
        for (const name of catalog.keys()) {
            expect(describeMethod(name).returns).toBeDefined();
            expect(typeof Reflect.get(name.startsWith('bot.') ? BotActions.prototype : BotSDK.prototype, name.slice(4))).toBe('function');
        }
        const { session, tick } = await (await post('connect', { bot: 'Test' })).json();
        expect(tick).toBeGreaterThan(1);
        const { id } = await (await post('call', { session, requestId: 'slots', method: 'sdk.getBankItems' })).json();
        const run = await service.handle(new Request('https://example.org/v1/sdk/runs/' + id, { headers: { authorization: token } }));
        expect((await run.json()).result).toEqual([stack]);
        await post('disconnect', { session });
        expect(connections).toBe(1);
    } finally { await service.shutdown(); await gateway.stop(true); }
});

test('expired runs cancel pending SDK waits and release the run slot', async () => {
    const f = fixture();
    const { session } = await (await f.request('connect', { bot: 'Test' })).json();
    const r = await f.request('call', { session, requestId: 'wait', method: 'sdk.waitForTicks', timeoutMs: 100 });
    const run = await f.result((await r.json()).id);
    expect(run.status).toBe('cancelled');
    expect(run.error).toContain('deadline');
    const next = await f.request('call', { session, requestId: 'read', method: 'sdk.getBankItems' });
    expect((await f.result((await next.json()).id)).result).toEqual([stack]);
});

test('a rejected script cannot use an ungranted method, and another bot owner blocks connection', async () => {
    const f = fixture();
    const { session } = await (await f.request('connect', { bot: 'Test' })).json();
    const run = await f.request('execute', { session, requestId: 'denied', code: 'return sdk.getInventory()' });
    expect((await f.result((await run.json()).id)).status).toBe('failed');
    await f.request('disconnect', { session });
    f.reserve();
    expect((await f.request('connect', { bot: 'Test' })).status).toBe(409);
});


test('hostedClient resolves a private fleet route, authenticates status, and rejects an occupied client', async () => {
    const root = mkdtempSync(join(tmpdir(), 'sdk-fleet-route-'));
    const runtime = join(root, 'runtime');
    const directory = join(root, 'bots', 'Test');
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, 'bot.env'), 'BOT_USERNAME=Test\nPASSWORD=game-only\nSERVER=rs-sdk.maxbittker.com\n');
    let key = '', received = 0;
    const gateway = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch(req) {
        if (new URL(req.url).pathname !== '/status/Test' || req.headers.get('authorization') !== `Bearer ${key}`) return new Response(null, { status: 401 });
        received++;
        return Response.json({ status: 'active', inGame: true, stateAge: 5, controllers: ['active-controller'], observers: [], player: null });
    } });
    const route = openFleetGateway(runtime, 'Test', 'game-only', (_bot, secret) => {
        key = secret;
        return { port: gateway.port!, release() {} };
    });
    const create = hostedClient(root, runtime);
    const service = sdkService(access, create, () => false);
    try {
        expect(readFleetGateway(runtime, 'Test', 'game-only')?.password).not.toBe('game-only');
        const status = await (await create('Test')).sdk.checkBotStatus();
        expect(status.controllers).toEqual(['active-controller']);
        const reply = await service.handle(new Request('https://example.org/v1/sdk/bots', { headers: { authorization: token } }));
        expect(await reply.json()).toEqual([{ bot: 'Test', availability: 'busy', stateAgeMs: 5 }]);
        const attach = await service.handle(new Request('https://example.org/v1/sdk/connect', { method: 'POST', headers: { authorization: token }, body: JSON.stringify({ bot: 'Test' }) }));
        expect(attach.status).toBe(409);
        expect(received).toBe(3);
    } finally {
        await service.shutdown();
        route.release();
        await gateway.stop(true);
        rmSync(root, { recursive: true, force: true });
    }
});
