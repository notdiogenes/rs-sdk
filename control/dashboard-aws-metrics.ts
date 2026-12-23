import { Database } from 'bun:sqlite';
import { createHash, createHmac } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { MonitorSnapshot } from './dashboard-monitor';

export const awsPeriodMs = 300_000;
const retentionMs = 90 * 86400_000;
const host = 'lightsail.us-east-1.amazonaws.com';
export const awsHost = host;
export const awsInstance = 'rs-sdk-lite';
export const awsCredentialFile = 'lightsail-metrics-credentials.json';
export const awsMetrics = ['CPUUtilization', 'BurstCapacityPercentage'] as const;
type Metric = typeof awsMetrics[number];
export type AwsCredential = { accessKeyId: string; secretAccessKey: string };
export function isAwsCredential(value: unknown): value is AwsCredential {
    const v = value as AwsCredential | null;
    return !!v && typeof v.accessKeyId === 'string' && typeof v.secretAccessKey === 'string' && /^AKIA[A-Z0-9]{16}$/.test(v.accessKeyId) && /^[A-Za-z0-9/+=]{40}$/.test(v.secretAccessKey);
}
type Point = { at: number; average: number; minimum: number | null; maximum: number | null };
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const percent = (value: unknown): value is number => finite(value) && value >= 0 && value <= 100;
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const hmac = (key: string | Buffer, value: string) => createHmac('sha256', key).update(value).digest();

// AWS JSON 1.1 and Signature Version 4, fixed endpoint and operation.
// No generic AWS proxy or caller-supplied AWS action, URL, or instance.
export function signedMetricRequest(credential: AwsCredential, metric: Metric, start: number, end: number, now: number) {
    const body = JSON.stringify({ instanceName: awsInstance, metricName: metric, period: 300,
        startTime: start / 1000, endTime: end / 1000, unit: 'Percent', statistics: ['Average', 'Minimum', 'Maximum'] });
    const stamp = new Date(now).toISOString().replace(/[:-]|\.\d{3}/g, '');
    const date = stamp.slice(0, 8), scope = date + '/us-east-1/lightsail/aws4_request';
    const headers: Record<string, string> = { 'content-type': 'application/x-amz-json-1.1', host,
        'x-amz-date': stamp, 'x-amz-target': 'Lightsail_20161128.GetInstanceMetricData' };
    const names = Object.keys(headers).sort();
    const signedHeaders = names.join(';');
    const canonical = ['POST', '/', '', names.map(n => n + ':' + headers[n] + '\n').join(''),
        signedHeaders, hash(body)].join('\n');
    const key = hmac(hmac(hmac(hmac('AWS4' + credential.secretAccessKey, date), 'us-east-1'), 'lightsail'), 'aws4_request');
    const signature = hmac(key, ['AWS4-HMAC-SHA256', stamp, scope, hash(canonical)].join('\n')).toString('hex');
    headers.authorization = 'AWS4-HMAC-SHA256 Credential=' + credential.accessKeyId + '/' + scope +
        ', SignedHeaders=' + signedHeaders + ', Signature=' + signature;
    return { body, headers };
}
export function metricPoints(value: unknown, metric: Metric, start: number, end: number): Point[] {
    const data = value as { metricName?: string; metricData?: Record<string, unknown>[] };
    if (data?.metricName !== metric || !Array.isArray(data.metricData)) throw new Error('invalid response');
    return data.metricData.flatMap(row => {
        // JSON timestamp is Unix seconds. Accept ISO dates as well.
        const at = typeof row.timestamp === 'number' ? row.timestamp * 1000 :
            typeof row.timestamp === 'string' ? Date.parse(row.timestamp) : NaN;
        if (!Number.isSafeInteger(at) || at % awsPeriodMs || at < start || at + awsPeriodMs > end ||
            !percent(row.average) || (row.unit != null && row.unit !== 'Percent')) return [];
        return [{ at, average: row.average, minimum: percent(row.minimum) ? row.minimum : null,
            maximum: percent(row.maximum) ? row.maximum : null }];
    });
}
export type MetricReader = (credential: AwsCredential, metric: Metric, start: number, end: number, now: number) => Promise<Point[]>;
export const readAwsMetric: MetricReader = async (credential, metric, start, end, now) => {
    const response = await fetch('https://' + host + '/', {
        method: 'POST', ...signedMetricRequest(credential, metric, start, end, now),
        signal: AbortSignal.timeout(10_000), redirect: 'error',
    });
    if (!response.ok) {
        // Never record a raw AWS error message, authorization header, or credential.
        const kind = response.headers.get('x-amzn-errortype')?.split(':')[0];
        throw new Error(response.status === 401 || response.status === 403 ||
            ['AccessDeniedException','AccessDenied','UnauthenticatedException','InvalidClientTokenId','ExpiredTokenException'].includes(kind ?? '')
            ? 'access-denied' : response.status === 429 ? 'throttled' : 'unavailable');
    }
    return metricPoints(await response.json(), metric, start, end);
};

