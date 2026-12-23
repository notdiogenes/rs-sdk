import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { bindReadings, panel } from './dashboard-roster-panes';
import { renderPlan } from './dashboard-roster-plan';

test('inventory preserves gaps, worn slot numbers and bank stack counts', () => {
    const a = {tab:1,detail:[0,27,0,4,0],find:'',byName:false};
    const item = {id:1273,name:'Mithril pickaxe',count:1};
    const pack = {availability:'live',items:[{...item,slot:27}]};
    const worn = {availability:'live',items:[{...item,slot:3}]};
    bindReadings(a,{rows:[[pack,worn,{bank:{items:[{...item,count:25}]}}]]},null);
    assert.equal(panel(a).match(/class="bagitem"/g)?.length,28);
    assert.match(panel(a),/Slot 28 · Mithril pickaxe/);
    assert.match(panel(a),/25 in bank/);
    a.tab=2;
    assert.match(panel(a),/1 carried/);
    a.find='shark';
    assert.match(panel(a),/No matches/);
    a.tab=3;
    assert.equal(panel(a).match(/class="socket"/g)?.length,11);
    assert.match(panel(a),/Main hand · Mithril pickaxe/);
    assert.match(panel(a),/Offhand · Empty/);
    bindReadings(a,undefined,{levels:{Magic:45}});
    assert.match(panel(a),/No current reading/);
    a.tab=4;
    assert.equal(panel(a).match(/class="skillcell"/g)?.length,20);
    assert.match(panel(a),/Magic · Level 45/);
    assert.match(panel(a),/XP unavailable/);
});

test('step evidence stays with a nested goal and escapes observed text',()=>{
    const a={groups:[{key:'q',title:'Quest',children:[{key:'r',title:'Route',children:[
        {key:'stage',title:'Read <journal>',explanation:{purpose:'Find the map'},run:'example',event:1},
    ]}]}],open:new Set(['q']),selection:'q/r/stage'};
    const html=renderPlan(a,{},{});
    assert.match(html,/Read &lt;journal&gt;/);
    assert.match(html,/Find the map/);
    assert.match(html,/View evidence/);
    assert.equal(html.match(/class="explain"/g)?.length,1);
});

test('a status, repeated label, timestamp or proof alone never opens an empty panel',()=>{
    const group={key:'q',title:'Quest',children:[
        {key:'one',title:'Checkpoint',state:'Completed',label:'Completed',explanation:{decision:'Checkpoint.'},at:19,event:5,run:'r'},
        {key:'two',title:'Task',detail:'2 remaining',explanation:{quantity:'2 remaining'}}]};
    const a={groups:[group],open:new Set(['q']),selection:'q/one'};
    assert.doesNotMatch(renderPlan(a,{},{}),/data-act="step:|class="explain"|View evidence/);
    group.children=[];
    assert.doesNotMatch(renderPlan(a,{},{}),/data-act="group:|Expand all|Collapse all/);
});

test('group labels do not repeat a completion badge or the active state',()=>{
    const groups=[{key:'one',title:'Temple of Ikov',state:'Completed',label:'Completed',children:[
        {title:'Disable the lever trap',state:'Completed',label:'Completed'}]},
        {key:'two',title:'Gather',state:'Running',children:[{title:'Chop',status:'Running'}]}];
    const html=renderPlan({groups,open:new Set(['one','two'])},{},{});
    assert.doesNotMatch(html,/Completed|Running ·/);
    assert.match(html,/Disable the lever trap/);
    assert.match(html,/class="tag Complete"/);
});
