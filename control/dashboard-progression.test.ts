import { expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { dashboardAudit } from './dashboard-audit';
import { coverage, journalPath } from './dashboard-progression-coverage';
import { planCatalog } from './dashboard-task-catalog';
import { planMilestones, queueChildren } from './dashboard-plan-stages';
import { progressLines } from './dashboard-progress';
import { measures, routeTasks } from './progression-spec';
import { journalEvidence, journals, normalizeJournal, questMilestones } from './quest-progress';

test('catalog audit stays current and every offered finish renders in each plan state', async () => {
    expect(await coverage()).toBe(await Bun.file(import.meta.dir + '/../docs/fleet-progression-coverage.md').text());
    const modes = new Set<string>();
    const rules = {members:true,rate:25};
    const label = (rule:{type:string}) => rule.type;
    for (const meta of planCatalog) {
        expect(meta.finishModes.length).toBeGreaterThan(0);
        for (const type of meta.finishModes) {
            modes.add(type);
            if (type === 'level') expect(meta.trains?.length).toBeGreaterThan(0);
            if (type === 'bank-stock') expect(meta.bankStockIds?.length).toBeGreaterThan(0);
            const finish = {type,skill:meta.trains?.[0],level:99,levels:{Attack:99,Defence:99},minutes:30,quantity:100};
            const step = {task:meta.id,finish};
            const data = {catalog:planCatalog,plan:{steps:[step],index:0,status:'running'}};
            const active = planMilestones(data,{rules},label);
            expect(active.at(-1).key).toBe('active-0');
            const queued = {...data,plan:{...data.plan,index:-1}};
            const lines = progressLines(queued,0,null,label);
            expect(lines.length).toBeGreaterThan(0);
            expect(lines.every(line => !line.percent)).toBe(true);
            const children = queueChildren(queued,step,meta,lines,undefined,rules);
            expect(JSON.stringify([active,children,lines])).not.toMatch(/NaN|undefined|Infinity|100%/);
            const restored = {...data,plan:{...data.plan,index:1,status:'complete'}};
            expect(planMilestones(restored,{rules},label).at(-1)).toMatchObject({state:'Completed',percent:'100%'});
        }
    }
    expect([...modes].sort()).toEqual(Object.keys(measures).sort());
    for (const id of routeTasks) expect(planCatalog.some(m => m.id === id)).toBe(true);
});

test('all quest mappings match their own game journal without inferring unobserved stages', async () => {
    const ids = planCatalog.filter(m => m.category === 'Quests').map(m => String(m.journal));
    expect(ids.sort()).toEqual(Object.keys(journals).sort());
    for (const [id,entry] of Object.entries(journals)) {
        const source = normalizeJournal(await Bun.file(import.meta.dir + '/../' + journalPath(entry.source)).text());
        const seen = new Set(['started','complete']);
        expect(questMilestones(+id,'not-started')).toEqual([]);
        expect(questMilestones(+id,'complete').map(c => c.id)).toEqual(['started','complete']);
        for (const [key,,...phrases] of entry.markers) {
            expect(seen.has(key)).toBe(false);
            seen.add(key);
            expect(phrases.length).toBeGreaterThan(0);
            for (const phrase of phrases) {
                expect(source).toContain(normalizeJournal(phrase));
                expect(journalEvidence(+id,'@str@' + phrase.replaceAll(' ','|@str@'))).toContain(key);
            }
            expect(questMilestones(+id,undefined,{[id]:[key,key]}).map(c => c.id)).toEqual(['started',key]);
        }
    }
});

test('old reads migrate once and survive eviction, failures, duplicate reports and other bots', () => {
    const dir = mkdtempSync(join(process.cwd(),'.journal-test-'));
    try {
        let log = dashboardAudit(dir);
        const run = log.begin('A Vagrant','train-magic',null,null,[]);
        const read = {kind:'check',name:'quest-journal-read',component:8438,status:'in-progress',outcome:'complete'} as const;
        log.append(run,{...read,tail:'Tenzing has given|@str@me a map of the secret way'});
        log.append(run,{...read,outcome:'failed',checkpoints:['delivery']});
        log.append(run,{...read,status:'not-started',checkpoints:['delivery']});
        log.close();
        const db = new Database(join(dir,'activity-audit.sqlite'));
        db.exec('DROP TABLE quest_evidence; DROP TABLE quest_evidence_import');
        log = dashboardAudit(dir);
        expect(log.history.quests('a vagrant')).toEqual({8438:['map','started']});
        const second = log.begin('A Pirate','death-plateau',null,null,[]);
        log.append(second,{...read,checkpoints:['drink','drink','unknown','complete']});
        log.close();
        db.exec('DELETE FROM audit_events');
        db.close();
        log = dashboardAudit(dir);
        expect(log.history.quests('A Pirate')).toEqual({8438:['drink','started']});
        expect(log.history.quests('A Vagrant')).toEqual({8438:['map','started']});
        expect(log.history.quests('A Nomad')).toEqual({});
        log.close();
    } finally { rmSync(dir,{recursive:true,force:true}); }
});