type Local = { from: number; to: number; hostCpu: number | null; fleetCpu: number | null;
    fleetRss: number | null; hostAvailable: number | null };
export function localInterval(snapshot: MonitorSnapshot, end: number): Local | null {
    const summary = snapshot.summary;
    if (!summary || !finite(summary.from) || !finite(summary.to) || !finite(snapshot.sampledAt)) return null;
    // The existing runtime gives the exact raw five-minute summary, but its rolling
    // window ends at the last sample. Only compare near-boundary readings with coverage.
    if (Math.abs(summary.from - (end - awsPeriodMs)) > 5000 || Math.abs(summary.to - end) > 5000 ||
        Math.abs(snapshot.sampledAt - summary.to) > 1000 || summary.samples < 570) return null;
    const counts = summary.accounting;
    return { from: summary.from, to: summary.to,
        hostCpu: counts.hostSamples >= 570 && percent(counts.hostBusyPercent) ? counts.hostBusyPercent : null,
        fleetCpu: counts.validMs >= 285000 && percent(counts.fleetMachinePercent) ? counts.fleetMachinePercent : null,
        fleetRss: (summary.fleet.rssBytes?.count ?? 0) >= 570 && finite(summary.fleet.rssBytes?.mean) ? summary.fleet.rssBytes.mean : null,
        hostAvailable: finite(snapshot.host?.availableBytes) ? snapshot.host.availableBytes : null };
}
type Row = { at: number; cpu: number | null; cpuMin: number | null; cpuMax: number | null; burst: number | null;
    hostCpu: number | null; fleetCpu: number | null; fleetRss: number | null; hostAvailable: number | null;
    localFrom: number | null; localTo: number | null };
