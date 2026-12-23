import { bankDraft, bankProjection, toggleBank, withdrawalPanel } from './dashboard-bank-selection';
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


function selectionFixture() {
    return {
        managed:true, ready:[true,true,true], withdrawal:bankDraft(),
        name:'Scout', find:'', byName:false,
        bag:Array(28).fill(null),
        bank:[[563,'Law rune',200],[385,'Shark',100],[2353,'Steel bar',100],[995,'Coins',1000]],
    };
}
const bankMeta={catalog:{stackable:[563,995],notes:{2353:2354}},canQueueAtBank:true};

test('bank modifier toggles individual visible items, retains quantities by item ID and rejects stock changes',()=>{
    const a=selectionFixture();
    a.byName=true;
    toggleBank(a,3);
    a.withdrawal.rows.get(995).quantity=24;
    toggleBank(a,1);
    assert.deepEqual([...a.withdrawal.rows.keys()],[995,385]);
    toggleBank(a,1);
    assert.deepEqual([...a.withdrawal.rows.keys()],[995]);
    toggleBank(a,1);
    a.find='shark';
    toggleBank(a,0);
    assert.deepEqual([...a.withdrawal.rows.keys()],[995,385]);
    a.bank.reverse();
    assert.equal(bankProjection(a,bankMeta).choices[0]!.quantity,24);
    assert.equal(bankProjection(a,bankMeta).error,'');
    a.bank[0]![2]=999;
    assert.match(bankProjection(a,bankMeta).error,/stock changed/);
    assert.match(withdrawalPanel(a,bankMeta),/data-act="bank-review"[^>]*disabled/);
});

test('noted and already carried stacks share space, Fill reserves other rows, and queueing still checks quantities',()=>{
    const a=selectionFixture();
    a.bag[0]=[563,'Law rune',1];
    a.bag[1]=[2354,'Steel bar',1];
    for(const slot of [0,2,1]) toggleBank(a,slot);
    Object.assign(a.withdrawal.rows.get(2353),{quantity:100,noted:true});
    assert.equal(bankProjection(a,bankMeta).choices[2]!.fill,26);
    a.withdrawal.rows.get(385).quantity=26;
    assert.equal(bankProjection(a,bankMeta).after,28);
    a.withdrawal.rows.get(385).quantity=27;
    assert.match(bankProjection(a,bankMeta).error,/space/);
    a.withdrawal.defer=true;
    assert.equal(bankProjection(a,bankMeta).error,'');
    for(const invalid of [null,0,-1,1.5,101]) {
        a.withdrawal.rows.get(385).quantity=invalid;
        assert.match(bankProjection(a,bankMeta).error,/whole quantity/);
    }
    assert.match(bankProjection(a,{}).error,/unavailable/);
});

test('selection caps at one withdrawal and never silently replaces the first item',()=>{
    const a=selectionFixture();
    a.bank=Array.from({length:29},(_,i)=>[i,'Item '+i,2]);
    for(let slot=0;slot<29;slot++)toggleBank(a,slot);
    assert.equal(a.withdrawal.rows.size,28);
    assert.equal(a.withdrawal.rows.has(28),false);
    assert.equal(a.withdrawal.limit,true);
    assert.equal(a.withdrawal.rows.has(0),true);
});
