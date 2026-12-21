import { expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { dashboardAudit } from './dashboard-audit';
import { createPlanManager, type Plan } from './dashboard-plan-runner';
import { collectEvents, historyFor, observeMilestones } from './dashboard-milestones';
import { parseSteps } from './dashboard-plan';
import { activeAction, planMilestones } from './dashboard-plan-stages';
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
                const stages = planMilestones(data, {bank:stock,pack:stock,gear:stock,rules}, () => '');
                expect(stages.map(s => s.key)).toEqual(['quest:rune-mysteries','strike','law-quests','runecraft','active-0']);
                expect(stages[0]).toMatchObject({title:'Unlock rune essence mining',state:'Completed',percent:'100%',
                    children:[{title:'Rune Mysteries',state:'Completed',percent:'100%'}]});
                expect(stages[1]).toMatchObject({title:'Train Magic to 45',percent:'100%'});
                expect(JSON.stringify(refreshed.history)).toContain('Craft Mind runes');
                expect(JSON.stringify(stages)).not.toContain('crafted');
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
        const rows = planMilestones({catalog:planCatalog,plan},{},() => 'Verified finish');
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
    expect(h.rows).toMatchObject([{title:'Craft Mind runes',state:'Planned'},
        {title:'1 × Bread'}, {title:'Mine coal',count:5}]);
});

test('a prior verified bank goal survives a new cycle, stock depletion and a blocked step', () => {
    const step = {task:'fish-sharks-guild-cook',finish:{type:'bank-stock',quantity:2000}};
    const plan = {status:'blocked',steps:[step],index:0,repeat:{type:'forever'},cycles:1,
        history:{0:{rows:[],completions:1,finish:{finish:step.finish,observed:2011}}}};
    const rows = planMilestones({catalog:planCatalog,plan},{},() => 'Bank sharks');
    expect(rows[0]).toMatchObject({state:'Completed',percent:'100%'});
    expect(rows[0].children[0].title).toBe('2,011 banked at completion');
    expect(rows[1]).toMatchObject({state:'Blocked'});
    expect(rows[1].percent).toBeUndefined();
});

