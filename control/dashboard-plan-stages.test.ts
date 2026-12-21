import { expect, test } from 'bun:test';
import { planCatalog } from './dashboard-task-catalog';
import { magicStages, queueChildren } from './dashboard-plan-stages';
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

test('level 18 forecast shows Mining, spell bands, named quests and Runecraft supplies', () => {
    const stages = forecast();
    expect(stages.map(s => s.key)).toEqual(['mine','strike','law-quests','runecraft','laws','camelot']);
    expect(stages[0].label).toBe('0 / 7 essence');
    expect(stages[1].children.map(c => c.detail)).toEqual(
        [17,23,34,73].map(n => '≈' + n + ' Wind Strikes'));
    expect(stages[2]).toMatchObject({percent:'50.0%',children:[
        {title:'Death Plateau',image:'Quests',status:'Complete'},
        {title:'Troll Stronghold',image:'Quests',status:'Up next'}]});
    expect(stages[3].children[0].max).toBe(322);
    expect(stages[4].max).toBe(704);
    expect(stages[5].children.at(-1).detail).toBe('≈704 casts');
});

test('quest readings, Agility and reclaiming the talisman are distinct', () => {
    const data = model();
    data.observed.levels.Agility = 10;
    expect(forecast(data)[2].children[1].title).toBe('Agility 15');
    data.observed.quests[191] = 'complete';
    expect(forecast(data)[2].key).toBe('reclaim');
    data.observed.quests[191] = '';
    expect(forecast(data)[2].detail).toBe('No reading');
});

test('a missing reading never creates a supply shortfall or a quest claim', () => {
    const data = model();
    expect(magicStages(data, null, pack, pack, rules)).toEqual([]);
    expect(magicStages(data, bank, {availability:'stale',items:[]}, pack, rules)).toEqual([]);
    expect(magicStages(data, bank, pack, null, rules)).toEqual([]);
    expect(forecast(model(45, 54, 45))).toEqual([]);
    expect(forecast({...data,plan:{...data.plan,work:{inserted:true}}} as typeof data)).toEqual([]);
});

test('forecast respects server rate, membership and short goals', () => {
    const short = forecast(model(18, 20, 25));
    expect(forecast(model(45, 20, 46)).at(-1).title).toBe("Cast Wind Strike to Magic 46");
    expect(short.at(-1).children).toHaveLength(1);
    const nonMember = magicStages(model(), bank, pack, pack, {members:false,rate:50});
    expect(nonMember.map(s => s.key)).toEqual(['mine','strike']);
    expect(nonMember[1].children[0].detail).toBe('≈9 Wind Strikes');
});

test('the planner accounts for banked runes, worn staff and the purchase cost', () => {
    const data = model(45, 54);
    const stocked = {items:[{id:563,count:704}]};
    const wearing = {...pack,items:[{id:1381,count:1}]};
    const spells = magicStages(data, stocked, pack, wearing, rules);
    expect(spells.map(s => s.key)).toEqual(['camelot']);
    expect(spells[0].children[1].status).toBe('Complete');
    const buy = forecast(data, {items:[...bank.items,{id:1458,count:1}]});
    expect(buy[0].key).toBe('staff');
    expect(buy[0].children[0].max).toBe(1500);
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
