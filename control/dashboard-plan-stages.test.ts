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
