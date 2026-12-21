import { expect, test } from 'bun:test';
import { planCatalog } from './dashboard-task-catalog';
import { magicStages, planMilestones, queueChildren, sharedPrerequisites } from './dashboard-plan-stages';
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
const forecast = (data = model(), stock = bank) => magicStages(data, stock, pack, pack, rules);

const keys = ['strike','law-quests','runecraft','laws','camelot'];
test('Wind Strike preparation and a spare pair never change the roadmap', () => {
    const stages = forecast();
    expect(stages.map(s => s.key)).toEqual(keys);
    expect(stages[0].children.filter((c:{detail?:string}) => c.detail?.includes('Wind Strikes'))
        .map((c:{detail:string}) => c.detail)).toEqual([17,23,34,73].map(n => '≈' + n + ' Wind Strikes'));
    expect(stages[1]).toMatchObject({percent:'50.0%',children:[
        {title:'Death Plateau',image:'Quests',percent:'100%'},
        {title:'Troll Stronghold',image:'Quests',status:'Planned'}]});
    expect(stages[2].children[0].max).toBe(322);
    expect(stages[3].max).toBe(704);
    expect(stages[4].children.at(-1).detail).toBe('≈704 casts');
    for (const items of [[],[{id:558,count:3},{id:556,count:5}]]) {
        const late = forecast(model(46,36), {items});
        expect(late.map(s => s.key)).toEqual(keys);
        expect(late[0].percent).toBe('100%');
    }
    const mining = forecast(model(),{items:[...bank.items,{id:556,count:200}]});
    expect(mining[0].children).toContainEqual(expect.objectContaining({title:'Mine rune essence'}));
    expect(mining.map(s => s.key)).toEqual(keys);
});

test('journal and level evidence survive missing stock and inserted work', () => {
    const data = model(46,36);
    data.observed.levels.Agility = 10;
    expect(forecast(data)[1].children[1].title).toBe('Agility 15');
    data.observed.quests[191] = 'complete';
    for (const stages of [forecast(data),magicStages(data, null, pack, pack, rules),
        magicStages(data, bank, {availability:'stale',items:[]},pack,rules),
        magicStages(data,bank,pack,null,rules),
        forecast({...data,plan:{...data.plan,work:{inserted:true}}} as typeof data)]) {
        expect(stages[0].percent).toBe('100%');
        expect(stages[1].percent).toBe('100%');
        expect(stages.map(s => s.key)).toEqual(keys);
    }
    expect(forecast(data)[1].children.at(-1).title).toBe('Reclaim Law talisman');
    data.observed.quests[191] = '';
    expect(forecast(data)[1].detail).toBe('No reading');
    expect(magicStages(data,null,pack,pack,rules)[3].detail).toBe('No reading');
});

test('forecast respects server rate, membership and short goals', () => {
    expect(forecast(model(45,20,46)).at(-1).title).toBe('Train Magic to 46');
    const nonMember = magicStages(model(),bank,pack,pack,{members:false,rate:50});
    expect(nonMember.map(s => s.key)).toEqual(['strike']);
    expect(nonMember[0].children).toContainEqual(expect.objectContaining({detail:'≈9 Wind Strikes'}));
});

test('staff costs and banked runes stay under the supported goal', () => {
    const data = model(45,54);
    const wearing = {...pack,items:[{id:1381,count:1}]};
    const spells = magicStages(data,{items:[{id:563,count:704}]},pack,wearing,rules);
    expect(spells[3].percent).toBe('100%');
    expect(spells[4].children[1].status).toBe('Equipped');
    const buy = forecast(data,{items:[...bank.items,{id:1458,count:1}]});
    expect(buy[3].children[0].max).toBe(1500);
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
    const rows = planMilestones(data,[],() => 'Herblore 30');
    expect(rows.map(r => r.key)).toEqual(['quest:druidic-ritual','level:Agility:15','active-0']);
    expect(rows[0]).toMatchObject({state:'Running',children:[{title:'Druidic Ritual',status:'Running'}]});
    expect(rows[1]).toMatchObject({state:'Planned',percent:'66.7%'});
    expect(rows[2].children.map((c:{title:string}) => c.title)).toEqual(['Finish condition']);
    const queued = queueChildren(data,second,planCatalog.find(m => m.id === second.task),[]);
    expect(queued.map(c => c.title)).toEqual(['Death Plateau','Troll Stronghold']);
    const history = {0:{rows:[{title:'Druidic Ritual'},{title:'Agility 15'}]}};
    const restored = planMilestones({catalog:planCatalog,plan:{steps:[first,second],index:1,history}},[],() => 'Herblore 30');
    expect(restored.map(r => r.percent)).toEqual(['100%','100%','100%',undefined]);
    expect(restored[2].children.map((c:{title:string}) => c.title)).toEqual(['Herblore 30']);
    expect(restored[3].children.map((c:{title:string}) => c.title)).toEqual(['Death Plateau']);
    expect(sharedPrerequisites({catalog:planCatalog,plan:{steps:[first]}}).size).toBe(0);
});

test('a shared unlock needs evidence, and an earlier authored quest already has its own row', () => {
    const base = model();
    const data = {...base, observed:{}};
    const stages = magicStages(data,null,null,null,rules);
    const rows = planMilestones(data,stages,() => '');
    expect(rows[0]).toMatchObject({state:'Planned',detail:'No reading'});
    expect(rows[0].percent).toBeUndefined();
    expect(sharedPrerequisites(model(10,5,45),rules).size).toBe(0);
    expect(sharedPrerequisites(base,{...rules,members:false}).size).toBe(0);
    const quest = {task:'rune-mysteries',finish:{type:'complete'}};
    const plan = {steps:[quest,...base.plan.steps],index:1,status:'running'};
    const scheduled = planMilestones({...base,plan},forecast(base),() => 'Quest complete');
    expect(scheduled.map(s => s.key)).toEqual(['done-0',...keys]);
    expect(scheduled[0]).toMatchObject({title:'Rune Mysteries',percent:'100%'});
    expect(scheduled[1].children.some((c:{title:string}) => c.title === 'Rune Mysteries')).toBe(false);
});
