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
import { journalEvidence, journals, normalizeJournal, questMilestones, questRoutes, questStages } from './quest-progress';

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
            expect(active.filter(row => row.state === 'Running').map(row => row.key)).toEqual(['active-0']);
            // A real provider takes ownership irrespective of the parent finish mode.
            const target = {type:'level',skill:'Agility',level:23};
            const work = {task:'train-agility-gnome',finish:target,inserted:true};
            const delegated = JSON.parse(JSON.stringify({...data.plan,work,steps:[{...step,requirements:[target]}]}));
            const result = planMilestones({...data,plan:delegated},{rules},label);
            expect(result.at(-1).state).toBe('Planned');
            expect(result.at(-1).children.filter((child:{status?:string}) => child.status === 'Running')
                .map((child:{key:string}) => child.key)).toEqual(['level:Agility:23']);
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

test('every quest previews its route, advances one objective at a time and closes only with game proof', () => {
    expect(Object.keys(questRoutes).sort()).toEqual(Object.keys(journals).sort());
    for (const [id,route] of Object.entries(questRoutes)) {
        const journal = journals[+id]!;
        const ids = route.steps.flatMap(step => typeof step === 'string' ? [step] : step.ids);
        expect([...ids,...route.optional].sort()).toEqual(journal.markers.map(m => m[0]).sort());
        const preview = questStages(+id,'not-started');
        expect(preview.total).toBe(route.steps.length+2);
        expect(preview.rows.every(r => r.state === 'Planned' && !!r.title)).toBe(true);
        const keys = ['started'];
        for (const [index,step] of [...route.steps,'complete'].entries()) {
            const reading = questStages(+id,undefined,{[id]:keys});
            expect(reading.current?.number).toBe(index+2);
            expect(reading.rows.filter(r => r.state === 'Current')).toHaveLength(1);
            expect(reading.rows.filter(r => r.state === 'Planned')).toHaveLength(route.steps.length-index);
            expect(reading.rows.filter(r => r.state === 'Unconfirmed')).toHaveLength(0);
            keys.push(...(typeof step === 'string' ? [step] : step.mode === 'any' ? step.ids.slice(0,1) : step.ids));
        }
        const completed = questStages(+id,undefined,{[id]:keys});
        expect(completed.rows.every(r => r.state === 'Completed')).toBe(true);
        expect(completed.current).toBeUndefined();
    }
});

test('missing pages, parallel objectives and alternate paths do not create false completion', () => {
    const missing = questStages(191,'in-progress',{191:['stronghold']});
    expect(missing.rows.find(r => r.id === 'champion')?.state).toBe('Unconfirmed');
    expect(missing.current?.title).toBe('Enter the prison');
    const group = questStages(7383,'in-progress',{7383:['wormbrain','maze']});
    expect(group.current?.detail).toBe('2 / 3 confirmed');
    expect(group.current?.parts?.find(p => p.id === 'mine')?.done).toBe(false);
    for (const path of ['phoenix','blackarm']) {
        const branch = questStages(7345,'in-progress',{7345:[path]});
        expect(branch.current?.id).toBe('search');
        expect(branch.rows.filter(r => r.state === 'Planned').map(r => r.id)).toEqual(['museum','complete']);
    }
});

test('A Vagrant shows the prison objective and future hand-in after reload, pause or a block', () => {
    const steps = [{task:'train-magic',finish:{type:'level',skill:'Magic',level:99}}];
    const history = {0:{rows:[{task:'troll-stronghold',title:'Troll Stronghold',state:'Running'}]}};
    const questEvidence = {8438:['complete'],191:['started','champion','stronghold']};
    for (const status of ['running','blocked','paused']) {
        const plan = JSON.parse(JSON.stringify({status,steps,index:0,history,questEvidence}));
        const phase = 'Get the prison key from a Troll General';
        const rows = planMilestones({plan,catalog:planCatalog},{rules:{rate:25,members:true},phase});
        const law = rows.find(r => r.key === 'law-quests')!;
        expect(law.percent).toBe('50.0%');
        expect(law.detail).toContain('Stage 4 of 6 · Enter the prison');
        const troll = law.children.at(-1);
        expect(troll.children.slice(0,3).map((c:{percent:string}) => c.percent)).toEqual(['100%','100%','100%']);
        expect(troll.children[3].status.toLowerCase()).toBe(status);
        expect(troll.children[3].detail).toBe(status === 'running' ? phase : '');
        expect(troll.children.slice(-2)).toMatchObject([
            {title:'Free Godric',status:'Planned'},{title:'Report Godric’s rescue to Dunstan',status:'Planned'},
        ]);
    }
});

test('Yanille lockpicks exposes a bank-total Managed finish with deposited output', async () => {
    const { parseSteps, atFinishPoint } = await import('./dashboard-plan');
    const { bankStockObservation } = await import('./dashboard-supply-finish');
    const meta = planCatalog.find(m => m.id === 'yanille-lockpicks')!;
    expect(meta).toMatchObject({ category: 'Agility', finishModes: ['bank-stock'], bankStockIds: [1523],
        finishAt: { bank: 'yanille', depositOutput: true } });
    const [step] = parseSteps([{ task: meta.id, finish: { type: 'bank-stock', quantity: 66 } }]);
    const work = { task: step!.task, finish: step!.finish, inserted: false };
    expect(work.finish).toEqual({ type: 'bank-stock', quantity: 66 });
    const state = { player: { worldX: 2615, worldZ: 9571, level: 0 }, inventory: [] } as unknown as import('../sdk/types').BotWorldState;
    expect(atFinishPoint(work, state)).toBe(false);
    Object.assign(state.player!, { worldX: 2612, worldZ: 3093 });
    state.inventory = [{ id: 1523, count: 1 } as typeof state.inventory[number]];
    expect(atFinishPoint(work, state)).toBe(false);
    state.inventory = [];
    expect(atFinishPoint(work, state)).toBe(true);
    const proof = { kind: 'milestone', name: 'mining-bank-target-confirmed', target: 66, banked: 66, item: 1523 };
    expect(bankStockObservation(proof, 66, meta.bankStockIds)).toEqual({ observed: 66, items: [1523] });
    expect(bankStockObservation({ ...proof, banked: 65 }, 66, meta.bankStockIds)).toBeUndefined();
});
