import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { awsCredentialFile, awsMetricsStore, awsPeriodMs, metricPoints, signedMetricRequest, localInterval } from './dashboard-aws-metrics';
import { createSupervisorHandler } from './dashboard-supervisor-policy';
import type { MonitorSnapshot } from './dashboard-monitor';
import type { RuntimeCall } from './dashboard-runtime-transport';

const end = Math.floor(Date.parse('2026-12-23T17:10:00Z') / awsPeriodMs) * awsPeriodMs;
const credential = { accessKeyId:'AKIA' + 'A'.repeat(16), secretAccessKey:'b'.repeat(40) };
const distribution = { count: 600, mean: 12345, p50: 12345, p95: 12345, max: 12345 };
function snapshot(at = end, samples = 600): MonitorSnapshot {
    return {
        sampledAt: at, sampleIntervalMs: 500, processes: [], history: [], downsampled: false,
        host: { availableBytes: 9500, memoryFullAvg10: null, ioFullAvg10: null, plannerWorkers: 0 },
        summary: { samples, from: at - awsPeriodMs + 500, to: at,
            fleet: { cpuPercent: distribution, rssBytes: distribution },
            accounting: { hostSamples: samples, hostBusyPercent: 8, fleetMachinePercent: 5,
                accepted: samples, excluded: 0, reasons: {}, validMs: samples * 500 },
            stealPercent: distribution, processes: [] },
    };
}
test('AWS requests contain only the fixed operation, instance and region with SigV4 authorization', () => {
    const request = signedMetricRequest(credential, 'CPUUtilization', end - awsPeriodMs, end, end);
    expect(JSON.parse(request.body)).toEqual({ instanceName:'rs-sdk-lite', metricName:'CPUUtilization',
        period:300, startTime:(end-awsPeriodMs)/1000, endTime:end/1000,unit:'Percent', statistics:['Average','Minimum','Maximum'] });
    expect(request.headers['x-amz-target']).toBe('Lightsail_20161128.GetInstanceMetricData');
    expect(request.headers.authorization).toContain('/us-east-1/lightsail/aws4_request');
    expect(JSON.stringify(request)).not.toContain(credential.secretAccessKey);
});
test('accept only complete aligned AWS points and preserve zero and null extrema', () => {
    const data = {metricName:'CPUUtilization',metricData:[
        {timestamp:(end-awsPeriodMs)/1000,average:0,minimum:0,maximum:2,unit:'Percent'},
        {timestamp:end/1000,average:5},
        {timestamp:(end-awsPeriodMs+1000)/1000,average:8},
        {timestamp:(end-2*awsPeriodMs)/1000,average:0},
        {timestamp:(end-awsPeriodMs)/1000,average:101}]};
    expect(metricPoints(data,'CPUUtilization',end-awsPeriodMs,end)).toEqual([{at:end-awsPeriodMs,average:0,minimum:0,maximum:2}]);
    expect(() => metricPoints(data,'BurstCapacityPercentage',end-awsPeriodMs,end)).toThrow();
});
test('exclude rolling windows too far from AWS boundaries or with incomplete coverage', () => {
    expect(localInterval(snapshot(end+1000),end)).toMatchObject({hostCpu:8,fleetCpu:5,hostAvailable:9500,fleetRss:12345});
    expect(localInterval(snapshot(end+6000),end)).toBeNull();
    expect(localInterval(snapshot(end,569),end)).toBeNull();
    const incomplete = snapshot();
    incomplete.summary!.accounting.validMs = 10_000;
    expect(localInterval(incomplete,end)?.fleetCpu).toBeNull();
});
test('retains and deduplicates points, backfills, preserves local data and flags consecutive discrepancies', async () => {
    const dir = await mkdtemp(join(process.cwd(),'.aws-metric-test-'));
    let reads = 0;
    const fake = async (_:unknown, metric:string, start:number, stop:number) => {
        reads++;
        expect(start % awsPeriodMs).toBe(0);
        return [3,2,1].map(n=>({at:stop-n*awsPeriodMs,average:metric==='CPUUtilization'?20:52,minimum:0,maximum:30}));
    };
    const service = awsMetricsStore(dir,fake);
    try {
        await writeFile(join(dir,awsCredentialFile),JSON.stringify(credential),{mode:0o600});
        await service.poll(async()=>snapshot(),end);
        expect(reads).toBe(2);
        await service.poll(async()=>snapshot(),end+3000);
        expect(reads).toBe(2);
        await service.poll(async()=>snapshot(end+awsPeriodMs),end+awsPeriodMs);
        await service.poll(async()=>snapshot(end+2*awsPeriodMs),end+2*awsPeriodMs);
        const report=service.report(6,end+2*awsPeriodMs);
        expect(report.latest).toMatchObject({cpu:20,burst:52});
        expect(report.rows.find(row=>row.at===end-awsPeriodMs)).toMatchObject({cpu:20,hostCpu:8,fleetRss:12345});
        expect(report.discrepancy).toBe(true);
        expect(new Set(report.rows.map(row=>row.at)).size).toBe(report.rows.length);
        service.close();
        const reopened=awsMetricsStore(dir,fake);
        expect(reopened.report(6,end+2*awsPeriodMs).rows).toEqual(report.rows);
        expect(reopened.report(6,end+60*60_000).stale).toBe(true);
        reopened.close();
    } finally { service.close(); await rm(dir,{recursive:true,force:true}); }
});
test('invalid/unconfigured credentials leave local Monitor operational and never call AWS', async () => {
    const dir=await mkdtemp(join(process.cwd(),'.aws-metric-test-'));
    const service=awsMetricsStore(dir,async()=>{throw new Error('unexpected AWS call');});
    try {
        await service.poll(async()=>snapshot(),end);
        expect(service.report(6,end).status).toBe('not-configured');
        await writeFile(join(dir,awsCredentialFile),JSON.stringify(credential),{mode:0o644});
        service.requestRefresh(); await service.poll(async()=>snapshot(),end+10000);
        expect(service.report(6,end+10000).status).toBe('not-configured');
        expect(service.report(6,end).rows[0]).toMatchObject({cpu:null,hostCpu:8});
    } finally { service.close(); await rm(dir,{recursive:true,force:true}); }
});
test('AWS report requires authenticated GET, rejects unbounded history and never exposes credentials', async () => {
    const dir=await mkdtemp(join(process.cwd(),'.aws-metric-test-'));
    let signedIn=false;
    const call=(async (op:string)=>{if(op==='authenticate')return signedIn?'signed-in':undefined;throw Error(op)}) as RuntimeCall;
    try {
        await writeFile(join(dir,awsCredentialFile),JSON.stringify(credential),{mode:0o600});
        const handler=createSupervisorHandler(call,{} as never,dir);
        const url='https://fleet.test/bots/activity?view=aws-metrics';
        expect((await handler(new Request(url))).status).toBe(401);
        signedIn=true;
        expect((await handler(new Request(url,{method:'POST'}))).status).toBe(405);
        expect((await handler(new Request(url+'&hours=99999'))).status).toBe(400);
        const response=await handler(new Request(url+'&hours=6'));
        expect(response.status).toBe(200);
        const text=await response.text();
        expect(JSON.parse(text).rows).toEqual([]);
        expect(text).not.toContain(credential.accessKeyId);
        expect(text).not.toContain(credential.secretAccessKey);
    } finally { await rm(dir,{recursive:true,force:true}); }
});

