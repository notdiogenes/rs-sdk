import { explainStaff } from './activity-explanations';
import { renderPlan } from './dashboard-roster-plan';
import { collectEvents, type StepHistory } from './dashboard-milestones';
import { expect, test } from 'bun:test';
import { planCatalog } from './dashboard-task-catalog';
import { planMilestones, queueChildren, sharedPrerequisites } from './dashboard-plan-stages';
import { progressLines } from './dashboard-progress';
import { skillXpForLevel } from '../sdk/production';

const rules = { rate:25, members:true };
const pack = { availability:'live', items:[] };
const bank = { items:[{id:1438,count:1},{id:1448,count:1},{id:558,count:146},{id:995,count:2000}] };
function model(magic = 18, rc = 20, goal = 99) {
    return { catalog:planCatalog, plan:{index:0, steps:[
        {task:'train-magic', finish:{type:'level',skill:'Magic',level:goal}}
    ]}, observed:{
        levels:{Magic:magic,Runecraft:rc,Agility:15},
        experience:{Magic:skillXpForLevel(magic),Runecraft:skillXpForLevel(rc)},
        quests:{7335:'complete',8438:'complete',191:'not-started'},
    }};
}
const reading = {bank,pack,gear:pack,rules};
const forecast = (data = model(), stock = bank) => planMilestones(data,{...reading,bank:stock});
const keys = ['strike','law-quests','runecraft','active-0'];

test('the same durable objectives survive supply changes, missing readings and inserted work', () => {
    const stages = forecast();
    expect(stages.map(s => s.key)).toEqual(['quest:rune-mysteries',...keys]);
    expect(stages[2]).toMatchObject({percent:'50.0%',children:[
        {title:'Death Plateau',image:'Quests',percent:'100%'},
        {title:'Agility 15',percent:'100%'},
        {title:'Troll Stronghold',image:'Quests',status:'Planned'}]});
    const data = model(46,36);
    data.observed.quests[191] = 'complete';
    for (const input of [reading,{rules},{...reading,pack:{availability:'stale',items:[]}},
        {...reading,gear:null},{...reading,bank:{items:[{id:563,count:999}]}}]) {
        const rows = planMilestones(data,input);
        expect(rows.map(s => s.key)).toEqual(['quest:rune-mysteries',...keys]);
        expect(rows.slice(0,3).map(s => s.percent)).toEqual(['100%','100%','100%']);
    }
    data.observed.quests[191] = '';
    expect(forecast(data)[2].detail).toBe('No reading');
});

test('short and non-member routes only present authored targets', () => {
    expect(forecast(model(45,20,46)).at(-1).title).toBe('Train Magic to 46');
    expect(planMilestones(model(),{rules:{members:false,rate:50}}).map(s => s.key)).toEqual(['active-0']);
});

test('saved steps use verified bank progress and the real finishing skill', () => {
    const step = {task:'fletch-yew-strung-longbow-bank', finish:{type:'bank-stock',quantity:10000}};
    const data = {plan:{index:0,steps:[step,step]},catalog:planCatalog};
    const meta = planCatalog.find(m => m.id === step.task);
    const lines = progressLines(data, 1, {items:[{id:855,count:2667}]}, () => '');
    const rows = queueChildren(data, step, meta, lines);
    expect(rows.at(-2)).toMatchObject({image:855,percent:'26.7%'});
    expect(rows.at(-1)).toMatchObject({image:'Fletching',detail:'7,333 remaining'});
});

test('shared catalog and custom prerequisites move once, preserving saved and queued finishes', () => {
    const quest = {type:'quest',task:'druidic-ritual'};
    const level = {type:'level',skill:'Agility',level:15};
    const first = {task:'train-herblore',requirements:[quest,level],finish:{type:'level',skill:'Herblore',level:30}};
    const second = {task:'troll-stronghold',requirements:[quest],finish:{type:'complete'}};
    const data = {catalog:planCatalog,plan:{steps:[first,second],index:0,status:'running',
        work:{task:quest.task,inserted:true}},observed:{levels:{Agility:10}}};
    const rows = planMilestones(data,{},() => 'Herblore 30');
    expect(rows.map(r => r.key)).toEqual(['quest:druidic-ritual','level:Agility:15','active-0']);
    expect(rows[0]).toMatchObject({state:'Running',children:[{title:'Druidic Ritual',status:'Running'}]});
    expect(rows[1]).toMatchObject({state:'Planned',percent:'66.7%'});
    expect(rows[2].lines[0].label).toContain('Herblore');
    const queued = queueChildren(data,second,planCatalog.find(m => m.id === second.task),[]);
    expect(queued[0]?.title).toBe('Death Plateau');
    expect(queued.at(-1)).toMatchObject({title:'Report Godric’s rescue to Dunstan',status:'Planned'});
    const history = {0:{rows:[{title:'Druidic Ritual'},{title:'Agility 15'}]}};
    const restored = planMilestones({catalog:planCatalog,plan:{steps:[first,second],index:1,history}},{},() => 'Herblore 30');
    expect(restored.map(r => r.percent)).toEqual(['100%','100%','100%',undefined]);
    expect(restored[2].children.map((c:{title:string}) => c.title)).toEqual(['Herblore 30']);
    expect(restored[3].children[0].title).toBe('Death Plateau');
    expect(restored[3].children.at(-1).status).toBe('Planned');
    expect(sharedPrerequisites({catalog:planCatalog,plan:{steps:[first]}}).size).toBe(0);
});