test('A Vagrant upgrades the interrupted quest, keeps journal proof through two restarts and honors journal completion', () => {
    const dir = mkdtempSync(join(process.cwd(), '.nested-test-'));
    try {
        let clock = Date.now();
        const audit = dashboardAudit(dir, () => ++clock);
        const run = audit.begin(bot,'train-magic',null,null,[]);
        audit.append(run,{kind:'decision',name:'strike-rune-source',plan:{kind:'law-quest'}});
        audit.append(run,{kind:'decision',name:'production-prerequisite',work:{task:'death-plateau'}});
        const goal = '10 × Bread';
        for (let i=0; i<3; i++)
            audit.append(run,{kind:'decision',name:'requirement-source',goal,need:goal,path:[{need:goal}]});
        audit.append(run,{kind:'milestone',name:'requirement-source-outcome',goal,need:goal,remaining:0});
        audit.append(run,{kind:'milestone',name:'requirement-satisfied',goal});
        audit.append(run,{kind:'check',name:'quest-journal-read',component:8438,status:'in-progress',
            outcome:'complete',tail:'I gave Tenzing the ten loaves'});
        const end = audit.history.events(run,0).at(-1)!;
        audit.finish(run,1,false);
        const resumed = audit.begin(bot,'train-magic',null,null,[]);
        audit.append(resumed,{kind:'decision',name:'strike-rune-source',plan:{kind:'law-quest'}});
        audit.append(resumed,{kind:'decision',name:'production-prerequisite',work:{task:'death-plateau'}});
        const latest = audit.history.events(resumed,0).at(-1)!;
        audit.close();
        const steps = parseSteps([{task:'train-magic',finish:{type:'level',skill:'Magic',level:99}}]);
        const plan: Plan = {bot,steps,index:0,revision:'blocked',elapsedMs:0,status:'blocked',
            history:{0:{cursor:{run:resumed,id:latest.id},parent:'law-quests',rows:[
                {title:'Magic 45',image:'Magic',at:1},
                {title:'Death Plateau',state:'No longer required',image:'Quests',parent:'law-quests',at:2},
                {title:goal,image:'inventory',parent:'law-quests',at:end.at},
                {title:'Death Plateau',state:'Running',image:'Quests',parent:'law-quests',at:latest.at},
            ]}}};
        createPlanManager(dir,never).close();
        const db = new Database(join(dir,'activity-plans.sqlite'));
        db.query('INSERT INTO activity_plan VALUES (?,?)').run(bot,JSON.stringify(plan));
        for (let i=0;i<4;i++) {
            const log = dashboardAudit(dir);
            const manager = createPlanManager(dir,never,undefined,log.recordPlanFinish,log.history);
            manager.restore();
            for (let j=0;j<2;j++) {
                const saved = manager.get(bot)!;
                const data = {catalog:planCatalog,plan:saved,observed:i ? {} : {quests:{8438:'in-progress',191:'not-started'}}};
                const rows = planMilestones(data,{bank:stock,pack:stock,gear:stock,rules},() => '');
                const law = rows.find(row => row.key === 'law-quests')!;
                expect(law.state).toBe(i===3 ? 'Planned' : 'Blocked');
                expect(law.children).toHaveLength(3);
                expect(law.children[0]).toMatchObject({title:'Death Plateau',...(i===3 ? {percent:'100%'} : {status:'Blocked'}),
                    children:expect.arrayContaining([expect.objectContaining({title:'Deliver Tenzing’s supplies',percent:'100%'})])});
                expect(JSON.stringify(saved.history)).toContain(goal);
                expect(JSON.stringify(rows)).not.toContain(goal);
                expect(law.children[2]).toMatchObject({title:'Troll Stronghold',status:i ? 'No reading' : 'Planned'});
                expect(rows[1].percent).toBe('100%');
            }
            const saved = manager.get(bot)!;
            manager.close();
            log.close();
            if (i===2) {
                observeMilestones(saved,{inGame:true,player:{},questJournal:{8438:'complete'}} as unknown as BotWorldState);
                db.query('UPDATE activity_plan SET data=?').run(JSON.stringify(saved));
            }
            const events = new Database(join(dir,'activity-audit.sqlite'));
            events.exec('DELETE FROM audit_events');
            events.close();
        }
        db.close();
    } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('shared quests keep recursive supply paths, retry safely and retain proof after handoff', () => {
    const quest = {type:'quest',task:'druidic-ritual'};
    const data = {catalog:planCatalog,plan:{index:0,status:'running',steps:[
        {task:'train-herblore',finish:{type:'level',skill:'Herblore',level:20}},
        {task:'train-magic',requirements:[quest],finish:{type:'level',skill:'Magic',level:20}},
    ],history:{0:historyFor({index:0} as Plan)}}};
    const h = data.plan.history[0];
    h.cursor = {run:'provider',id:0};
    const feed = (event:object) => collectEvents(h,{previous:()=>undefined,events:(_,id) =>
        [{id:id+1,at:id+1,data:JSON.stringify({kind:'decision',...event})}]});
    const rows = () => planMilestones(data,{},() => '');
    feed({name:'production-prerequisite',work:{task:quest.task}});
    const source = {name:'requirement-source',goal:'1 × Meat',path:[{need:'1 × Meat'},{need:'3 × Coins'}]};
    feed(source);
    feed(source);
    for (const state of ['Running','Paused','Blocked']) {
        data.plan.status = state.toLowerCase();
        expect(rows()[0]).toMatchObject({state,children:[{title:'Druidic Ritual',status:state}]});
        expect(activeAction(h)).toBe('3 × Coins');
        expect(JSON.stringify(rows())).not.toContain('Meat');
    }
    data.plan.status = 'running';
    feed({kind:'milestone',name:'requirement-source-outcome',need:'3 × Coins',goal:source.goal,remaining:0});
    feed({kind:'milestone',name:'requirement-satisfied',goal:source.goal});
    expect(rows()[0].children[0]).toMatchObject({status:'Running',stageCount:4});
    expect(rows()[0].children[0].children.every((c:{status:string}) => c.status === 'Planned')).toBe(true);
    feed({kind:'milestone',name:'production-prerequisite-confirmed',task:quest.task});
    expect(rows()[0]).toMatchObject({percent:'100%',children:[{percent:'100%',children:[{percent:'100%'},{percent:'100%'}]}]});
    expect(JSON.stringify(rows())).not.toContain('No longer required');
});

test('only confirmed planner access or a zero Law deficit waives quests, never a handoff or missing reading', () => {
    const steps = [{task:'train-magic',finish:{type:'level',skill:'Magic',level:99}}];
    const plan = {steps,index:0,status:'running'};
    const observed = {levels:{Magic:46,Runecraft:36},experience:{Magic:25237,Runecraft:12437},
        quests:{8438:'in-progress',191:'not-started'}};
    const data = {catalog:planCatalog,plan,observed};
    const full = {items:[{id:563,count:1000}]};
    expect(planMilestones(data,{bank:full,pack:stock,gear:stock,rules})[2].state).toBe('No longer required');
    expect(planMilestones(data,{bank:null,pack:stock,gear:stock,rules})[2].state).toBe('In progress');
    const history = {0:{rows:[{title:'Death Plateau',state:'Running',image:'Quests',parent:'law-quests'}]}};
    const busy = {...data,plan:{...plan,history,status:'blocked'}};
    expect(planMilestones(busy,{bank:full,pack:stock,gear:stock,rules},() => '')[2].state).toBe('Blocked');
});
