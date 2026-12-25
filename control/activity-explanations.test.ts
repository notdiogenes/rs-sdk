import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { explainGrove, explainCooking, explainMining, explainRune, explainSignal, explainStaff, explainTool, explainWork,
    explanationText } from './activity-explanations';
import { renderPlan } from './dashboard-roster-plan';
import { explainGoals } from './dashboard-goal-work';
import { rankWoodcuttingGroves } from './woodcutting-routes';

const order={name:'wind-strike-demand',rc:1,bootstrap:1,worn:true,mind:{inputs:130},casts:276,airInputs:1,target:131};
const text=(value:unknown)=>explanationText(value).join(' ');

test('rune explanations distinguish forecast from a confirmed unlock and preserve actual quantities',()=>{
    const plan=text(explainRune('Air',order));
    assert.match(plan,/expects one piece of rune essence/);
    assert.doesNotMatch(plan,/raised/);
    const air=text(explainRune('Air',order,{essenceUsed:1,level:2}));
    assert.match(air,/Mind runes require/);
    assert.match(air,/level 1 to 2/);
    assert.doesNotMatch(air,/forecast|125|true|worn|bootstrap/);
    assert.doesNotMatch(text(explainRune('Air',order,{essenceUsed:1,level:1})),/raised/);
    assert.equal(explainRune('Air',{...order,bootstrap:0}),undefined);
    assert.match(text(explainRune('Mind',order)),/276 estimated casts/);
    assert.match(text(explainMining({resource:'essence',target:131},order)),/1 for Air runes and 130 for Mind/);
    assert.equal(explainMining({resource:'essence',target:130},order),undefined);
});

test('purchase explanations only claim comparisons that the planner made',()=>{
    assert.equal(explainStaff({buy:true}),undefined);
    assert.equal(explainStaff({buy:true,casts:276,purchaseCost:501,craftCost:500}),undefined);
    assert.match(text(explainStaff({buy:true,casts:276,purchaseCost:499,craftCost:500})),/less effort/);
    const old={remaining:131,saving:163};
    assert.doesNotMatch(text(explainTool(old)),/detour|expected later|163/);
    assert.match(text(explainTool({...old,travel:46,future:28})),/28 expected later.+detour/);
    assert.match(text(explainTool({...old,saving:0})),/no upgrade/);
});

test('grove choices distinguish a ranked site from a switch and never assume the destination',()=>{
    const groves=rankWoodcuttingGroves('yew','bank',{x:2762,z:3430});
    const ranking={tree:'yew',mode:'bank',groves};
    const first=groves[0]!.grove.name, second=groves[1]!.grove.name;
    assert.match(text(explainGrove(first,ranking)),/ranked first/);
    const changed=text(explainGrove(second,ranking,{grove:first,reason:'occupied'}));
    assert.ok(changed.includes(first) && changed.includes(second));
    assert.match(changed,/Other players/);
    const depleted=text(explainGrove(second,ranking,{grove:first, reason:'yew-respawn', estimatedWaitTicks:59, switchTicks:50}));
    assert.match(depleted,/All yews.*estimated 59-tick wait.*50-tick travel allowance/);
    assert.doesNotMatch(changed,/ranked first|score/);
    assert.equal(explainGrove('Unrelated site',ranking),undefined);
});

test('the controller explains dependencies and repeat boundaries without promising a later cycle',()=>{
    const catalog=[{id:'a',label:'Pickpocket Heroes'},{id:'b',label:'Fish sharks'}];
    const plan={steps:[{task:'b'},{task:'a',finish:{type:'shark-stock-low',quantity:250}}],index:1,
        repeat:{type:'cycles',cycles:2},cycles:0};
    assert.match(text(explainWork(plan,catalog)),/250 or fewer.+Fish sharks/);
    assert.doesNotMatch(text(explainWork({...plan,cycles:1},catalog)),/Fish sharks/);
    assert.match(text(explainWork({...plan,work:{inserted:true,finish:{type:'level',skill:'Thieving',level:80}}},catalog)),
        /Pickpocket Heroes requires level 80 Thieving/);
});

test('raw event fields, timestamps, and scoring tables stay out of the rendered inspector',()=>{
    const phase='Choose an available spot';
    const plan={steps:[{task:'a',finish:{type:'forever'}}],index:0,status:'running',history:{0:{rows:[],cursor:{run:'active'}}}};
    const catalog=[{id:'a',label:'Fish'}];
    const render=(value:unknown,run='active')=>{
        const audit={run:{id:run},evidence:[{id:45,at:12345,data:{name:'fleet-activity',kind:'task-event',label:phase,
            explanation:value,reason:'internal',message:'debug',coinsSpent:987654,stack:'stacktrace'}}]};
        const groups=explainGoals([{state:'Running',title:'Fish',key:'goal',children:[]}],{catalog,plan},{phase,audit});
        return renderPlan({groups,open:new Set(['goal']),selection:'goal/phase'},{},{});
    };
    const html=render({decision:'A <spot> moved.',quantity:'A <spot> moved.',stack:'stacktrace'});
    assert.match(html,/View evidence/);
    assert.equal(html.match(/A &lt;spot&gt; moved/g)?.length,1);
    assert.doesNotMatch(html,/internal|debug|987654|stacktrace|12345|<table>|<dl>/);
    for (const value of [{purpose:phase},{reason:'not allowed'},undefined,{outcome:{item:3}}])
        assert.doesNotMatch(render(value),/data-act="step:|View evidence/);
    assert.doesNotMatch(render({purpose:'Wrong bot'},'another'),/Wrong bot|View evidence/);
    assert.equal(explainSignal({truncated:true,explanation:{decision:'wrong'}}),undefined);
});

test('only a meaningful shortfall explains a cooking batch',()=>{
    const batch={name:'cooking-batch-completed',processed:27,xpGained:126000};
    assert.equal(explainSignal(batch),undefined);
    const stock={...batch,bankTarget:2000,sharksProcessed:27,sharksCooked:25};
    assert.equal(explainSignal(stock),undefined);
    assert.match(text(explainSignal({...stock,explanation:explainCooking(stock)})),/25 of the last 27/);
    assert.equal(explainCooking({...stock,sharksCooked:27}),undefined);
});