test('a shared unlock needs evidence, and an earlier authored quest already has its own row', () => {
    const base = model();
    const data = {...base, observed:{}};

    const rows = planMilestones(data,{rules},() => '');
    expect(rows[0]).toMatchObject({state:'Planned',detail:'No reading'});
    expect(rows[0].percent).toBeUndefined();
    expect(sharedPrerequisites(model(10,5,45),rules).size).toBe(0);
    expect(sharedPrerequisites(base,{...rules,members:false}).size).toBe(0);
    const quest = {task:'rune-mysteries',finish:{type:'complete'}};
    const plan = {steps:[quest,...base.plan.steps],index:1,status:'running'};
    const scheduled = planMilestones({...base,plan},reading,() => 'Quest complete');
    expect(scheduled.map(s => s.key)).toEqual(['done-0',...keys.slice(0,-1),'active-1']);
    expect(scheduled[0]).toMatchObject({title:'Rune Mysteries',percent:'100%'});
    expect(scheduled[1].children.some((c:{title:string}) => c.title === 'Rune Mysteries')).toBe(false);
});

test('A Vagrant retains quest progress when a later bank attempt blocks the parent', () => {
    const base = model(46,36);
    const history = {0:{rows:[
        {title:'Craft Mind runes',image:558},{title:'Craft Air runes',image:556},
        {title:'Rune Mysteries',image:'Quests'},{title:'Magic 45',image:'Magic'},
        {task:'death-plateau',title:'Death Plateau',image:'Quests'},
        {task:'troll-stronghold',title:'Troll Stronghold',image:'Quests',state:'In progress'},
    ]}};
    const plan = {...base.plan,history,status:'blocked',work:{task:'train-magic',inserted:false}};
    const rows = planMilestones({...base,plan,observed:{}},{rules});
    expect(rows.slice(0,3).map(r => r.percent)).toEqual(['100%','100%','50.0%']);
    expect(rows[2]).toMatchObject({state:'In progress'});
    expect(rows[2].children.at(-1)).toMatchObject({title:'Troll Stronghold',status:'In progress'});
    expect(rows.at(-1).state).toBe('Blocked');
});

import { explainGoals } from './dashboard-goal-work';
import { windStrikeDemand, futureMagicEssence } from '../sdk/magic-training';
import { miningComparison, miningUpgrade } from '../sdk/mining-tools';
import { miningDetour } from '../sdk/mining-detour';
import type { BotWorldState } from '../sdk/types';
import assert from 'node:assert/strict';

function wayfarer() {
    const items = (ids:number[][]) => ids.map(([id,count]) => ({id,count,name:String(id)}));
    return { player:{worldX:3185,worldZ:3436,level:0}, magicRules:rules,
        bank:{isOpen:true, items:items([[995,458362],[558,36],[556,25],[563,16]])},
        inventory:items([[1265,1]]),equipment:items([[1381,1]]),
        skills:['Magic','Runecraft','Mining'].map((name,i) => ({name,level:i===2?58:1,baseLevel:i===2?58:1,experience:0}))
    } as unknown as BotWorldState;
}

test('travel and remaining supply chain affect tool choice without changing the order', () => {
    const s = wayfarer(), target = windStrikeDemand(s,99).target;
    assert.equal(target,131);
    const future = futureMagicEssence(s,99,target);
    assert.equal(future,891);
    assert.equal(miningUpgrade(s,target,0,{travel:30})?.id,1273);
    assert.equal(miningUpgrade(s,target,0,{travel:500}),undefined);
    assert.equal(miningUpgrade(s,target,0,{travel:500,future})?.id,1271);
    assert.equal(miningUpgrade(s,target,458362,{travel:500,future}),undefined);
    assert.equal(miningUpgrade(s,target,0,{travel:Infinity,future}),undefined);
    assert.equal(futureMagicEssence(s,45,target),0);
    assert.equal(windStrikeDemand(s,99).target,131);
    s.bank.items.find(i => i.id === 563)!.count = 1000;
    assert.equal(futureMagicEssence(s,99,target),0);
    s.bank.items.find(i => i.id === 563)!.count = 16;
    Object.assign(s.skills[0]!,{baseLevel:45,level:45,experience:skillXpForLevel(45)});
    assert.equal(futureMagicEssence(s,99,347),688);
    Object.assign(s.skills[1]!,{baseLevel:54,level:54,experience:skillXpForLevel(54)});
    assert.equal(futureMagicEssence(s,99,688),0);
});

