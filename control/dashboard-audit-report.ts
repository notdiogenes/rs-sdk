import { explainGrove, explainMining, explainRune, explainSignal, explainStaff, explainTool } from './activity-explanations';
import type { Database } from 'bun:sqlite';
import { auditDay, auditKinds, auditRetentionDays, safeAuditName } from './dashboard-audit-schema';
import { readDashboardAuditInsights } from './dashboard-audit-insights-report';

export function auditDashboardLocation(searchParams: URLSearchParams) {
    const dashboard = new URLSearchParams({ audit: '1' });
    for (const key of ['bot', 'task', 'run', 'phase', 'mode', 'days', 'before', 'limit', 'revision',
        'baseline', 'event', 'kind', 'operation', 'runPhase']) {
        const value = searchParams.get(key);
        if (value) dashboard.set(key, value);
    }
    return '/bots?' + dashboard;
}

export function readDashboardAudit(db: Database, now: number, params: URLSearchParams) {
    const bot = params.get('bot');
    const task = params.get('task');
    const id = params.get('run');
    const through = params.get('phase');
    const revision = params.get('revision')?.toLowerCase() || null;
    const mode = params.get('mode') ?? 'runs';
    const bounded = (name: string, fallback: number, minimum: number, maximum: number) => {
        const n = params.has(name) ? Number(params.get(name)) : fallback;
        if (!Number.isSafeInteger(n) || n < minimum || n > maximum) throw new Error(`Invalid ${name}`);
        return n;
    };
    const limit = bounded('limit', 50, 1, 100);
    const days = bounded('days', 7, 1, auditRetentionDays);
    const before = bounded('before', Number.MAX_SAFE_INTEGER, 1, Number.MAX_SAFE_INTEGER);
    if (bot && !/^[a-z0-9][a-z0-9 ]{0,11}$/i.test(bot)) throw new Error('Invalid bot');
    if (task && !safeAuditName.test(task)) throw new Error('Invalid task');
    if (through && !safeAuditName.test(through)) throw new Error('Invalid phase');
    if (id) {
        if (!/^[a-f0-9-]{36}$/i.test(id)) throw new Error('Invalid run');
        if (mode === 'progression') {
            // The selected inspector needs decisions even after thousands of
            // walk/mining events. Use the (run_id,name,id) index with a fixed
            // limit per signal and keep this separate from general audit paging.
            if (!bot) throw new Error('Progression needs a bot');
            const run = db.query<{id:string;task:string;revision:string},[string,string]>(
                'SELECT id, task, revision FROM audit_runs WHERE id = ? AND bot = ?').get(id,bot);
            if (!run) return null;
            const select = db.query<{id:number;at:number;data:string},[string,string,number]>(
                'SELECT id, at, data FROM audit_events WHERE run_id = ? AND name = ? ORDER BY id DESC LIMIT ?');
            const signals = ['wind-strike-demand','camelot-demand','strike-rune-source','requirement-source',
                'mining-site-selected','mining-bank-target-progress','mining-bank-target-confirmed',
                'mining-upgrade','mining-upgrade-skipped','supply-shop-purchase','magic-talisman-hunt',
                'mining-product-confirmed','runecraft-batch-confirmed','magic-training-teleport','air-staff-purchased',
                'fleet-activity','woodcutting-grove','woodcutting-respawn','woodcutting-ranked-groves','woodcutting-switch-grove','production-prerequisite',
                'requirement-source-skipped','requirement-source-outcome','requirement-satisfied','cooking-batch-completed'];
            // Discover script-specific events without scanning the full run. Read only
            // metadata in the bounded window, then fetch the newest payload per signal.
            const recent = db.query<{name:string},[string]>(`
                SELECT name FROM (
                    SELECT id,kind,name FROM audit_events WHERE run_id = ? ORDER BY id DESC LIMIT 512
                ) WHERE kind IN ('decision','milestone','setback','failure','phase')
                GROUP BY name ORDER BY MAX(id) DESC LIMIT 20`);

            const quote = db.query<{id:number;data:string},[string,string,number]>(
                'SELECT id,data FROM audit_events WHERE run_id = ? AND name = ? AND id < ? ORDER BY id DESC LIMIT 1');
            // Only associate decisions that precede the action in this launch.
            // A new choice invalidates the previous one, even if the item matches.
            function previousEvent(launch:string, before:number, ...names:string[]) {
                const found=names.map(name=>quote.get(launch,name,before))
                    .sort((a,b)=>(b?.id ?? 0)-(a?.id ?? 0))[0];
                if (!found) return;
                const data=JSON.parse(found.data);
                return data && !data.truncated ? {id:found.id,data} : undefined;
            }
            const read = (launch:string) => [...new Set([...signals, ...recent.all(launch).map(e=>e.name),
                'quest-journal-read'])]
                .flatMap(name => select.all(launch,name,name === 'quest-journal-read' ? 12 : name === 'supply-shop-purchase' || name === 'runecraft-batch-confirmed' ? 8 : 1))
                .sort((a,b) => a.id-b.id).map(({id,at,data}) => ({id,at,data:JSON.parse(data)}))
                .filter(row => row.data && !row.data.truncated)
                .map(row => {
                    const d=row.data;
                    const prior=(...names:string[])=>previousEvent(launch,row.id,...names);
                    const demand=['wind-strike-demand','camelot-demand'];
                    const explained=(explanation:unknown)=>explanation ? {...row,explanation} : row;
                    if (d.name==='runecraft-batch-confirmed') {
                        const choice=prior('strike-rune-source','runecraft-batch-confirmed',...demand);
                        const plan=choice?.data.plan;
                        if (!choice || typeof d.rune!=='string' || plan?.essence!==d.essenceUsed || !d.essenceUsed ||
                            !(plan.kind==='craft' && plan.rune===d.rune.toLowerCase() ||
                              plan.kind==='law-batch' && d.rune==='Law')) return explained(explainSignal(d));
                        const order=previousEvent(launch,choice.id,...demand);
                        if (!order) return explained(explainSignal(d));
                        const {rc,bootstrap,worn}=order.data;
                        return {...row,data:{...d,decision:{rc,bootstrap,worn}},
                            explanation:explainRune(d.rune,order.data,d) ?? explainSignal(d)};
                    }
                    if (d.name==='woodcutting-grove') {
                        const ranking=prior('woodcutting-ranked-groves');
                        const left=prior('woodcutting-switch-grove');
                        if (ranking && ranking.data.tree===d.tree && ranking.data.mode===d.mode)
                            return explained(explainSignal(d) ?? explainGrove(d.grove,ranking.data,
                                left && left.id>ranking.id ? left.data : undefined));
                    }
                    if (d.name==='mining-bank-target-progress' || d.name==='mining-bank-target-confirmed')
                        return explained(explainSignal(d) ?? explainMining(d,prior(...demand)?.data));
                    if (d.name!=='supply-shop-purchase') return explained(explainSignal(d));
                    const staff=d.itemId===1381;
                    const q=staff ? prior(...demand) : prior('mining-upgrade','mining-upgrade-skipped');
                    if (!q || !(staff ? q.data.buy : q.data.name==='mining-upgrade' && q.data.id===d.itemId))
                        return explained(explainSignal(d));
                    return {...row,decision:q.data,explanation:explainSignal(q.data) ??
                        (staff ? explainStaff(q.data) : explainTool(q.data))};
                });
            // A safe restart replaces the cursor. Match retained milestones by
            // exact event, timestamp, bot and activity, never just the last run.
            const previous = new Set<string>();
            for (const [key,name] of [['staffAt','air-staff-purchased'],['minedAt','mining-product-confirmed']] as const) {
                if (!params.has(key)) continue;
                const at = bounded(key,0,1,Number.MAX_SAFE_INTEGER);
                const match = db.query<{id:string},[string,string,string,number,number,string,number]>(`
                    SELECT r.id FROM audit_runs r WHERE r.bot = ? AND r.task = ?
                    AND r.started_at < (SELECT started_at FROM audit_runs WHERE id = ?) AND r.started_at <= ? AND r.ended_at >= ?
                    AND EXISTS (SELECT 1 FROM audit_events e WHERE e.run_id = r.id AND e.name = ? AND e.at = ?)
                    ORDER BY r.started_at DESC LIMIT 1`).get(bot,run.task,id,at,at,name,at);
                if (match) previous.add(match.id);
            }
            return {run,evidence:read(id),prior:Array.from(previous,launch => ({run:launch,evidence:read(launch)}))};
        }
        const event = params.get('event');
        const kind = params.get('kind');
        const operation = params.has('operation') ? bounded('operation', 0, 1, Number.MAX_SAFE_INTEGER) : null;
        if (event && !safeAuditName.test(event)) throw new Error('Invalid event');
        if (kind && kind !== 'key' && !auditKinds.has(kind)) throw new Error('Invalid kind');
        const row = db.query<{ failure_evidence: string | null; details_available: number }, [string, string | null, string | null]>(
            `SELECT *, (SELECT COUNT(*) FROM audit_events WHERE run_id = audit_runs.id) AS details_available
            FROM audit_runs WHERE id = ? AND (? IS NULL OR bot = ?)`).get(id, bot, bot);
        if (!row) return null;
        const { failure_evidence, ...run } = row;
        const conditions = ['run_id = ?'];
        const values: Array<string | number> = [id];
        if (operation !== null) {
            conditions.push(`(json_extract(data, '$.operationId') = ? OR json_extract(data, '$.parentOperationId') = ?
                OR json_extract(data, '$.operationId') IN (
                    SELECT json_extract(data, '$.operationId') FROM audit_events
                    WHERE run_id = ? AND json_extract(data, '$.parentOperationId') = ?
                ))`);
            values.push(operation, operation, id, operation);
        } else {
            if (through) { conditions.push('phase = ?'); values.push(through); }
            if (event) { conditions.push('name = ?'); values.push(event); }
            if (kind === 'key') {
                conditions.push(`(kind IN ('phase', 'result', 'setback', 'failure', 'milestone')
                    OR (kind = 'task-event' AND name IN ('toolkit-planner-cold-started', 'toolkit-planner-cold-finished',
                        'toolkit-planner-shared-route')))`);
            } else if (kind) { conditions.push('kind = ?'); values.push(kind); }
        }
        const where = conditions.join(' AND ');
        const matchingEvents = conditions.length > 1
            ? db.query<{ count: number }, Array<string | number>>(`SELECT COUNT(*) AS count FROM audit_events WHERE ${where}`).get(...values)!.count
            : run.details_available;
        const detail = db.query<{ id: number; at: number; phase: string; kind: string; name: string; data: string }, Array<string | number>>(
            `SELECT id, at, phase, kind, name, data FROM audit_events WHERE ${where} AND id < ? ORDER BY id DESC LIMIT ?`)
            .all(...values, before, limit + 1);
        return { run, phases: db.query('SELECT * FROM audit_phases WHERE run_id = ? ORDER BY phase').all(id),
            signals: db.query<{ evidence: string | null }, [string]>(`SELECT s.*, m.elapsed_ms, m.xp_gained,
                m.coins_gained, m.hp_lost FROM audit_signals s LEFT JOIN audit_attempt_metrics m USING(run_id, phase, kind, name)
                WHERE s.run_id = ? ORDER BY s.phase, s.kind, s.name`)
                .all(id).map(row => ({ ...row, evidence: row.evidence && JSON.parse(row.evidence) })),
        matchingEvents, failureEvidence: failure_evidence ? JSON.parse(failure_evidence) : [],
            nextBefore: detail.length > limit ? detail[limit - 1]?.id : null,
            events: detail.slice(0, limit).reverse().map(row => ({ ...row, data: JSON.parse(row.data) })) };
    }
    const since = now - days * auditDay;
    if (revision && !/^[0-9a-f]{7,40}$/.test(revision)) throw new Error('Invalid revision');
    if (mode === 'insights') {
        const baseline = params.get('baseline')?.toLowerCase();
        if (baseline && (!/^[0-9a-f]{7,40}$/.test(baseline) || !revision ||
            revision.startsWith(baseline) || baseline.startsWith(revision))) throw new Error('Invalid baseline');
        const scope = { since, bot, task, phase: through, revision };
        const report = readDashboardAuditInsights(db, scope);
        return baseline ? { ...report, baseline: readDashboardAuditInsights(db, { ...scope, revision: baseline }) } : report;
    }
    const scope = 'r.started_at >= ? AND (? IS NULL OR r.bot = ?) AND (? IS NULL OR r.task = ?) AND (? IS NULL OR r.revision LIKE ?)';
    const filters = [since, bot, bot, task, task, revision, revision && revision + '%'] as const;
    if (mode === 'summary') {
        const outcome = `CASE WHEN r.status = 'failed' AND r.failure_phase <> p.phase THEN 'before-failure'
            WHEN r.status = 'failed' THEN 'failure-phase' ELSE r.status END`;
        const totals = db.query(`SELECT r.task, r.revision, p.phase, p.strategy, ${outcome} AS run_outcome,
            COUNT(*) AS runs, COUNT(DISTINCT r.bot) AS bots, SUM(p.visits) AS visits,
            SUM(p.duration_ms) AS duration_ms, MAX(p.duration_ms) AS max_duration_ms,
            SUM(p.actions) AS actions, SUM(p.dispatch_failures) AS dispatch_failures,
            SUM(p.timeouts) AS timeouts, SUM(p.setbacks) AS setbacks
            FROM audit_phases p JOIN audit_runs r ON r.id = p.run_id
            WHERE ${scope} AND (? IS NULL OR p.phase = ?)
            GROUP BY r.task, r.revision, p.phase, p.strategy, run_outcome
            ORDER BY setbacks DESC, timeouts DESC, duration_ms DESC LIMIT ?`)
            .all(...filters, through, through, limit);
        const signals = db.query(`SELECT r.task, r.revision, s.phase, p.strategy, s.kind, s.name, SUM(s.count) AS count,
            COUNT(DISTINCT r.id) AS runs, COUNT(DISTINCT r.bot) AS bots,
            SUM(m.elapsed_ms) AS elapsed_ms, SUM(m.xp_gained) AS xp_gained, SUM(m.coins_gained) AS coins_gained, SUM(m.hp_lost) AS hp_lost,
            SUM(CASE WHEN r.status = 'succeeded' THEN s.count ELSE 0 END) AS in_successful_runs,
            SUM(CASE WHEN r.status = 'failed' AND r.failure_phase <> s.phase THEN s.count ELSE 0 END) AS before_later_failure
            FROM audit_signals s JOIN audit_runs r ON r.id = s.run_id
            JOIN audit_phases p ON p.run_id = s.run_id AND p.phase = s.phase
            LEFT JOIN audit_attempt_metrics m ON m.run_id = s.run_id AND m.phase = s.phase AND m.kind = s.kind AND m.name = s.name
            WHERE ${scope} AND (? IS NULL OR s.phase = ?) GROUP BY r.task, r.revision, s.phase, p.strategy, s.kind, s.name
            ORDER BY count DESC LIMIT ?`).all(...filters, through, through, limit);
        const breakpoints = db.query(`SELECT r.task, r.revision, r.failure_phase AS phase,
            r.failure_step AS step, r.failure_site AS site, MIN(r.failure_message) AS example_message,
            MAX(r.ended_at) AS last_seen, COUNT(*) AS runs, COUNT(DISTINCT r.bot) AS bots
            FROM audit_runs r WHERE ${scope} AND r.status = 'failed' AND (? IS NULL OR r.failure_phase = ?)
            GROUP BY r.task, r.revision, r.failure_phase, r.failure_step, r.failure_site
            ORDER BY runs DESC, last_seen DESC LIMIT ?`).all(...filters, through, through, limit);
        return { since, totals, signals, breakpoints, retentionDays: auditRetentionDays };
    }
    if (mode !== 'runs') throw new Error('Unknown audit mode');
    const runs = db.query<{ rowid: number; id: string }, [...typeof filters, number, number]>(
        `SELECT r.rowid, r.id, r.bot, r.task, r.revision, r.script_sha, r.started_at, r.ended_at, r.status,
         r.exit_code, r.failure_phase, r.failure_step, r.failure_site, r.failure_message, r.detail_count
         FROM audit_runs r WHERE ${scope} AND r.rowid < ? ORDER BY r.rowid DESC LIMIT ?`)
        .all(...filters, before, limit + 1);
    return { since, runs: runs.slice(0, limit), nextBefore: runs.length > limit ? runs[limit - 1]?.rowid : null,
        retentionDays: auditRetentionDays };
}
