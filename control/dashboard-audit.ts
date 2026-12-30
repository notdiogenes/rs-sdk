import { journalEvidence, journals, type QuestEvidence } from './quest-progress';
import { Database } from 'bun:sqlite';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { dashboardAuditInsights } from './dashboard-audit-insights';
import { auditDay, auditKinds, auditRetentionDays, pickpocketCategories, safeAuditName } from './dashboard-audit-schema';
import type { PlanFinishRecord } from './dashboard-plan-runner';

export { auditRetentionDays } from './dashboard-audit-schema';

const detailBudget = 240_000;
type AuditKind = 'phase' | 'action' | 'check' | 'failure' | 'state' | 'milestone' | 'setback' | 'worker' | 'task-event' | 'decision' | 'intent' | 'result';
type AuditEvent = { kind: AuditKind; name: string; outcome?: string; [key: string]: unknown };
type Active = { phase: string; at: number; secrets: readonly string[]; pendingCheck?: string };

export function redactAudit(value: string, secrets: readonly string[]) {
    for (const secret of secrets) if (secret.length >= 4 && value.includes(secret)) value = value.split(secret).join('[redacted]');
    return value.replace(/\bBearer\s+[^\s"']+/gi, 'Bearer [redacted]')
        .replace(/([?&](?:password|token|secret|key)=)[^&\s"')]+/gi, '$1[redacted]')
        .replace(/\b(password|token|secret|authorization)\s*[:=]\s*[^\s,]+/gi, '$1=[redacted]');
}

function encode(data: AuditEvent, secrets: readonly string[]) {
    const value = JSON.stringify(data, (key, value) =>
        /^(?:password|token|secret|authorization|chat|privateMessage)$/i.test(key) ? undefined
            : typeof value === 'string' ? redactAudit(value, secrets).slice(0, 520) : value);
    return value.length < 8500 ? value : JSON.stringify({ kind: data.kind, name: data.name, outcome: data.outcome, truncated: true });
}

export function dashboardAudit(directory: string, clock = Date.now) {
    const db = new Database(join(directory, 'activity-audit.sqlite'), { create: true });
    db.exec(`
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        PRAGMA foreign_keys = ON;
        CREATE TABLE IF NOT EXISTS audit_runs (
            id TEXT PRIMARY KEY, bot TEXT NOT NULL COLLATE NOCASE, task TEXT NOT NULL,
            revision TEXT, script_sha TEXT, started_at INTEGER NOT NULL,
            ended_at INTEGER, status TEXT NOT NULL, exit_code INTEGER,
            failure_phase TEXT, failure_step TEXT, failure_site TEXT, failure_message TEXT, failure_evidence TEXT,
            detail_count INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS audit_runs_bot ON audit_runs(bot, started_at DESC);
        CREATE INDEX IF NOT EXISTS audit_runs_task ON audit_runs(task, started_at DESC);
        CREATE INDEX IF NOT EXISTS audit_runs_recent ON audit_runs(started_at DESC);
        CREATE TABLE IF NOT EXISTS audit_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT NOT NULL REFERENCES audit_runs(id) ON DELETE CASCADE,
            at INTEGER NOT NULL, phase TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, data TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS audit_events_run ON audit_events(run_id, id DESC);
        CREATE INDEX IF NOT EXISTS audit_events_run_name ON audit_events(run_id, name, id DESC);
        CREATE TABLE IF NOT EXISTS audit_plan_finishes (
            id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES audit_runs(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS audit_plan_finishes_run ON audit_plan_finishes(run_id);
        CREATE TABLE IF NOT EXISTS audit_phases (
            run_id TEXT NOT NULL REFERENCES audit_runs(id) ON DELETE CASCADE, phase TEXT NOT NULL,
            visits INTEGER NOT NULL DEFAULT 0, duration_ms INTEGER NOT NULL DEFAULT 0,
            actions INTEGER NOT NULL DEFAULT 0, dispatch_failures INTEGER NOT NULL DEFAULT 0,
            timeouts INTEGER NOT NULL DEFAULT 0, setbacks INTEGER NOT NULL DEFAULT 0,
            strategy TEXT,
            PRIMARY KEY (run_id, phase)
        );
        CREATE TABLE IF NOT EXISTS audit_pickpocket_time (
            run_id TEXT NOT NULL REFERENCES audit_runs(id) ON DELETE CASCADE, category TEXT NOT NULL,
            ticks INTEGER NOT NULL, duration_ms INTEGER NOT NULL, PRIMARY KEY (run_id, category)
        ) WITHOUT ROWID;
        CREATE TABLE IF NOT EXISTS audit_signals (
            run_id TEXT NOT NULL REFERENCES audit_runs(id) ON DELETE CASCADE,
            phase TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, count INTEGER NOT NULL, evidence TEXT,
            PRIMARY KEY (run_id, phase, kind, name)
        );
        CREATE TABLE IF NOT EXISTS audit_attempt_metrics (
            run_id TEXT NOT NULL, phase TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL,
            elapsed_ms INTEGER NOT NULL, xp_gained INTEGER NOT NULL, coins_gained INTEGER NOT NULL, hp_lost INTEGER NOT NULL,
            PRIMARY KEY (run_id, phase, kind, name),
            FOREIGN KEY (run_id, phase, kind, name) REFERENCES audit_signals(run_id, phase, kind, name) ON DELETE CASCADE
        );
    `);
    const insights = dashboardAuditInsights(db, clock());
    const active = new Map<string, Active>();
    const insert = db.query('INSERT INTO audit_events (run_id, at, phase, kind, name, data) VALUES (?, ?, ?, ?, ?, ?)');
    const count = db.query('UPDATE audit_runs SET detail_count = detail_count + 1 WHERE id = ?');
    const phase = db.query(`INSERT INTO audit_phases (run_id, phase, visits, duration_ms, actions, dispatch_failures, timeouts, setbacks)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(run_id, phase) DO UPDATE SET
        visits = visits + excluded.visits, duration_ms = duration_ms + excluded.duration_ms,
        actions = actions + excluded.actions, dispatch_failures = dispatch_failures + excluded.dispatch_failures,
        timeouts = timeouts + excluded.timeouts, setbacks = setbacks + excluded.setbacks`);
    const signal = db.query(`INSERT INTO audit_signals (run_id, phase, kind, name, count, evidence) VALUES (?, ?, ?, ?, 1, ?)
        ON CONFLICT(run_id, phase, kind, name) DO UPDATE SET count = count + 1, evidence = excluded.evidence`);
    const pocketTime = db.query(`INSERT INTO audit_pickpocket_time VALUES (?, ?, ?, ?)
        ON CONFLICT(run_id, category) DO UPDATE SET ticks = ticks + excluded.ticks,
        duration_ms = duration_ms + excluded.duration_ms`);
    const attemptMetrics = db.query(`INSERT INTO audit_attempt_metrics VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(run_id, phase, kind, name) DO UPDATE SET elapsed_ms = elapsed_ms + excluded.elapsed_ms,
        xp_gained = xp_gained + excluded.xp_gained, coins_gained = coins_gained + excluded.coins_gained, hp_lost = hp_lost + excluded.hp_lost`);
    const nonnegativeInteger = (value: unknown) =>
        typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0;
    const setbackContext = db.query<{ kind: string; name: string; data: string }, [string, string]>(`
        SELECT kind, name, data FROM audit_events WHERE run_id = ? AND phase = ?
        AND kind IN ('check', 'action', 'setback', 'decision', 'intent', 'result') ORDER BY id DESC LIMIT 8
    `);
    const recentEvidence = db.query<{ id: number; at: number; phase: string; kind: string; name: string; data: string }, [string]>(`
        SELECT id, at, phase, kind, name, data FROM (
            SELECT *, ROW_NUMBER() OVER (PARTITION BY kind ORDER BY id DESC) AS rank
            FROM (SELECT * FROM audit_events WHERE run_id = ? ORDER BY id DESC LIMIT 500)
        ) WHERE rank <= CASE kind WHEN 'action' THEN 12 WHEN 'check' THEN 10 WHEN 'intent' THEN 10
            WHEN 'result' THEN 10 WHEN 'state' THEN 2 ELSE 4 END ORDER BY id
    `);

    function prune() {
        const cutoff = clock() - auditRetentionDays * auditDay;
        db.query('DELETE FROM audit_runs WHERE COALESCE(ended_at, started_at) < ? AND status <> ?').run(cutoff, 'running');
        insights.prune(cutoff);
        // Keep the time budget for reports even when high-volume activity
        // forces low-level traces out of the detail budget early.
        db.query(`DELETE FROM audit_events WHERE id <= (
            SELECT id FROM audit_events ORDER BY id DESC LIMIT 1 OFFSET ?
        )`).run(detailBudget);
    }
    // Only the running, explicitly planned launch at migration can seed a legacy cursor.
    const interrupted = db.query<{ bot:string; task:string; id:string }, []>(`
        SELECT bot, task, id FROM audit_runs r WHERE status = 'running' AND EXISTS (
            SELECT 1 FROM audit_events e WHERE e.run_id = r.id AND e.name = 'task-started'
            AND e.kind = 'worker' AND json_extract(e.data, '$.planned') = 1)
        ORDER BY started_at DESC`).all();
    // The plan cursor only advances on a milestone. A run/id range scan would
    // reread every unrelated action on every poll until the next milestone.
    // Seek each eligible name, then order just the matches across names.
    const timeline = db.query<{ id:number; at:number; data:string }, [string,number]>(`
        SELECT id, at, data FROM audit_events INDEXED BY audit_events_run_name WHERE run_id = ? AND id > ?
        AND name IN ('activity-objective','production-prerequisite','air-staff-purchased','camelot-demand','wind-strike-demand','requirement-source','strike-rune-source','runecraft-batch-confirmed','requirement-satisfied','requirement-source-outcome',
            'mining-product-confirmed','cooking-batch-completed','quest-ground-item-picked','dragon-slayer-maze-door-passed',
            'heroes-accepted','production-prerequisite-confirmed','fishing-production-order','fishing-tackle-route',
            'combat-food-reserve-requested','combat-food-reserve-returning','combat-food-reserve-ready') ORDER BY id`);
    const runAt = db.query<{id:string},[string,number,number,number]>(`
        SELECT id FROM audit_runs r WHERE bot = ? AND started_at <= ? AND (ended_at IS NULL OR ended_at >= ?)
        AND EXISTS (SELECT 1 FROM audit_events e WHERE e.run_id = r.id AND e.at = ?)
        ORDER BY started_at DESC LIMIT 1`);
    // Independent of transient audit retention, plan edits and individual launches.
    db.exec(`CREATE TABLE IF NOT EXISTS quest_evidence (
        bot TEXT NOT NULL COLLATE NOCASE, component INTEGER NOT NULL, marker TEXT NOT NULL,
        PRIMARY KEY(bot,component,marker))`);
    const addEvidence = db.query(`INSERT OR IGNORE INTO quest_evidence
        SELECT bot, ?, ? FROM audit_runs WHERE id = ?`);
    const readEvidence = db.query<{component:number;marker:string},[string]>(
        'SELECT component,marker FROM quest_evidence WHERE bot = ? ORDER BY component,marker');
    function recordJournal(run:string, event:AuditEvent) {
        const id = event.component;
        if (event.kind !== 'check' || event.outcome !== 'complete' || event.truncated ||
            typeof id !== 'number' || !journals[id] || event.status === 'not-started') return;
        if (event.status === 'in-progress' || event.status === 'complete') addEvidence.run(id,'started',run);
        if (event.status === 'complete') addEvidence.run(id,'complete',run);
        if (event.name !== 'quest-journal-read') return;
        const matches = Array.isArray(event.checkpoints) ? event.checkpoints :
            typeof event.tail === 'string' ? journalEvidence(id, event.tail) : [];
        for (const [key] of journals[id].markers) if (matches.includes(key)) addEvidence.run(id,key,run);
    }
    const journalNames = new Set(['quest-journal-available','quest-journal-read','quest-journal-complete']);
    // Older releases saved the last 400 characters of a successful read. Replay only
    // the available text. A missed transition is unknown, never a completed prefix.
    db.transaction(() => {
        db.exec('CREATE TABLE IF NOT EXISTS quest_evidence_import (version INTEGER PRIMARY KEY)');
        if (!db.query('INSERT OR IGNORE INTO quest_evidence_import VALUES (1)').run().changes) return;
        const prior = db.query<{run_id:string;data:string},[]>(`SELECT run_id,data FROM audit_events
            WHERE kind='check' AND name IN ('quest-journal-available','quest-journal-read','quest-journal-complete')
            AND json_valid(data)`);
        for (const event of prior.all()) recordJournal(event.run_id,JSON.parse(event.data));
    })();
    const history = {
        quests(bot:string) {
            const result:QuestEvidence = {};
            for (const {component,marker} of readEvidence.all(bot)) (result[component] ??= []).push(marker);
            return result;
        },
        runAt: (bot:string, at:number) => runAt.get(bot,at,at,at)?.id,
        previous: (bot:string, task:string) => interrupted.find(r =>
            r.bot.toLowerCase() === bot.toLowerCase() && r.task === task)?.id,
        events: (run:string, after:number) => timeline.all(run, after),
    };
    db.query(`UPDATE audit_runs SET status = 'interrupted',
        ended_at = COALESCE((SELECT MAX(at) FROM audit_events WHERE run_id = audit_runs.id), started_at)
        WHERE status = 'running'`).run();
    db.query(`UPDATE audit_runs SET status = 'plan-check' WHERE status = 'succeeded' AND revision IS NULL
        AND exit_code IS NULL AND EXISTS (SELECT 1 FROM audit_events WHERE run_id = audit_runs.id
            AND name = 'plan-step-finished' AND json_extract(data, '$.preflight') = 1)`).run();
    prune();

    function begin(bot: string, task: string, revision: string | null, scriptSha: string | null, secrets: readonly string[]) {
        const id = randomUUID();
        const at = clock();
        db.query(`INSERT INTO audit_runs (id, bot, task, revision, script_sha, started_at, status)
            VALUES (?, ?, ?, ?, ?, ?, 'running')`).run(id, bot, task, revision, scriptSha, at);
        active.set(id, { phase: 'startup', at, secrets });
        phase.run(id, 'startup', 1, 0, 0, 0, 0, 0);
        return id;
    }

    function writeEvent(id: string, data: AuditEvent) {
        const run = active.get(id);
        if (!run || !auditKinds.has(data.kind) || typeof data.name !== 'string' || !safeAuditName.test(data.name)) return;
        const now = clock();
        if (data.kind === 'phase' && data.name !== run.phase) {
            phase.run(id, run.phase, 0, Math.max(0, now - run.at), 0, 0, 0, 0);
            insights.recordTime(id, run.phase, run.at, now);
            run.phase = data.name;
            run.at = now;
            run.pendingCheck = undefined;
            phase.run(id, run.phase, 1, 0, 0, 0, 0, 0);
        }
        if (data.kind === 'phase' && typeof data.strategy === 'string' && safeAuditName.test(data.strategy)) {
            db.query('UPDATE audit_phases SET strategy = ? WHERE run_id = ? AND phase = ?').run(data.strategy, id, run.phase);
        }
        const action = data.kind === 'action';
        const failedDispatch = action && data.outcome === 'failed';
        const timeout = data.kind === 'check' && data.outcome === 'timeout';
        const isSetback = data.kind === 'setback';
        const checkpointMs = now - run.at >= 5000 ? now - run.at : 0;
        if (action || timeout || isSetback || checkpointMs) {
            phase.run(id, run.phase, 0, checkpointMs, +action, +failedDispatch, +timeout, +isSetback);
            if (checkpointMs) {
                insights.recordTime(id, run.phase, run.at, now);
                run.at = now;
            }
        }
        if (data.kind === 'check' && ['failed', 'timeout', 'unconfirmed'].includes(data.outcome ?? '')) {
            if (!run.pendingCheck || data.name !== 'state-observation') run.pendingCheck = data.name;
        }
        if (data.kind === 'check' && data.outcome === 'complete' && run.pendingCheck === data.name) run.pendingCheck = undefined;
        if (data.kind === 'failure') {
            const frames = Array.isArray(data.stack) ? data.stack.filter(frame => typeof frame === 'string') : [];
            const site = frames.map(frame => frame.match(/control\/tasks\/[a-z0-9_.\/-]+\.ts:\d+(?::\d+)?/i)?.[0]
                ?? frame.match(/sdk\/[a-z0-9_.-]+\.ts:\d+(?::\d+)?/i)?.[0]).filter(frame => frame !== undefined);
            const message = data.message ?? data.error;
            const described = typeof message === 'string' ? redactAudit(message, run.secrets).slice(0, 520) : null;
            db.query(`UPDATE audit_runs SET failure_phase = ?, failure_step = ?, failure_site = ?, failure_message = ?
                WHERE id = ? AND (failure_step IS NULL OR ? = 'script-finish')`).run(
                run.phase, run.pendingCheck ?? data.name, site.find(frame => frame.startsWith('control/tasks/') && !frame.includes('/shared.ts:')) ?? site[0] ?? null,
                described, id, data.name);
        }
        if (journalNames.has(data.name)) recordJournal(id,data);
        insert.run(id, now, run.phase, data.kind, data.name, encode(data, run.secrets));
        if (run.phase === 'thieving-pickpocket' && data.pocketTiming && typeof data.pocketTiming === 'object') {
            const positioning = data.kind === 'decision' && data.name === 'pickpocket-position' && data.sent === true;
            const attempt = (isSetback || data.kind === 'milestone') && data.name.startsWith('pickpocket-attempt-');
            for (const category of pickpocketCategories) {
                if (!(category === 'positioning' ? positioning : attempt)) continue;
                const part = (data.pocketTiming as Record<string, { ms?: unknown; ticks?: unknown }>)[category];
                const ticks = nonnegativeInteger(part?.ticks);
                const ms = nonnegativeInteger(part?.ms);
                if (ticks && ms) pocketTime.run(id, category, ticks, ms);
            }
        }
        if (isSetback || data.kind === 'milestone') {
            const evidence = isSetback ? JSON.stringify(setbackContext.all(id, run.phase).reverse()
                .map(row => ({ ...row, data: JSON.parse(row.data) }))) : null;
            signal.run(id, run.phase, data.kind, data.name, evidence);
            const xp = nonnegativeInteger(data.xpGained);
            const coins = nonnegativeInteger(data.coinsGained);
            insights.recordSignal(id, run.phase, now, data.name, isSetback, xp, coins);
            if (data.name.startsWith('pickpocket-attempt-') || data.name.startsWith('combat-round-')) {
                attemptMetrics.run(id, run.phase, data.kind, data.name, nonnegativeInteger(data.elapsedMs),
                    xp, coins, nonnegativeInteger(data.hpLost));
            }
        }
        count.run(id);
    }

    const commitEvents = db.transaction((id: string, entries: AuditEvent[]) => {
        for (const entry of entries) writeEvent(id, entry);
    });
    function appendBatch(id: string, entries: AuditEvent[]) {
        const run = active.get(id);
        if (!run || !entries.length) return;
        const previous = { ...run };
        try { commitEvents(id, entries); }
        catch (error) {
            // SQLite rolled the transaction back. Undo phase/check changes too.
            active.set(id, previous);
            throw error;
        }
    }
    function append(id: string, entry: AuditEvent) { appendBatch(id, [entry]); }

    const finish = db.transaction((id: string, exitCode: number, stopped: boolean) => {
        const run = active.get(id);
        if (!run) return;
        const now = clock();
        const status = stopped ? 'stopped' : exitCode === 0 ? 'succeeded' : 'failed';
        phase.run(id, run.phase, 0, Math.max(0, now - run.at), 0, 0, 0, 0);
        insights.recordTime(id, run.phase, run.at, now);
        const evidence = status === 'failed'
            ? JSON.stringify(recentEvidence.all(id).map(row => ({ ...row, data: JSON.parse(row.data) }))) : null;
        db.query(`UPDATE audit_runs SET ended_at = ?, status = ?, exit_code = ?,
            failure_phase = CASE WHEN ? = 'failed' THEN COALESCE(failure_phase, ?) ELSE NULL END,
            failure_step = CASE WHEN ? = 'failed' THEN COALESCE(failure_step, ?) ELSE NULL END, failure_evidence = ? WHERE id = ?`)
            .run(now, status, exitCode, status, run.phase, status, run.pendingCheck ?? 'worker-exited', evidence, id);
        active.delete(id);
    });

    const appendPlanFinish = db.transaction((record: PlanFinishRecord) => {
        let id = record.runId;
        if (!id) {
            if (!record.bot || !record.preflight) return;
            const key = createHash('sha256').update(JSON.stringify([record.bot, record.planRevision, record.stepIndex, record.at])).digest('hex');
            id = record.completionId ?? `${key.slice(0, 8)}-${key.slice(8, 12)}-${key.slice(12, 16)}-${key.slice(16, 20)}-${key.slice(20, 32)}`;
            db.query(`INSERT OR IGNORE INTO audit_runs (id, bot, task, started_at, ended_at, status)
                VALUES (?, ?, ?, ?, ?, 'plan-check')`).run(id, record.bot, record.task, record.at, record.at);
        }
        if (!db.query('SELECT 1 FROM audit_runs WHERE id = ?').get(id)) {
            if (record.completionId && record.at >= clock() - auditRetentionDays * auditDay) throw new Error('The plan finish run is unavailable.');
            return;
        }
        if (record.completionId && !db.query('INSERT OR IGNORE INTO audit_plan_finishes (id, run_id) VALUES (?, ?)')
            .run(record.completionId, id).changes) return;
        const data: AuditEvent = { kind: 'milestone', name: record.preflight && record.completionId ? 'plan-check' : 'plan-step-finished',
            completionId: record.completionId, condition: record.finish.type,
            target: record.finish, observed: record.observed, evidenceSource: record.source, observedAt: record.at,
            items: record.items, stepIndex: record.stepIndex, planRevision: record.planRevision,
            ...(record.preflight && { preflight: true }) };
        if (!record.completionId && db.query('SELECT 1 FROM audit_events WHERE run_id = ? AND name = ?').get(id, data.name)) return;
        if (active.has(id)) append(id, data);
        else {
            const last = db.query<{ phase: string }, [string]>('SELECT phase FROM audit_events WHERE run_id = ? ORDER BY id DESC LIMIT 1').get(id);
            insert.run(id, record.preflight ? record.at : clock(), last?.phase ?? (record.preflight ? 'preflight' : 'startup'),
                data.kind, data.name, encode(data, []));
            count.run(id);
        }
    });

    function recordPlanFinish(record: PlanFinishRecord) {
        appendPlanFinish(record);
    }

    return { begin, append, appendBatch, finish, history, recordPlanFinish, prune, close: () => db.close() };
}

export type DashboardAudit = ReturnType<typeof dashboardAudit>;