test('shop scoring counts routed turns, asymmetric return and portals without a 6400 tile jump', async () => {
    const s = wayfarer();
    const result = await miningDetour(s,[2998,9844],async (from,to) => ({
        id:1,plan:[{waypoints:[from,{x:from.x+10,z:from.z},{x:from.x+10,z:from.z+4}],
            portal:{...from,dest:to}}, {waypoints:[{x:to.x+(to.z===9844?1:7),z:to.z},to]}]
    }));
    assert.deepEqual(result,{outbound:20,inbound:26,travel:46});
    assert.equal(await miningDetour(s,[2998,9844],async () => ({id:1,plan:null})),undefined);
});

test('show completed purchases, actual mining progress and forecast below the selected milestone', () => {
    const base = model(1,1);
    const s = wayfarer();
    const data = {...base,plan:{...base.plan,status:'running',history:{0:{cursor:{run:'same'},
        parent:'strike',rows:[{title:'Buy a staff of air',image:1381}]}}}};
    const records = [
        {name:'wind-strike-demand',...windStrikeDemand(s,99)},
        {name:'strike-rune-source',plan:{kind:'mine',target:131}},
        {name:'supply-shop-purchase',acquired:1,itemId:1381,source:'zaff',coinsSpent:1500},
        {name:'mining-upgrade',...miningComparison(s,131,0,{travel:30})},
        {name:'supply-shop-purchase',acquired:1,itemId:1273,source:'nurmof',coinsSpent:1300},
        {name:'mining-bank-target-progress',resource:'essence',banked:27,target:131},
    ];
    const input = {...reading,bank:s.bank,gear:{...pack,items:s.equipment},audit:{run:{id:'same'},
        evidence:records.map((data,id) => ({id,at:id+1,data}))}};
    const rows = explainGoals(planMilestones(data,input),data,input);
    const children = rows.find((r:any) => r.key === 'strike').children;
    assert.equal(children.filter((r:any) => r.image===1381).length,1);
    assert.equal(children.find((r:any) => r.image===1273).detail,'1,300 gp');
    assert.doesNotMatch(JSON.stringify(children),/comparison|Purchase score|Crafting score/);
    assert.equal(children.find((r:any) => r.key==='mine-order').percent,'20.6%');
    assert.ok(children.find((r:any) => r.key==='craft-mind').detail.includes('130'));
    assert.ok(!children.some((r:any) => r.key==='talisman-mind'));
    assert.equal(rows.at(-1).state,'Planned');
    input.audit.run.id='different';
    assert.ok(!JSON.stringify(explainGoals(planMilestones(data,input),data,input)).includes('1,300 gp'));
});

test('every catalog finish uses actual script data and omits missing explanations', () => {
    for (const meta of planCatalog) for (const type of meta.finishModes) {
        const finish = {type,minutes:10,skill:meta.trains?.[0] || 'Magic',level:70,levels:{Attack:70},quantity:250};
        const data = {plan:{status:'paused',steps:[{task:meta.id,finish}],index:0,history:{0:{cursor:{run:'current'},rows:[]}}},catalog:planCatalog};
        const rows = explainGoals(planMilestones(data,{rules}),data,{rules});
        assert.ok(!JSON.stringify(rows).includes('"why":'),meta.id+' '+type);
        const audit={run:{id:'current'},evidence:[{id:34,at:5,data:{
            name:'route-selection',kind:'decision',title:'Change route',explanation:{decision:'The bridge is closed.'},
            reason:'bridge-closed',distance:47,chat:'private'}}]};
        const groups=explainGoals(planMilestones(data,{rules}),data,{rules,audit});
        const a:any={groups,open:new Set(groups.map((g:{key:string})=>g.key))};
        renderPlan(a,{},{});
        const action=[...a.steps.values()].find(row=>row.s.title==='Change route');
        assert.ok(action,meta.id+' '+type);
        a.selection=action.path;
        const actual=renderPlan(a,{},{});
        assert.match(actual,/The bridge is closed/);
        assert.match(actual,/View evidence/);
        assert.doesNotMatch(actual,/bridge-closed|Distance|private|route-selection|<dl>|<table>/);
        assert.ok(!JSON.stringify(rows).includes('Running'),meta.id+' '+type);
    }
});