export function awsGuardrail(rows: Row[], now: number) {
    const cpu = rows.filter(row => row.cpu != null);
    const latest = cpu.at(-1);
    const recent = cpu.slice(-3);
    const compared = recent.length === 3 && recent.every((r,i) => r.hostCpu != null &&
        (i === 0 || r.at - recent[i-1]!.at === awsPeriodMs));
    return { stale: !latest || now - (latest.at + awsPeriodMs) > 15 * 60_000,
        discrepancy: !!(latest && now - (latest.at + awsPeriodMs) <= 15 * 60_000 && compared && recent.every(r => Math.abs(r.cpu! - r.hostCpu!) >= 10)),
        comparisons: recent.filter(r => r.hostCpu != null).length };
}
export function awsMetricsStore(stateDir: string, metricReader: MetricReader = readAwsMetric) {
    let db: Database | undefined;
    let lastBoundary = 0, nextRead = 0, busy = false, lastChecked: number | null = null;
    let status = 'waiting';
    const pathname = join(stateDir, awsCredentialFile);
    function store() {
        if (db) return db;
        db = new Database(join(stateDir, 'lightsail-metrics.sqlite'));
        db.exec(`PRAGMA busy_timeout=1000; PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS metrics (
            at INTEGER PRIMARY KEY, cpu REAL, cpuMin REAL, cpuMax REAL, burst REAL,
            hostCpu REAL, fleetCpu REAL, fleetRss REAL, hostAvailable REAL, localFrom INTEGER, localTo INTEGER
            );`);
        return db;
    }
    async function credential() {
        try {
            const details = await lstat(pathname);
            if (!details.isFile() || (details.mode & 0o077) || details.size > 1024) return null;
            const parsed: unknown = JSON.parse(await readFile(pathname, 'utf8'));
            return isAwsCredential(parsed) ? parsed : null;
        } catch { return null; }
    }
    function recordLocal(end: number, snapshot: MonitorSnapshot) {
        const local = localInterval(snapshot, end);
        if (!local) return;
        store().query(`INSERT INTO metrics (at,hostCpu,fleetCpu,fleetRss,hostAvailable,localFrom,localTo)
            VALUES (?,?,?,?,?,?,?) ON CONFLICT(at) DO UPDATE SET hostCpu=excluded.hostCpu,fleetCpu=excluded.fleetCpu,
            fleetRss=excluded.fleetRss,hostAvailable=excluded.hostAvailable,localFrom=excluded.localFrom,localTo=excluded.localTo`)
            .run(end - awsPeriodMs, local.hostCpu, local.fleetCpu, local.fleetRss, local.hostAvailable, local.from, local.to);
        store().query('DELETE FROM metrics WHERE at < ?').run(end - retentionMs);
    }
    async function refresh(now: number) {
        lastChecked = now;
        const key = await credential();
        if (!key) { status = 'not-configured'; nextRead = now + 30_000; return; }
        const db = store(), end = Math.floor(now / awsPeriodMs) * awsPeriodMs;
        const prior = db.query('SELECT MAX(at) AS at FROM metrics WHERE cpu IS NOT NULL').get() as { at: number | null };
        // On first use backfill 24 hours. Revisit at least the last six periods to handle delayed data.
        const start = Math.max(end - 24 * 3600000, Math.min(prior.at ?? end - 24 * 3600000, end - 6 * awsPeriodMs));
        const results = await Promise.allSettled(awsMetrics.map(metric => metricReader(key, metric, start, end, now)));
        db.transaction(() => {
            for (let i = 0; i < results.length; i++) {
                const result = results[i]!;
                if (result.status !== 'fulfilled') continue;
                for (const p of result.value) {
                    if (i === 0) db.query(`INSERT INTO metrics(at,cpu,cpuMin,cpuMax) VALUES(?,?,?,?)
                        ON CONFLICT(at) DO UPDATE SET cpu=excluded.cpu,cpuMin=excluded.cpuMin,cpuMax=excluded.cpuMax`)
                        .run(p.at,p.average,p.minimum,p.maximum);
                    else db.query(`INSERT INTO metrics(at,burst) VALUES(?,?)
                        ON CONFLICT(at) DO UPDATE SET burst=excluded.burst`).run(p.at,p.average);
                }
            }
            db.query('DELETE FROM metrics WHERE at < ?').run(end - retentionMs);
        })();
        status = results.every(r => r.status === 'fulfilled') ? 'ok' :
            results.some(r => r.status === 'fulfilled') ? 'partial' :
            results.some(r => r.status === 'rejected' && r.reason instanceof Error && r.reason.message === 'access-denied')
                ? 'access-denied' : 'unavailable';
    }
    // The supervisor calls poll independently of the dashboard. No AWS waits or large
    // runtime reads block its normal request handling or deferred command queue.
    async function poll(readLocal: () => Promise<MonitorSnapshot>, now = Date.now()) {
        if (busy) return;
        const end = Math.floor(now / awsPeriodMs) * awsPeriodMs;
        const localDue = now - end <= 5000 && lastBoundary !== end;
        const awsDue = now >= nextRead;
        if (!localDue && !awsDue) return;
        busy = true;
        try {
            if (localDue) {
                lastBoundary = end;
                try { recordLocal(end, await readLocal()); } catch { /* missing local interval stays missing */ }
            }
            if (awsDue) {
                nextRead = end + awsPeriodMs + 30_000;
                await refresh(now);
            }
        } catch { status = 'unavailable'; }
        finally { busy = false; }
    }
    function report(hours = 6, now = Date.now()) {
        const rows = store().query('SELECT * FROM metrics WHERE at >= ? AND at < ? ORDER BY at').all(
            Math.floor(now / awsPeriodMs) * awsPeriodMs - hours * 3600000, now) as Row[];
        const cpu = rows.filter(r => r.cpu != null);
        const latest = cpu.at(-1) ?? null;
        return { instance: awsInstance, region: 'us-east-1', periodMs: awsPeriodMs, status, lastChecked,
            latest, count: cpu.length, mean: cpu.length ? cpu.reduce((sum,r) => sum + r.cpu!,0) / cpu.length : null,
            max: cpu.length ? Math.max(...cpu.map(r => r.cpu!)) : null, ...awsGuardrail(rows, now), rows };
    }
    function requestRefresh() { nextRead = 0; }
    return { poll, report, requestRefresh, credential, close: () => { db?.close(); db = undefined; } };
}
