import { expect, test } from 'bun:test';
import { NativeWorker, nativeExecutable } from './NativeWorker.js';
import { startNativeSession } from './native-session.js';
import { LiteGatewayRunner, type LiteRunnerMessage } from './runner.js';
import type { BotWorldState } from '#/bot/types.js';
import type { ServerWebSocket } from 'bun';

// A real child process exercises line framing, process death, and the asynchronous action boundary.
const peer = String.raw`
import { createInterface } from 'node:readline';
const print = message => console.log(JSON.stringify(message));
const accounts = new Map();
for await (const line of createInterface({input:process.stdin})) {
    const q = JSON.parse(line);
    const ok = extra => print({id:q.id,ok:true,...extra});
    if (q.op === 'open') {
        if (q.username === 'invalid') { print({id:q.id,ok:false,kind:'outdated'}); continue; }
        if (q.username === 'slow') continue;
        const state = {tick:1,inGame:true, player:{name:q.username,combat:{inCombat:false}}, nearbyNpcs:[],
            modalOpen:false, dialog:{isOpen:false},shop:{isOpen:false},bank:{isOpen:false},
            equipment:[{slot:3,id:1277,name:'Bronze sword',count:1}],
            inventory:[{slot:0,id:100,name:'Fixture item',count:1,optionsWithIndex:[]}], skills:[]};
        accounts.set(q.account,state);
        print({event:'tick',account:q.account,state});
        print({event:'bank',account:q.account,items:[{slot:0,id:100,name:q.username,count:1}]});
        print({event:'transport',account:q.account,packetAgeMs:61000,binaryAgeMs:61000,pongAgeMs:20});
        ok({});
    } else if (q.op === 'action') {
        const state = accounts.get(q.account);
        if (!state) { print({id:q.id,ok:false,error:'Unknown account'}); continue; }
        if (q.action.type === 'dropItem') {
            state.inventory = [];
            state.tick++;
            // The observation can precede the command's acknowledgment on the process stream.
            print({event:'tick',account:q.account,patch:{tick:state.tick,inventory:[]},removed:['modalOpen']});
        }
        ok({result:{success:true,message:state.player.name,data:{worker:process.pid}}});
    } else if (q.op === 'close') {
        accounts.delete(q.account);
        print({event:'end',account:q.account,reason:'stopped'}); ok({});
    } else if (q.op === 'exit') {
        process.exit(7);
    } else if (q.op === 'disconnect-first') {
        const account = accounts.keys().next().value;
        accounts.delete(account);
        print({event:'end',account,reason:'disconnected',detail:'game peer closed account session'});
        ok({});
    }
}
`;
const prepared = async () => ({ cacheDir: 'in-memory-test', revision: 289 });
const testFilter = async () => (text: string) => text;
const options = (username: string, signal?: AbortSignal) => ({
    username, password: 'fixture-only', host: '127.0.0.1:8888', loginJitterMs: 0, signal,
});
const createWorker = () => new NativeWorker([process.execPath, '-e', peer]);
const wait = { type: 'wait', reason: 'test', ticks: 1 } as const;
async function until(ready: () => boolean) {
    for (let i = 0; i < 200 && !ready(); i++) await Bun.sleep(5);
    expect(ready()).toBe(true);
}

test('native pool multiplexes accounts and delivers early frames and worker loss to the right sessions', async () => {
    const worker = createWorker();
    try {
        expect(nativeExecutable.endsWith('/server/lite-rust/target/release/lite-client-rust')).toBe(true);
        const transport = Promise.withResolvers<import('../../../../sdk/fleet-telemetry').FleetTransportFrame>();
        const a = await startNativeSession({ ...options('first'), onTransport: transport.resolve }, worker, prepared, testFilter);
        const b = await startNativeSession(options('second'), worker, prepared, testFilter);
        expect(await transport.promise).toMatchObject({
            type: 'fleet-transport', probe: expect.any(String), packetAgeMs: 61_000, binaryAgeMs: 61_000, pongAgeMs: 20,
        });
        const [aa, bb] = await Promise.all([a.client.executeBotAction(wait), b.client.executeBotAction(wait)]);
        expect(aa.message).toBe('first');
        expect(bb.message).toBe('second');
        expect(aa.data.worker).toBe(bb.data.worker);
        const ticks: (number | undefined)[] = [];
        a.client.setOnGameTickCallback(tick => ticks.push(tick));
        expect(ticks).toEqual([1]);
        let bankName = '';
        b.client.setOnBankUpdateCallback(items => { bankName = items[0].name; });
        expect(bankName).toBe('second');
        a.stop();
        expect(await a.stopped).toEqual({reason:'stopped'});
        expect((await b.client.executeBotAction(wait)).success).toBe(true);
        const c = await startNativeSession(options('third'), worker, prepared, testFilter);
        await worker.request('disconnect-first', {});
        expect(await b.stopped).toEqual({reason:'disconnected',detail:'game peer closed account session'});
        expect((await c.client.executeBotAction(wait)).success).toBe(true);
        await expect(worker.request('exit', {})).rejects.toThrow('disconnected');
        expect(await c.stopped).toEqual({reason:'disconnected',detail:'Native Lite worker exited (code 7)'});
    } finally { worker.shutdown(); }
});

