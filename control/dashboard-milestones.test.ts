import { expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { dashboardAudit } from './dashboard-audit';
import { createPlanManager, type Plan } from './dashboard-plan-runner';
import { collectEvents, historyFor, observeMilestones } from './dashboard-milestones';
import { parseSteps } from './dashboard-plan';
import { magicStages, planMilestones } from './dashboard-plan-stages';
import { planCatalog } from './dashboard-task-catalog';
import type { BotWorldState } from '../sdk/types';

const bot = 'A Vagrant';
const never = async () => { throw Error('Unexpected game launch'); };
const stock = {availability:'live',items:[]};
const rules = {rate:25,members:true};

test('A Vagrant retains verified batches after consumption, refresh, audit eviction and two manager restarts', () => {
    const dir = mkdtempSync(join(process.cwd(), '.progress-test-'));
    try {
        const audit = dashboardAudit(dir);
        const run = audit.begin(bot,'train-magic',null,null,[]);
        audit.append(run,{kind:'worker',name:'task-started',planned:true});
        for (const [rune,essenceUsed,runesCrafted] of [['Mind',17,51],['Air',14,56]] as const) {
            audit.append(run,{kind:'decision',name:'strike-rune-source',plan:{kind:'craft',rune:rune.toLowerCase()}});
            audit.append(run,{kind:'milestone',name:'runecraft-batch-confirmed',rune,essenceUsed,runesCrafted});
        }
        audit.close();
        const steps = parseSteps([{task:'train-magic',finish:{type:'level',skill:'Magic',level:99}}]);
        const plan: Plan = {bot,steps,index:0,revision:'active',elapsedMs:0,status:'running',work:{...steps[0]!,inserted:false}};
        createPlanManager(dir,never).close();
        const db = new Database(join(dir,'activity-plans.sqlite'));
        db.query('INSERT INTO activity_plan VALUES (?,?)').run(bot,JSON.stringify(plan));
        for (let i=0; i<3; i++) {
            const log = dashboardAudit(dir);
            const manager = createPlanManager(dir,never,undefined,log.recordPlanFinish,log.history);
            manager.restore(() => true);
            const saved = manager.get(bot)!;
            expect(saved.status).toBe('paused');
            expect(collectEvents(historyFor(saved),log.history)).toBe(false);
            for (let j=0;j<2;j++) {
                const refreshed = manager.get(bot)!;
                const data = {catalog:planCatalog,plan:refreshed,observed:i ? {} : {
                    quests:{7335:'complete'},
                    levels:{Magic:46,Runecraft:36},experience:{Magic:25237,Runecraft:12437},
                }};
                const stages = planMilestones(data, magicStages(data,stock,stock,stock,rules), () => '');
                expect(stages.map(s => s.key)).toEqual(['quest:rune-mysteries','strike','law-quests','runecraft','laws','camelot']);
                expect(stages[0]).toMatchObject({title:'Unlock rune essence mining',state:'Completed',percent:'100%',
                    children:[{title:'Rune Mysteries',state:'Completed',percent:'100%'}]});
                expect(stages[1]).toMatchObject({title:'Train Magic to 45',percent:'100%'});
                expect(stages[1].children).toMatchObject([
                    {title:'Craft Mind runes',label:'51 crafted',percent:'100%'},
                    {title:'Craft Air runes',label:'56 crafted',percent:'100%'},
                ]);
                expect(stages.flatMap(s => s.children).filter(c => c.title === 'Rune Mysteries')).toHaveLength(1);
            }
            manager.close();
            log.close();
            observeMilestones(saved,{inGame:true,player:{},questJournal:{7335:'complete'},skills:[{name:'Magic',baseLevel:46}]} as unknown as BotWorldState);
            db.query('UPDATE activity_plan SET data=?').run(JSON.stringify({...saved,status:'running'}));
            const events = new Database(join(dir,'activity-audit.sqlite'));
            events.exec('DELETE FROM audit_events');
            events.close();
        }
        db.close();
    } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('completed steps stay at 100% across the activity catalog, including the last step', () => {
    for (const meta of planCatalog) {
        const step = {task:meta.id,finish:{type:'complete'}};
        const plan = {status:'complete',steps:[step],index:1};
        const rows = planMilestones({catalog:planCatalog,plan},[],() => 'Verified finish');
        expect(rows[0]).toMatchObject({title:meta.label,percent:'100%',state:'Completed'});
    }
});

test('superseded decisions do not earn completion and retries do not double count', () => {
    const plan: Plan = {bot,steps:[],index:0,status:'running',revision:'test',elapsedMs:0};
    const h = historyFor(plan);
    h.cursor = {run:'only-this-run',id:0};
    const log = [
        {kind:'decision',name:'strike-rune-source',plan:{kind:'craft',rune:'mind'}},
        {kind:'decision',name:'strike-rune-source',plan:{kind:'ready'}},
        {kind:'decision',name:'requirement-source',goal:'1 × Bread'},
        {kind:'milestone',name:'requirement-satisfied',goal:'1 × Bread'},
        {kind:'milestone',name:'mining-product-confirmed',resource:'coal',quantity:2},
        {kind:'milestone',name:'mining-product-confirmed',resource:'coal',quantity:3},
    ].map((e,i) => ({id:i+1,at:i,data:JSON.stringify(e)}));
    const reader = {previous:()=>undefined,events:(run:string,after:number) =>
        run === 'only-this-run' ? log.filter(e => e.id > after) : []};
    expect(collectEvents(h,reader)).toBe(true);
    expect(collectEvents(h,reader)).toBe(false);
    expect(h.rows).toMatchObject([{title:'Craft Mind runes',state:'No longer required'},
        {title:'1 × Bread'}, {title:'Mine coal',count:5}]);
});

test('a prior verified bank goal survives a new cycle, stock depletion and a blocked step', () => {
    const step = {task:'fish-sharks-guild-cook',finish:{type:'bank-stock',quantity:2000}};
    const plan = {status:'blocked',steps:[step],index:0,repeat:{type:'forever'},cycles:1,
        history:{0:{rows:[],completions:1,finish:{finish:step.finish,observed:2011}}}};
    const rows = planMilestones({catalog:planCatalog,plan},[],() => 'Bank sharks');
    expect(rows[0]).toMatchObject({state:'Completed',percent:'100%'});
    expect(rows[0].children[0].title).toBe('2,011 banked at completion');
    expect(rows[1]).toMatchObject({state:'Blocked'});
    expect(rows[1].percent).toBeUndefined();
});
