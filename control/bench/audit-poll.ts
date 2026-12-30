// Run in each checkout with bun control/bench/audit-poll.ts.
// Populate interleaved long-running plans before timing the production reader.
import { Database } from 'bun:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dashboardAudit } from '../dashboard-audit';

const directory = mkdtempSync(join(tmpdir(), 'audit-poll-'));
const audit = dashboardAudit(directory);
const db = new Database(join(directory, 'activity-audit.sqlite'));
try {
    const runs = Array.from({length: 14}, (_, i) => audit.begin('Bench' + i, 'pickpocket-knights', null, null, []));
    const insert = db.query(`INSERT INTO audit_events(run_id,at,phase,kind,name,data)
        VALUES (?,1,'thieving-pickpocket','action','pickpocket',?)`);
    const data = JSON.stringify({ name: 'pickpocket', data: 'X'.repeat(420) });
    const seed = db.transaction((count: number) => {
        for (let i = 0; i < count; i++) for (const run of runs) insert.run(run, data);
    });
    let previous = 0;
    for (const events of [1000, 5000, 15000]) {
        seed(events - previous);
        previous = events;
        const times: number[] = [];
        for (let round = 0; round < 8; round++) {
            const start = process.cpuUsage();
            for (const run of runs) {
                if (audit.history.events(run, 0).length) throw Error('Unexpected milestone');
            }
            const { user, system } = process.cpuUsage(start);
            if (round) times.push((user + system) / 1000);
        }
        console.log({ events, runs: runs.length, medianCpuMs: times.sort((a,b) => a-b)[3] });
    }
} finally {
    db.close();
    audit.close();
    rmSync(directory, { recursive: true, force: true });
}