test('prunes expired history, retains failed-metric history and does not zero missing reads', async () => {
    const dir = await mkdtemp(join(process.cwd(),'.aws-metric-test-'));
    let fail = false;
    const fake = async (_:unknown, metric:string, _start:number, stop:number) => {
        if (fail && metric==='CPUUtilization') throw new Error('access-denied');
        return [{at:stop-awsPeriodMs,average:metric==='CPUUtilization'?17:55,minimum:0,maximum:55}];
    };
    const service=awsMetricsStore(dir,fake);
    try {
        await writeFile(join(dir,awsCredentialFile),JSON.stringify(credential),{mode:0o600});
        const old=end-91*86400000;
        await service.poll(async()=>snapshot(old),old);
        expect(service.report(6,old).count).toBe(1);
        await service.poll(async()=>snapshot(end),end);
        expect(service.report(6,old).count).toBe(0);
        fail=true;
        service.requestRefresh();
        await service.poll(async()=>snapshot(end+awsPeriodMs),end+awsPeriodMs);
        const report=service.report(6,end+awsPeriodMs);
        expect(report.status).toBe('partial');
        expect(report.latest).toMatchObject({at:end-awsPeriodMs,cpu:17});
        expect(report.rows.at(-1)).toMatchObject({at:end,cpu:null,burst:55});
        expect(report.count).toBe(1);
    } finally { service.close(); await rm(dir,{recursive:true,force:true}); }
});

test('replacement policies share a single metrics refresh while an earlier request is pending', async () => {
    const dir = await mkdtemp(join(process.cwd(), '.aws-metric-test-'));
    const pending = Promise.withResolvers<void>();
    const started = Promise.withResolvers<void>();
    let reads = 0;
    const metrics = awsMetricsStore(dir, async () => {
        reads++;
        started.resolve();
        await pending.promise;
        return [];
    });
    const call = (async (op: string) => {
        if (op === 'authenticate') return 'signed-in';
        if (op === 'monitor') return snapshot();
        throw Error(op);
    }) as RuntimeCall;
    const policy = () => createSupervisorHandler(call, {} as never, dir, metrics);
    const report = async (handler: ReturnType<typeof policy>) =>
        (await handler(new Request('https://fleet.test/bots/activity?view=aws-metrics'))).json();
    try {
        await writeFile(join(dir, awsCredentialFile), JSON.stringify(credential), { mode: 0o600 });
        const first = policy();
        const refresh = metrics.poll(async () => snapshot(), end);
        await started.promise;
        const next = policy();
        await next.poll();
        expect((await report(next)).lastChecked).toBe(end);
        pending.resolve();
        await refresh;
        expect(reads).toBe(2);
        expect((await report(first)).status).toBe('ok');
        expect(await report(next)).toEqual(await report(first));
    } finally {
        pending.resolve();
        metrics.close();
        await rm(dir, { recursive: true, force: true });
    }
});