test('delta frames retain unchanged fields, remove absent fields, and isolate runner annotations', async () => {
    const worker = createWorker();
    try {
        const session = await startNativeSession(options('delta'), worker, prepared, testFilter);
        const first = session.client.collectBotState(1)!;
        first.fastKbdAttackTick = 1;
        expect(first.inventory.length).toBe(1);
        await session.client.executeBotAction({ type:'dropItem', slot:0, reason:'delta test' });
        const next = session.client.collectBotState(2)!;
        expect(next.tick).toBe(2);
        expect(next.inventory).toEqual([]);
        expect(first.inventory.length).toBe(1);
        expect(next).not.toHaveProperty('modalOpen');
        expect(next).not.toHaveProperty('fastKbdAttackTick');
        expect(next.inGame).toBe(true);
        session.stop();
        await session.stopped;
    } finally { worker.shutdown(); }
});

test('native login returns revision mismatch and a pending open can be cancelled', async () => {
    const worker = createWorker();
    const abort = new AbortController();
    try {
        await expect(startNativeSession(options('invalid'), worker, prepared, testFilter)).rejects.toThrow('revision');
        const pending = startNativeSession(options('slow', abort.signal), worker, prepared, testFilter);
        await Bun.sleep(10);
        abort.abort();
        await expect(pending).rejects.toThrow();
        const next = await startNativeSession(options('new'), worker, prepared, testFilter);
        next.stop();
        expect(await next.stopped).toEqual({reason:'stopped'});
    } finally { worker.shutdown(); }
});

test('gateway action replies, fleet bank state and observed inventory changes use a native session', async () => {
    const worker = createWorker();
    let socket: ServerWebSocket<unknown> | undefined;
    const gateway: any[] = [];
    const fleet: LiteRunnerMessage[] = [];
    const server = Bun.serve({
        hostname:'127.0.0.1', port:0,
        fetch(req, server) { return server.upgrade(req) ? undefined : new Response(null, {status:400}); },
        websocket: {
            open(ws) { socket = ws; },
            message(_ws, msg) { gateway.push(JSON.parse(String(msg))); },
        },
    });
    let runner: LiteGatewayRunner | undefined;
    try {
        const session = await startNativeSession(options('gatewaytest'), worker, prepared, testFilter);
        runner = new LiteGatewayRunner(session, server.url.origin.replace('http:', 'ws:'), false, msg => fleet.push(msg), false);
        runner.connect();
        await until(() => gateway.some(m => m.type === 'connected'));
        expect(gateway.find(m => m.type === 'connected')).toMatchObject({username:'gatewaytest',password:'fixture-only',maxMessageLength:400});
        expect(fleet.some(m => m.type === 'fleet-bank' && m.items[0].name === 'gatewaytest')).toBe(true);
        expect(fleet.find(m => m.type === 'fleet-state' && m.state.tick === 1)).toMatchObject({
            state: { equipment: [{ slot: 3, id: 1277, name: 'Bronze sword', count: 1 }] },
        });
        socket!.send(JSON.stringify({type:'action',actionId:'wait',action:wait}));
        await until(() => gateway.some(m => m.actionId === 'wait'));
        expect(gateway.find(m => m.actionId === 'wait').result.message).toBe('Wait complete');
        // The runner reserves the previous script's tick, so make one distinct authoritative observation first.
        const state = session.client.collectBotState(1)!;
        const {promise: observed, resolve} = Promise.withResolvers<BotWorldState>();
        const commandSession = await startNativeSession(options('inventorytest'), worker, prepared, testFilter);
        const inventoryRunner = new LiteGatewayRunner(commandSession, '', false, message => {
            fleet.push(message);
            if (message.type === 'fleet-state' && message.state.tick === 2) resolve(commandSession.client.collectBotState(2)!);
        });
        try {
            inventoryRunner.acceptInventoryCommand({type:'inventory-command',requestId:'drop',command:{action:'drop',slot:0,id:100,count:1}});
            expect((await observed).inventory).toEqual([]);
            await until(() => fleet.some(m => m.type === 'inventory-result'));
            expect(fleet.find(m => m.type === 'inventory-result')).toMatchObject({requestId:'drop',result:{status:200}});
            expect(state.inventory).toHaveLength(1);
        } finally { inventoryRunner.stop(); }
    } finally {
        runner?.stop(); worker.shutdown(); server.stop(true);
    }
});

test('gateway reconnects and re-registers an existing native account after socket loss', async () => {
    const worker = createWorker();
    let registrations = 0;
    const server = Bun.serve({
        hostname:'127.0.0.1', port:0,
        fetch(req, server) { return server.upgrade(req) ? undefined : new Response(null, {status:400}); },
        websocket: {
            message(ws, message) {
                const msg = JSON.parse(String(message));
                if (msg.type !== 'connected') return;
                registrations++;
                if (registrations === 1) ws.close();
                else ws.send(JSON.stringify({ type:'save_and_disconnect' }));
            },
        },
    });
    try {
        const session = await startNativeSession(options('reconnect'), worker, prepared, testFilter);
        const runner = new LiteGatewayRunner(session, server.url.origin.replace('http:', 'ws:'), false, undefined, false);
        try {
            runner.connect();
            expect(await runner.stopped).toEqual({reason:'stopped'});
            expect(registrations).toBe(2);
        } finally { runner.stop(); }
    } finally { worker.shutdown(); server.stop(true); }
}, 8000);