test('a receipt follows the retained step across a restart without replaying the old casting forecast', () => {
    const base = model();
    const data = {...base,plan:{...base.plan,status:'running',history:{0:{cursor:{run:'new'},
        rows:[{title:'Buy a staff of air',image:1381,at:3,parent:'strike'}]}}}};
    const audit = {run:{id:'new'},evidence:[],prior:[{run:'original',evidence:[
        {id:1,at:1,data:{name:'wind-strike-demand',casts:12345}},
        {id:2,at:2,data:{name:'supply-shop-purchase',itemId:1381,acquired:1,coinsSpent:1500,
            explanation:explainStaff({buy:true,casts:276,purchaseCost:251,craftCost:650})}},
        {id:3,at:3,data:{name:'air-staff-purchased'}},
        {id:4,at:4,data:{name:'supply-shop-purchase',itemId:1273,acquired:1,coinsSpent:1300}},
    ]}]};
    const rows = explainGoals(forecast(data),data,{...reading,audit});
    const children = rows.find((r:any) => r.key === 'strike').children;
    assert.equal(children.find((r:any) => r.image===1273).run,'original');
    assert.equal(children.filter((r:any) => r.image===1381).length,1);
    assert.match(children.find((r:any) => r.image===1381).explanation.decision,/less effort/);
    assert.ok(!JSON.stringify(rows).includes('12,345'));
});


test('one Woodcutting requirement and one bank reading even with legacy history',()=>{
    const meta=planCatalog.find(m=>m.id==='chop-yew-bank')!;
    const data={catalog:planCatalog,plan:{index:0,status:'running',steps:[{task:meta.id,
        finish:{type:'bank-stock',quantity:10000}}],history:{0:{rows:[
            {title:'Woodcutting 60',image:'Woodcutting',at:10}]}}},observed:{levels:{Woodcutting:70}}};
    const input={rules,bank:{items:[{id:meta.bankStockIds![0],count:8563}]}};
    const groups=explainGoals(planMilestones(data,input),data,input);
    const html=renderPlan({groups,open:new Set(groups.map((g:{key:string})=>g.key))},{},{});
    assert.equal(html.match(/Woodcutting 60/g)?.length,1);
    assert.equal(html.match(/8,563/g)?.length,1);
    assert.match(html,/1,437 remaining/);
    assert.doesNotMatch(html,/data-act="step:/);
});

test('Temple of Ikov never turns journal metadata into a checkpoint explanation',()=>{
    const meta=planCatalog.find(m=>m.journal===7378)!;
    const data={catalog:planCatalog,plan:{index:0,status:'running',steps:[{task:meta.id,finish:{type:'complete'}}],
        questEvidence:{7378:['started','fear','lever']},history:{0:{rows:[],cursor:{run:'quest'}}}},
        observed:{quests:{7378:'in-progress'}}};
    const render=(component:number)=>{
        const input={rules,audit:{run:{id:'quest'},evidence:[{id:16,at:32,data:{name:'quest-journal-read',
            component,tail:'I found the lever and have disabled it.',outcome:'complete',checkpoints:['lever']}}]}};
        const groups=explainGoals(planMilestones(data,input),data,input);
        const a:any={groups,open:new Set(groups.map((g:{key:string})=>g.key))};
        renderPlan(a,{},{});
        const lever=[...a.steps.values()].find(x=>x.s.title==='Disable the lever trap');
        a.selection=lever?.path;
        const html=renderPlan(a,{},{time:String});
        assert.match(html,/Disable the lever trap/);
        assert.doesNotMatch(html,/Progress toward/);
        return html;
    };
    assert.doesNotMatch(render(7335),/View evidence|class="explain"/);
    assert.doesNotMatch(render(7378),/I found the lever|View evidence|class="explain"/);
});

test('confirmed batches use their own event and never infer a reason from a count of one',()=>{
    const history:StepHistory={cursor:{run:'now',id:0},rows:[],parent:'strike'};
    const data={...model(),plan:{...model().plan,status:'running',history:{0:history}}};
    const batch={kind:'milestone',name:'runecraft-batch-confirmed',rune:'Air',runesCrafted:1,essenceUsed:1};
    collectEvents(history,{events:()=>[{id:25,at:12,data:JSON.stringify(batch)}],previous:()=>undefined});
    const evidence=[{id:25,at:12,data:batch},{id:26,at:12,data:{...batch,essenceUsed:999}}];
    const input={...reading,audit:{run:{id:'now'},evidence}};
    const groups=explainGoals(planMilestones(data,input),data,input);
    const air=groups.find((g:{key:string})=>g.key==='strike').children.find((c:{title:string})=>c.title==='Craft Air runes');
    assert.equal(air.event,25);
    assert.equal(air.explanation,undefined);
    assert.equal(air.facts,undefined);
});
