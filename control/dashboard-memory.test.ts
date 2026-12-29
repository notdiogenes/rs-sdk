import { test } from 'node:test';
import assert from 'node:assert/strict';
import { counters, memoryReport, processUsage } from './dashboard-memory.ts';
import { memoryLines } from './dashboard-terminal.js';

test('convert proc KiB once and retain cgroup bytes, including zero', () => {
    assert.deepEqual(counters('MemAvailable: 4096 kB\nSwapFree: 0 kB\nFoo: 32 kB',['MemAvailable','SwapFree']),
        { MemAvailable: 4194304, SwapFree: 0 });
    assert.deepEqual(counters('anon 32000\nfile 512',['anon','file'],1), {anon:32000,file:512});
});

test('processes remain visible without PSS and filters stay local', async () => {
    const row = await processUsage(323, async path => path.endsWith('/status') ? 'Name:\tbun\nVmRSS: 2048 kB\nRssAnon: 1024 kB'
        : path.endsWith('/cgroup') ? '0::/system.slice/rs-sdk-fleet-runtime.service' : '');
    const data = { host:{}, processes:[row], services:[], vm:{} };
    assert.equal(row?.group, 'rs-sdk-fleet-runtime.service');
    assert.match(memoryLines('ps -A | grep bun',data)[0], /2.0 +— +1.0/);
    assert.match(memoryLines('pmap 323',data).join(' '), /RssAnon +1.0 MiB/);
    assert.throws(() => memoryLines('pmap 324',data));
    assert.equal(await processUsage(342, async () => ''), null);
});

test('authenticate on every call, including cached reads, and reject options', async () => {
    let calls = 0;
    const handler = memoryReport(async () => {
        calls++;
        return {sampledAt:1, host:{MemTotal:1024},services:[],processes:[],vm:{},truncated:false};
    });
    const req = (extra = '', method = 'GET') => new Request('https://example.org/bots/activity?view=memory-report'+extra,{method});
    assert.equal((await handler(req(),async()=>false)).status,401);
    assert.equal((await handler(req('&path=x'),async()=>true)).status,400);
    assert.equal((await handler(req('', 'POST'),async()=>true)).status,405);
    assert.equal(calls,0);
    assert.equal((await handler(req(),async()=>true)).status,200);
    assert.equal((await handler(req(),async()=>true)).status,200);
    assert.equal((await handler(req(),async()=>false)).status,401);
    assert.equal(calls,1);
});

test('supervisor counters omit file paths and require a session', async () => {
    const { policyCount } = await import('./dashboard-memory.ts');
    assert.equal(policyCount(['/state/.fleet-policy-abc123/policy.mjs','/app/other.mjs']),1);
    const handler = memoryReport();
    const req = new Request('https://example.org/bots/activity?view=supervisor-memory');
    assert.equal((await handler(req,async()=>false)).status,401);
    const data = await (await handler(req,async()=>true)).json();
    assert.ok(data.bytes.rss > 0);
    assert.doesNotMatch(JSON.stringify(data),/\//);
    assert.match(memoryLines('supervisor | grep pid',data)[0], /pid +\d+/);
});
