import { expect, test } from 'bun:test';
import { cycleLabel, needsBank, progressLines } from './dashboard-progress';
import { runProgress } from './dashboard-run-progress';
import { skillXpForLevel } from '../sdk/production';

const producer = { task:'fish', finish:{type:'bank-stock',quantity:2000} };
const supply = {type:'shark-stock-low',quantity:250};
const catalog = [
    {id:'fish', label:'Fish sharks', bankStockIds:[385], bankStockItem:'cooked sharks'},
    {id:'hero', label:'Pickpocket Heroes'}, {id:'quest', journal:10, category:'Quests', requirements:[{type:'quest',task:'other'}]},
    {id:'other', journal:11},
];
function model(finish:object, task='hero', extras={}) {
    return {catalog, plan:{index:1, steps:[producer,{task,finish}], ...extras}};
}
function lines(data:object, bank?:object) {
    return progressLines(data, 1, bank, (rule:{type:string}) => rule.type);
}
test('depletion counts carried food, uses verified stock and clamps at either end', () => {
    const data = {...model(supply), sharkBank:{count:1053}};
    expect(lines(data)[0]).toMatchObject({percent:'54.1%',label:'1,053 cooked sharks banked'});
    expect(lines(data)[0].detail).toBe(null);
    const queued=lines({...data,plan:{...data.plan,index:0}})[0];
    expect(queued.label).toBe('shark-stock-low');
    expect(queued.percent).toBeUndefined();
    expect(lines({...data,observed:{carried:{385:7}}})[0].percent).toBe('53.7%');
    const verified = {finish:producer.finish,observed:2250,items:[385]};
    expect(lines({...data,...model(supply,'hero',{lastFinished:verified})})[0].max).toBe(2000);
    for (const [count,percent] of [[2001,'0.0%'],[200,'100.0%']])
        expect(lines({...data,sharkBank:{count}})[0].percent).toBe(percent);
    expect(lines(model(supply))[0].percent).toBeUndefined();
    expect(lines({...data,plan:{index:1,steps:[{task:'hero'},data.plan.steps[1]]}})[0].percent).toBeUndefined();
});
test('bank totals, queued targets and missing observations', () => {
    const data = model(producer.finish,'fish');
    expect(lines(data,{items:[{id:385,count:300},{id:385,count:50}]})[0].percent).toBe('17.5%');
    expect(lines(data,{items:[]})[0].percent).toBe('0.0%');
    expect(lines(data)[0].label).toContain('No reading');
    expect(needsBank({finish:{type:'forever'},options:{finishOnEssenceExhausted:true}},{})).toBe(true);
});
test('XP uses the SDK curve, falls back to levels and separates melee targets', () => {
    const data = model({type:'melee-levels',levels:{Attack:60,Strength:70,Defence:80}});
    const result = lines({...data,observed:{levels:{Attack:51,Strength:35},experience:{Attack:100000}}});
    expect(result).toHaveLength(3);
    expect(result[0].max).toBe(skillXpForLevel(60));
    expect(result[1].percent).toBe('50.0%');
    expect(result[2].label).toContain('No reading');
    expect(lines({...model({type:'level',skill:'Magic',level:99}),observed:{experience:{Magic:1000}}})[0].value).toBe(1000);
});
test('active time is separate from repeat time and wraps only with a cycle left', () => {
    const data = model({type:'minutes',minutes:10},'hero',{elapsedMs:150000,repeat:{type:'cycles',cycles:3},cycles:1});
    expect(lines(data)[0].percent).toBe('25.0%');
    expect(cycleLabel(data)).toBe('Cycle 2 of 3 · Next · Fish sharks');
    expect(cycleLabel({...data,plan:{...data.plan,cycles:2}})).toContain('Final step');
    expect(lines(model({type:'minutes',minutes:5}))[0].percent).toBeUndefined();
});
test('quest milestones use journal and observed events without a fictitious total', () => {
    const data = model({type:'complete'},'quest',{progress:{milestones:['Collected Egg']}});
    const row = lines({...data,observed:{quests:{10:'in-progress',11:'complete'}}})[0];
    expect(row.milestones).toEqual(['Quest started']);
    expect(row.detail).toContain('1/1 prerequisites met');
    expect(row.percent).toBeUndefined();
});
test('open ended rates ignore withdrawals, reconnects and reset on a new run', () => {
    const state = (count:number, isOpen=false) => ({inventory:[{id:385,count}],bank:{isOpen},
        skills:[{name:'Fishing',experience:100+count}]}) as Parameters<typeof runProgress>[1];
    const sample = runProgress({bankStockIds:[385]},state(2));
    sample(state(4),15000);
    sample(state(1,true),15000);
    sample(state(10),15000);
    sample(state(17),0);
    const progress = sample(state(20),15000);
    expect(progress.produced).toBe(5);
    const row = lines(model({type:'forever'},'fish',{progress}))[0];
    expect(row.detail).toContain('300/h');
    expect(runProgress({},state(0))(state(1),3000).xp).toBe(1);
    expect(runProgress({bankStockIds:[385]},state(20))(state(20),3000).produced).toBe(0);
});

test('alchemy depletion shows each observed input, without inventing an unknown carried count', () => {
    const finish = {type:'alch-supplies-exhausted'};
    const data = model(finish);
    const bank = {items:[{id:855,count:35},{id:561,count:5}]};
    expect(needsBank({finish},{})).toBe(true);
    expect(lines({...data,observed:{carried:{855:25,561:60}}},bank).map(row=>row.label))
        .toEqual(['60 yew longbows left','65 nature runes left']);
    expect(lines(data,bank).map(row=>row.label)).toEqual(['35 yew longbows banked','5 nature runes banked']);
    expect(lines(data).map(row=>row.label)).toEqual(['Yew longbows · No reading','Nature runes · No reading']);
});
