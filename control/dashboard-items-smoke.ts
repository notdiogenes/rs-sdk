// bun control/dashboard-items-smoke.ts > items-smoke.html
// Open locally in Chromium. All reads and writes are intercepted by this fixture.
import { buildFleetControls } from './dashboard-presentation';
import { fleetPage } from './dashboard-fleet-page';
const art = Buffer.from(await Bun.file(new URL('./dashboard-items.webp', import.meta.url)).arrayBuffer()).toString('base64');
const names = ['Scout', 'Mage', 'Drifter', 'Thief', 'Second', 'Third', 'Miner', 'Smith', 'Fisher', 'Cook', 'Ranger', 'Hunter', 'Farmer'];
const controls = await buildFleetControls(import.meta.dir);
const fixture = String.raw`
const names = ${JSON.stringify(names)};
const orders = [], instant = [];
const fixtureClock=Date.now;
let cacheOffset=0;
Date.now=()=>fixtureClock()+cacheOffset;
for (const key of ['stars','layouts']) localStorage.removeItem('fleet-items:' + key);
sessionStorage.removeItem('fleet-desk:workspace:1');
localStorage.removeItem('fleet-desk:workspace:1');
let artRequests=0;
let issued, rejectOnce, testingTransfers=false, reducedStock=false, changedSlot=false, expandedPack=new URLSearchParams(location.search).has('native'), bankChanged=false;
const smoke = document.documentElement;
function fail(error) { smoke.dataset.smoke='failed'; document.title='FAIL · '+String(error?.stack || error) }
window.addEventListener('error', e=>fail(e.message));
window.addEventListener('unhandledrejection', e=>fail(e.reason));
const item = (id,name,count=1,slot=0)=>({id,name,count,slot,canDrop:true,canEat:id===385});
const bank=[item(563,'Law rune',200),item(385,'Shark',100,1),item(1275,'Rune pickaxe',1,2),item(2353,'Steel bar',100,3),item(1515,'Yew logs',22,4),item(1061,'Leather boots',1,5)];
const caps={canEditCommand:true,canStopCommand:true,canRunNow:true,canRunCollectionNow:true,canTravel:true,canQueueAtBank:true,canUseDailyCommands:true,canUseItemCommands:true,maxCommandSteps:8,
    catalog:{transfers:true,deliverHere:true,deliveryRules:true,notes:{2353:2354},stackable:[563],worn:{1275:'righthand',1265:'righthand',1061:'feet'},twoHanded:[]}};
window.fetch=async (url,options)=>{
 const query=new URL(url,'https://fixture.invalid').searchParams, bot=query.get('bot'), view=query.get('view');
 if(view==='fleet-readings'){
    const scope=query.get('scope'), rows={}, versions={};
    for (const name of query.getAll('bot')) {
       const read=k=>fetch('/bots/activity?view='+k+'&bot='+encodeURIComponent(name)).then(r=>r.json());
       const [pack,gear,bank]=await Promise.all(['inventory','equipment','bank'].map(read));
       if (reducedStock && ['Thief','Second'].includes(name)) bank.bank.items.find(x=>x.id===563).count=name==='Thief'?1:2;
       // Collect must reach review and submission with a full worker and no law rune stack.
       if(name==='Farmer') pack.items=Array.from({length:28},(_,i)=>item(1515,'Yew logs',1,i));
       rows[name]={data:{},pack,gear,bank:bank.bank};
       versions[name]=String(testingTransfers)+'/'+String(reducedStock)+'/'+String(changedSlot)+'/'+String(expandedPack)+'/'+String(bankChanged);
    }
    return Response.json({rows,versions,catalogVersion:scope,sharedVersion:scope,
        catalog:scope==='items'?caps.catalog:[],shared:scope==='items'?caps:{skills:[]}});
 }
 if(view==='item-art'){
    artRequests++;
    return new Response(Uint8Array.from(atob('${art}'),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/webp'}});
 }
 if(options?.method==='POST'){
    if(view==='inventory'){ instant.push({bot,...JSON.parse(options.body)});return Response.json({inventory:{}}); }
    if(view!=='command')throw Error('Unexpected write');
    const body=JSON.parse(options.body);
    if(bot===rejectOnce){rejectOnce=undefined;return Response.json({error:'Fixture rejection'}, {status:409})}
    orders.push({bot,body});
    if (issued) {
        if(body.action==='edit-command-step') issued.steps[body.position-1].command=body.command;
        if(body.action==='stop-command') issued.status='stopped';
        return Response.json({command:issued});
    }
    return Response.json({command:{id:String(orders.length),bot,command:body.steps?.[0]??body,status:'succeeded',message:'Fixture'}});
 }
 const live={controls:true,availability:'live',capturedAt:Date.now()};
 const data={command:{...caps,command:issued,commands:issued?[{bot:'Scout',command:issued}]:[]},inventory:{...live,items:bot==='Scout'?(expandedPack?[item(563,'Law rune',9,0),item(1515,'Yew logs',1,1),item(1515,'Yew logs',1,2),item(385,'Shark',1,3),item(1275,'Rune pickaxe',1,4),...Array.from({length:10},(_,i)=>item(9000+i,'Fixture item '+i,1,5+i))]:Array.from({length:8},(_,i)=>changedSlot&&i===6?item(385,'Shark',1,i):item(1515,'Yew logs',1,i))):[]},
 equipment:{...live,items:[item(1265,'Bronze pickaxe',1,3),item(1061,'Leather boots',1,10)]},
 bank:{bank:{at:new Date().toISOString(),items:testingTransfers?bank.map(x=>x.id===385&&[3,4,5].includes(names.indexOf(bot))?{...x,count:[1,2,0][names.indexOf(bot)-3]}:x):bankChanged?bank.map(x=>x.id===563?{...x,count:199}:x):bank}},'fleet-data':[],updates:{bots:[]},quests:{scores:{},journals:{}},'map-bookmarks':{bookmarks:[]}};
 return Response.json(query.has('session')?{signedIn:true,configured:true}:data[view]??{});
};
`;
const checks = String.raw`
(async()=>{
 const tick=()=>new Promise(r=>setTimeout(r,50));
 async function until(test,label){for(let i=0;i<100;i++){const result=test();if(result)return result;await tick()}throw Error(label)}
 const desk=await until(()=>document.querySelector('fleet-roster')?.shadowRoot,'Roster');
 const host=document.querySelector('#item-desk'),root=host.firstElementChild.shadowRoot;
 const el=s=>root.querySelector(s),find=s=>document.querySelector(s);
 const check=(ok,label)=>{if(!ok)throw Error(label)};
 const act=key=>{const b=desk.querySelector('[data-act="'+key+'"]');check(b&&!b.disabled,'Unavailable roster action '+key);b.click()};
 const click=key=>{const b=el('[data-a="'+key+'"]');check(b&&!b.disabled,'Unavailable item action '+key+' '+el('#modal').textContent.slice(-100));b.click()};
 const set=(node,v)=>{check(node,'Missing input');node.value=v;node.dispatchEvent(new Event(node.tagName==='SELECT'?'change':'input',{bubbles:true}))};
 const modal=()=>el('#modal');
 const opened=()=>until(()=>host.open&&modal().open,'Review not opened');
 const app=()=>until(()=>host.open&&el('#app main')&&!el('#app').hidden,'Overlay not opened');
 const close=async()=>{if(host.open)host.close();await tick();check(!find('dialog[open]'),'No leftover dialogs')};
 const back=async()=>{if(desk.host.hasAttribute('inspecting')){act('back');await until(()=>!desk.host.hasAttribute('inspecting'),'Return to roster')}};
 const account=async i=>{await back();act('account:'+i);await tick()};
 const tab=async i=>{act('tab:'+i);await until(()=>desk.querySelector('#items'),'Inspector reading not available')};
 // Ordinary workflow steps ensure an item is selected; gesture tests use raw clicks.
 const slot=i=>{if(rb('slot:'+i)?.getAttribute('aria-pressed')!=='true')act('slot:'+i)};
 const mslot=(i,modifier='ctrlKey')=>{const b=rb('slot:'+i);check(b&&!b.disabled,'Modifier slot '+i);b.dispatchEvent(new MouseEvent('click',{bubbles:true,[modifier]:true}))};
 const selectedSlots=cls=>[...desk.querySelectorAll(cls+'[aria-pressed=true]')].map(b=>Number(b.dataset.act.split(':')[1])).sort((a,b)=>a-b).join(',');
 const checkGestures=cls=>{
  check(!desk.querySelector('.drag-hint'),'No redundant item help text');
  // Start by clearing any ordinary selection, then use real click event semantics.
  for(const b of [...desk.querySelectorAll(cls+'[aria-pressed=true]')])if(b.isConnected)b.click();
  act('slot:0');check(selectedSlots(cls)==='0','Plain click selects one');
  mslot(2);check(selectedSlots(cls)==='0,2','Ctrl extends selection without a range');
  mslot(1,'metaKey');check(selectedSlots(cls)==='0,1,2','Command extends selection');
  mslot(2);check(selectedSlots(cls)==='0,1','Modifier deselects an existing item');
  act('slot:3');check(selectedSlots(cls)==='3','Plain click replaces a batch');
  act('slot:3');check(selectedSlots(cls)==='','Plain click toggles selected item off');
  mslot(0);mslot(2,'shiftKey');check(selectedSlots(cls)==='2','Shift is an ordinary click, no range');
  mslot(0);act('slot:0');check(selectedSlots(cls)==='','Plain click on selected member clears selection');
  mslot(0);mslot(0);check(selectedSlots(cls)==='','Last modifier deselection closes selection');
 };
 const item=async kind=>{act('item:'+kind);await opened();check(document.querySelectorAll('dialog[open]').length===1,'One dialog layer')};
 const stage=async()=>{click('stage-review');await tick();check(!host.open,'Return to roster after staging')};
 const send=async()=>{click('run');await until(()=>host.open&&!modal().open&&el('#app').innerText.includes('Command receipts'),'Receipt');await close();if(desk.querySelector('.tabs [aria-pressed=true]')?.dataset.act.match(/^tab:[123]$/))await until(()=>desk.querySelector('#items'),'Readings after send')};
 const stock=async()=>{await back();act('quick:stock');await app()};
 const rb=key=>desk.querySelector('[data-act="'+key+'"]');
 const dragEvent=(node,type,data)=>node.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,composed:true,dataTransfer:data}));
 const dragStart=i=>{const source=rb('slot:'+i),data=new DataTransfer();check(source?.draggable,'Occupied draggable slot');dragEvent(source,'dragstart',data);return {source,data}};
 const dragOver=(d,i)=>!dragEvent(rb('tab:'+i),'dragover',d.data);
 const dragDrop=(d,i)=>{dragEvent(rb('tab:'+i),'drop',d.data);dragEvent(d.source,'dragend',d.data)};
 const dragTo=async(i,t)=>{const d=dragStart(i);check(dragOver(d,t)&&rb('tab:'+t).classList.contains('drop-hover'),'Valid highlighted drop target');dragDrop(d,t);await opened()};
 const noWrites=(n,label)=>check(orders.length===n&&!host.open,label);

 await until(()=>desk.querySelector('.row'),'Rows');
 // A fresh isolated page for the actual mouse-gesture test avoids receipt/queue
 // refreshes from the longer scripted test suite.
 if(new URLSearchParams(location.search).has('native')){
  await account(0);await tab(1);
  await until(()=>rb('slot:0')?.draggable,'Native drag source');
  smoke.dataset.smoke='passed';document.title='PASS · Native drag fixture';return;
 }

 check(!desk.querySelector('#app').innerText.includes('.action-menu{'),'No rendered CSS source');
 check(!desk.querySelector('nav [data-act="quick:items"]')&&!desk.querySelector('nav [data-act="quick:trade"]'),'No duplicate workspace');
 await stock();
 check(el('tbody').rows.length===names.length&&!el('header nav'),'Supplies only');
 check(el('.brand').textContent==='Supplies'&&!el('#app').textContent.includes('Fleet stock')&&!el('[aria-label^="Inspect item for"]'),'One Supplies title and one account inspection route');
 check(!el('.board')&&!el('#bankBody')&&!el('#bagTerm'),'Retired workspace is absent');
 await until(()=>el('[data-art="563"] canvas'),'Missing item art');
 click('stockitem:563');click('inspect-stock:1');await tick();
 check(!host.open&&desk.querySelector('#identity h2').textContent==='Mage'&&desk.querySelector('[data-act="tab:2"]').getAttribute('aria-pressed')==='true'&&desk.querySelector('#readout').textContent.includes('Law rune'),'Stock locates roster slot');
 await account(0);await tab(1);slot(6);
 check(!desk.querySelector('[data-act="manage"]')&&desk.querySelector('#readout').textContent.includes('Yew logs'),'Inline backpack actions');
 check(!desk.querySelector('.cap h3')&&desk.querySelector('.cap small').textContent.includes('/ 28 slots'),'Backpack has capacity without duplicate title');
 check(!desk.querySelector('.identity .meta').textContent.includes(desk.querySelector('.maptag b').textContent),'Location appears on map, not identity');
 act('quantity:8');await item('Deposit');check(modal().textContent.includes('8 × Yew logs'),'Visual quantity');await stage();
 await tab(2);check(!desk.querySelector('.cap h3')&&desk.querySelector('.cap small').textContent.includes('items'),'Bank has count without duplicate title');slot(3);act('quantity:5');await item('Withdraw');check(modal().textContent.includes('5 × Steel bar'),'Visual bank withdrawal');await stage();
 await back();act('quick:tray');await opened();
 check(modal().textContent.includes('8 × Yew logs')&&modal().textContent.includes('5 × Steel bar'),'Mixed tray');
 click('up:1');click('edit:0');set(el('#editQty'),'12');click('update');
 check(modal().textContent.includes('12 × Steel bar'),'Tray edit and reorder');
 await send();
 check(orders.length===1&&orders[0].bot==='Scout'&&orders[0].body.steps[0].action==='withdraw'&&orders[0].body.steps[0].items[0].quantity===12&&orders[0].body.steps[1].action==='deposit','Correct reviewed payload order');
 await account(2);await tab(2);slot(2);await item('Equip');check(modal().textContent.includes('Bronze pickaxe')&&modal().textContent.includes('Rune pickaxe'),'Replacement preview');await send();
 check(orders.at(-1).body.steps.map(s=>s.action).join()==='withdraw,equip','Withdraw and equip');
 await tab(3);slot(9);await item('Unequip');await send();check(orders.at(-1).body.action==='unequip','Unequip');
 await item('loadouts');click('preset:0');check(modal().textContent.includes('Rune pickaxe'),'Loadout still reachable in Gear');click('close');await tick();
 await account(0);await tab(1);slot(6);
 changedSlot=true;await item('drop');check(modal().textContent.includes('slot changed')&&!el('[data-a="execute"]'),'Reject changed slot after fresh read');await close();
 await until(()=>desk.querySelector('[data-act="item:eat"]'),'Fresh replacement reading in roster');changedSlot=false;slot(6);await item('eat');check(modal().textContent.includes('slot changed'),'Do not act on cached replacement');await close();
 slot(6);await item('drop');click('close');await tick();check(!instant.length&&!host.open,'Cancelled immediate drop');
 await item('drop');click('execute');await until(()=>modal().textContent.includes('Inventory updated'),'Drop response');await close();
 check(instant.length===1&&instant[0].slot===6&&instant[0].id===1515&&instant[0].count===1,'Exact immediate slot');
 // Every drag direction uses the existing reviewed command, not an immediate inventory write.
 const beforeDrag=orders.length;
 let d=dragStart(0);
 check(rb('tab:2').classList.contains('drop-target')&&!rb('tab:3').classList.contains('drop-target'),'Only valid item destinations highlighted');
 check(!dragOver(d,1)&&!dragOver(d,3),'Same tab and nonwearable destination rejected');
 dragDrop(d,3);await tick();noWrites(beforeDrag,'Invalid drop did not open a review or send');
 check(!desk.querySelector('.drop-target,.drag-source'),'Cancelled drag clears highlights');
 const foreign=new DataTransfer();foreign.setData('application/x-fleet-desk-item','fleet-item');
 dragEvent(rb('tab:2'),'drop',foreign);await tick();noWrites(beforeDrag,'External data is not an active drag');
 await dragTo(0,2);check(modal().textContent.includes('1 × Yew logs')&&orders.length===beforeDrag,'Drag one slot, not all identical items');await send();
 check(orders.at(-1).body.action==='deposit'&&orders.at(-1).body.items[0].quantity===1,'Single drag payload');
 checkGestures('.bagitem');
 mslot(0);mslot(2);mslot(6);
 check(desk.querySelectorAll('.bagitem[aria-pressed=true]').length===3&&desk.querySelector('#readout').textContent.includes('3 selected slots'),'Independent occupied slot selection');
 check(!rb('item:drop')&&!rb('item:eat'),'No destructive multi-selection action');
 check(!desk.querySelector('#readout').textContent.includes('Ctrl/⌘-click'),'No redundant selection help text');
 d=dragStart(2);check(!dragOver(d,3)&&dragOver(d,2),'Selected group only targets Bank');dragDrop(d,2);await opened();
 check(modal().textContent.includes('3 × Yew logs'),'Dragged group aggregates duplicate IDs');await send();
 check(orders.at(-1).body.items.length===1&&orders.at(-1).body.items[0].quantity===3,'Exact group drag payload');
 await item('deposit-others');check(modal().textContent.includes('5 × Yew logs'),'Deposit complement excludes selected slots');await send();
 check(orders.at(-1).body.items[0].quantity===5,'Complement payload');
 const beforeStale=orders.length;
 d=dragStart(0);changedSlot=true;check(dragOver(d,2),'Group target accepted');dragDrop(d,2);await opened();check(modal().textContent.includes('slot changed')&&!el('[data-a="run"]'),'Fresh read rejects stale group');await close();
 await until(()=>rb('item:deposit-selected')?.disabled&&desk.querySelector('#readout')?.textContent.includes('Selected slots changed'),'Stale group reading');check(rb('item:deposit-selected').disabled&&desk.querySelector('#readout').textContent.includes('Selected slots changed'),'Stale group visibly disabled');
 act('pack-clear');mslot(6);changedSlot=false;await item('deposit-others');
 check(modal().textContent.includes('slot changed')&&!el('[data-a="run"]'),'Complement validates protected slots too');await close();
 noWrites(beforeStale,'Neither stale selection nor stale complement sent');
 act('pack-clear');mslot(0);mslot(2);
 d=dragStart(0);await account(1);dragDrop(d,2);await tick();noWrites(beforeStale,'Drag cannot retarget another bot');
 await account(0);check(!rb('item:deposit-selected'),'Selection cleared when changing account');
 // Fresh bank quantity, bank-to-gear, gear-to-bank and gear-to-backpack.
 await tab(2);slot(0);act('quantity:5');await dragTo(0,1);check(modal().textContent.includes('5 × Law rune'),'Bank drag uses selected quantity');await send();
 check(orders.at(-1).body.action==='withdraw'&&orders.at(-1).body.items[0].quantity===5,'Bank drag payload');
 d=dragStart(0);bankChanged=true;check(dragOver(d,1),'Bank target accepted');dragDrop(d,1);await opened();check(modal().textContent.includes('Bank stock changed')&&!el('[data-a="run"]'),'Reject changed bank drag');await close();bankChanged=false;
 slot(2);await dragTo(2,3);check(modal().textContent.includes('Withdraw & equip')&&modal().textContent.includes('Bronze pickaxe'),'Bank to gear replacement review');await send();
 check(orders.at(-1).body.steps.map(s=>s.action).join()==='withdraw,equip','Bank to gear payload');
 await tab(3);await dragTo(9,1);await send();check(orders.at(-1).body.action==='unequip','Gear to backpack payload');
 await dragTo(9,2);check(modal().textContent.includes('Unequip & bank 1 × Leather boots'),'Gear to bank review labels both actions');await send();check(orders.at(-1).body.steps.map(s=>s.action).join()==='unequip,deposit','Gear to bank payload');
 // More distinct selections than the sequence step limit, including an actual stack.
 expandedPack=true;await dragTo(9,1);await close();await tab(1);await dragTo(4,3);
 check(modal().textContent.includes('Equip 1 × Rune pickaxe'),'Pack to gear');await send();check(orders.at(-1).body.action==='equip','Pack to gear payload');
 checkGestures('.bagitem');mslot(0);mslot(2);mslot(3);await item('deposit-selected');
 check(modal().textContent.includes('9 × Law rune')&&modal().textContent.includes('1 × Yew logs')&&modal().textContent.includes('1 × Shark'),'Mixed selection stack and distinct item quantities');await send();
 check(orders.at(-1).body.items.map(x=>x.item+':'+x.quantity).join(',')==='563:9,1515:1,385:1','One grouped deposit');
 for(let i=0;i<15;i++)if(rb('slot:'+i).getAttribute('aria-pressed')!=='true')mslot(i);check(desk.querySelectorAll('.bagitem[aria-pressed=true]').length===15&&rb('item:deposit-others').disabled,'Select all actual slots');
 await item('deposit-selected');check(!el('[data-a="run"]').disabled,'Large selection stays within command step limit');await send();
 check(orders.at(-1).body.action==='deposit'&&orders.at(-1).body.items.length===14,'Large selection in one deposit step');
 act('pack-clear');expandedPack=false;await tab(3);await dragTo(9,1);await close();

 await tab(2);slot(3);act('quantity:50');await item('Withdraw');
 check(el('[data-a="run"]').disabled,'Capacity guard');click('close');await tick();
 slot(3);act('quantity:50');desk.querySelector('#item-noted').click();desk.querySelector('#item-defer').click();
 await item('Withdraw');await send();
 check(orders.at(-1).body.queueAtBank&&orders.at(-1).body.items[0].noted&&orders.at(-1).body.items[0].quantity===50,'Noted deferred withdrawal');
 // Bank multi-selection uses a non-modal review and one explicit withdrawal.
 await tab(2);checkGestures('.bankitem');act('slot:0');act('quantity:5');mslot(1);check(desk.querySelector('#bank-qty-563').value==='5','Extending single selection preserves quantity');mslot(3);
 const popup=desk.querySelector('#withdrawal'), qtyFor=id=>desk.querySelector('#bank-qty-'+id);
 const bankPreset=(id,label)=>[...popup.querySelectorAll('[data-act^="bank-amount:'+id+':"]')].find(b=>b.textContent===label);
 check(popup.querySelectorAll('.withdraw-choice').length===3&&!popup.hidden,'Bank selection popup');
 const box=popup.getBoundingClientRect(),pane=desk.querySelector('#inspector').getBoundingClientRect();
 check(box.width>0&&box.left>=0&&box.right<=innerWidth&&box.bottom<=innerHeight+1,'Withdrawal panel within viewport');
 check(innerWidth<=880?desk.querySelector('#inspector').contains(popup):box.right<=pane.left,'Bank panel placement');
 for(const label of ['1','5','10','50','All','All but one','Fill'])check(bankPreset(563,label),'Missing preset '+label);
 bankPreset(563,'All but one').click();check(qtyFor(563).value==='199','Leave one in bank');
 // The rendered bank can outlive the cache TTL between two clicks.
 try {
  cacheOffset=31000;
  bankPreset(563,'5').click();
  check(popup.textContent.includes('11/28')&&desk.querySelector('#bank-defer')&&desk.querySelector('#bank-note-2353'),'Expired cache preserves stackability, notes and waiting');
 } finally { cacheOffset=0; }
 bankPreset(2353,'50').click();
 check(rb('bank-review').disabled,'Mixed non-stackable capacity guard');
 desk.querySelector('#bank-note-2353').click();
 bankPreset(385,'Fill').click();check(qtyFor(385).value==='18'&&popup.textContent.includes('28/28'),'Fill accounts for stack, notes and occupied slots');
 const shark=qtyFor(385);shark.focus();set(shark,'0');check(rb('bank-review').disabled&&desk.activeElement===shark,'Quantity guard preserves caret');
 set(shark,'1.2');check(rb('bank-review').disabled,'Fraction rejected');
 set(shark,'101');check(rb('bank-review').disabled,'Overdraft rejected');
 set(shark,'3');check(!rb('bank-review').disabled,'Valid corrected batch');
 set(desk.querySelector('#find'),'law');act('sortbank');
 check(desk.querySelectorAll('.bankitem').length===1&&qtyFor(385).value==='3','Filter preserves hidden rows');
 set(desk.querySelector('#find'),'');act('sortbank');check(!rb('bank-toggle')&&!desk.querySelector('.bank-dock'),'Open withdrawal has no duplicate selection controls');act('bank-hide');check(popup.hidden&&rb('bank-toggle')&&desk.querySelector('.bank-dock').textContent.includes('3 selected'),'Hide selection keeps a single restore control');
 act('bank-toggle');check(!popup.hidden&&!rb('bank-toggle')&&qtyFor(563).value==='5','Reopen preserves quantities without duplicate controls');
 act('bank-stock:385');await app();check(el('[data-a="stockitem:385"].selected'),'Find selected shark across fleet');await close();
 check(qtyFor(385).value==='3','Fleet stock preserves draft');
 const preBatch=orders.length;
 d=dragStart(0);check(dragOver(d,1)&&!dragOver(d,3),'Drag selected bank items to backpack only');dragDrop(d,1);
 check(rb('bank-send')&&popup.textContent.includes('Steel bar (noted)'),'Inline mixed drag review');
 noWrites(preBatch,'Review is non-modal and does not send');
 mslot(1);check(!rb('bank-send')&&popup.querySelectorAll('.withdraw-choice').length===2,'Editing grid invalidates review');
 mslot(1);set(qtyFor(385),'3');act('bank-review');act('bank-send');
 await until(()=>host.open&&!modal().open&&el('#app').innerText.includes('Command receipts'),'Withdrawal receipt');await close();
 check(orders.length===preBatch+1&&orders.at(-1).bot==='Scout'&&orders.at(-1).body.action==='withdraw'&&
    orders.at(-1).body.items.map(x=>[x.item,x.quantity,x.noted].join(':')).join(',')==='563:5:false,2353:50:true,385:3:false','One exact mixed withdrawal');
 check(popup.hidden&&!rb('bank-send'),'Accepted batch cleared');
 await until(()=>rb('slot:0')&&!rb('slot:0').disabled,'Fresh bank reading after withdrawal');
 mslot(0);mslot(1);act('bank-review');bankChanged=true;act('bank-send');await opened();
 check(modal().textContent.includes('Bank stock changed')&&orders.length===preBatch+1,'Fresh bank stock check rejects entire stale batch');
 await close();bankChanged=false;act('bank-edit');act('bank-clear');mslot(3);mslot(1);
 desk.querySelector('#bank-defer').click();act('bank-review');act('bank-stage');
 await until(()=>!host.open&&popup.hidden,'Staging clears accepted draft');
 check(orders.length===preBatch+1,'Staging did not send');
 act('quick:tray');await opened();await send();
 check(orders.at(-1).body.action==='withdraw'&&orders.at(-1).body.queueAtBank&&orders.at(-1).body.items.length===2,'Deferred batch preserved through tray');
 mslot(1);await account(1);await account(0);await tab(2);
 check(!rb('bank-review')&&!desk.querySelector('.bankitem[aria-pressed=true]'),'Bank selection account isolation');
 // Trade starts from the selected item and quantity, keeps the selected sender.
 await tab(2);slot(0);act('quantity:50');act('item:trade');await app();
 check(!el('#app').textContent.includes('Click or drag stacks')&&!el('#app').textContent.includes('Deposit each delivery after trading'),'Trade has no redundant operating instructions');
 check(el('.tx-direct')&&el('#tx-qty-563').value==='50'&&!el('[data-recipient]:checked'),'Prefilled offer and explicit recipient');
 el('[data-recipient="1"]').click();const qty=el('#tx-qty-563');qty.focus();set(qty,'201');
 check(root.activeElement===qty&&qty.isConnected&&el('[data-a="tx:review"]').disabled,'Numeric caret and overdraft');
 set(qty,'50');click('tx:delivery');check(el('[data-recipient="1"]').checked&&el('#tx-qty-563').value==='50','Delivery retains cart');
 click('tx:delivery');await close();
 await stock();click('stockitem:563');click('supply:8:bank');await opened();
 check(el('#keep-offer')&&el('#replace-offer'),'Existing offer not overwritten by a different sender');
 el('#keep-offer').click();await app();check(el('#tx-qty-563').value==='50','Resume draft');

 click('tx:review');await opened();await send();
 check(orders.at(-1).body.items[0].quantity===50&&orders.at(-1).body.partner==='Mage','Direct offer');
 await account(0);await tab(2);slot(0);act('quantity:10');act('item:trade');await app();
 click('tx:advanced');await until(()=>find('#action-editor[open] #command-submit:enabled:not([hidden])'),'Manual editor');
 check(!host.open&&document.querySelectorAll('dialog[open]').length===1,'Manual trade never stacks dialogs');
 find('#command-partner').value='My player';check(find('#command-manual-recipient').checked,'Manual recipient opt-in');
 find('#command-submit').click();await opened();
 check(modal().textContent.includes('Manual recipient')&&modal().textContent.includes('My player'),'Manual trade preserves offer');
 await send();check(!JSON.parse(localStorage.getItem('fleet-desk:workspace:1')).drafts[0].cart.length,'Staged manual offer cleared');check(orders.at(-1).body.manualRecipient&&orders.at(-1).body.partner==='My player'&&orders.at(-1).body.items[0].quantity===10,'Manual trade payload');
 act('quick:collect');await app();
 check(!el('#app').textContent.includes('Only the excess moves')&&!el('#app').textContent.includes('Review covers only this transfer')&&!el('#app').textContent.includes('Selected: ')&&el('#tx-reserve'),'Collect preserves reserve without redundant instructions');
 check(el('.tx-collect')&&el('#tx-owner').value==='0'&&!el('[data-a="tx:mode:1"]')&&!el('[data-a="tx:mode:3"]'),'Focused collection and no obsolete modes');
 set(el('#tx-item-filter'),'law');click('tx:key:563');click('tx:all');set(el('#tx-reserve'),'');
 check(el('[data-a="tx:review"]').disabled,'Blank reserve');
 set(el('#tx-reserve'),'185');click('tx:review');await opened();
 check(!el('[data-a="run-now"]'),'Bank collection not immediate');await send();
 const allWorkers=steps=>steps.map(s=>s.partner).join()===names.slice(1).join();
 check(orders.at(-1).bot==='Scout'&&allWorkers(orders.at(-1).body.steps)&&orders.at(-1).body.steps.every(s=>s.transfer.reserve===185&&s.items[0].quantity===15),'Collect to inspected bot');
 act('quick:collect');await app();click('tx:all');click('tx:delivery');click('tx:review');await opened();
 check(el('[data-a="run-now"]').textContent.includes((names.length-1)+' workers'),'Immediate collection');click('run-now');await until(()=>el('#app').innerText.includes('Command receipts'),'Immediate receipt');await close();
 check(orders.at(-1).body.action==='collect-now'&&allWorkers(orders.at(-1).body.steps),'One immediate collection request');
 await back();desk.querySelector('[aria-label="Select Thief"]').click();desk.querySelector('[aria-label="Select Second"]').click();
 reducedStock=true;act('team:banking');await opened();set(el('#batch-direction'),'bank');
 const cell=el('#batch-grid [data-key="563"]');check(cell,'Visible group item');cell.click();
 [...el('#batch-amounts').querySelectorAll('button')].find(b=>b.textContent==='All per bot').click();el('#batch-stage').click();
 check(modal().textContent.includes('1 × Law rune')&&modal().textContent.includes('2 × Law rune'),'All per account uses each balance');
 click('close');await opened();check(el('#batch-count').disabled,'Back preserves group query and quantity mode');
 [...el('#batch-amounts').querySelectorAll('button')].find(b=>b.textContent==='1').click();
 set(el('#batch-count'),'1');el('#batch-stage').click();
 const start=orders.length;rejectOnce='Second';click('run');await until(()=>modal().textContent.includes('Accepted actions were removed'),'Partial success');
 check(orders.length===start+1,'Accepted only one');click('remaining');
 check(modal().textContent.includes('Second')&&!modal().textContent.includes('Thief'),'Only failed account remains');
 await send();check(orders.slice(start).map(o=>o.bot).join(',')==='Thief,Second','No duplicate accepted action');
 check(desk.querySelector('footer.selected').textContent.includes('2 selected'),'Preserve group selection');
 act('clear');await account(0);act('account-tools');
 check(desk.querySelector('#action-menu')&&!find('#account-tools')&&!desk.querySelector('#action-menu [data-act="quick:items"]'),'Tools dropdown only');
 act('tool:history');await until(()=>find('#command-history').open,'History from tools');find('#command-history-close').click();await tick();
 check(!find('dialog[open]'),'No leftover dialogs');
 issued={id:'wait',bot:'Scout',status:'waiting',message:'Waiting',command:{action:'deposit',items:[{item:'1515',quantity:1,noted:false}]}};
 await tab(1);slot(0);await item('Deposit');await send();
 await until(()=>find('[data-command-monitor="Scout"]:not([hidden])'),'Queue monitor updated');
 act('account-tools');act('tool:queue');await until(()=>find('#action-editor[open]')&&!find('#command-run-now').hidden,'Queue monitor in tools');
 const before=orders.length,confirmBefore=window.confirm;
 window.confirm=()=>false;find('#command-run-now').click();await tick();check(orders.length===before,'Cancelled escalation');
 window.confirm=()=>true;find('#command-run-now').click();await tick();window.confirm=confirmBefore;
 check(orders.at(-1).body.action==='run-now'&&orders.at(-1).body.commandId==='wait','Explicit run now');
 find('#action-editor [data-close]').click();await tick();
 check(artRequests===1,'Single artwork load');
 if(!smoke.dataset.smoke){smoke.dataset.smoke='passed';document.title='PASS · Items'}
})().catch(fail);
`;
process.stdout.write(
    fleetPage({
        nonce: 'smoke',
        refreshSeconds: 60,
        displayTimeZone: 'UTC',
        fleetStyle: await Bun.file(new URL('dashboard-fleet.css', import.meta.url)).text(),
        controls: [fixture, controls, checks].join('\n'),
        data: {
            checkedAt: new Date().toISOString(),
            supportsTemporaryCommands: true,
            bots: names.map((name) => ({ name, status: 'Online' as const, activity: 'Mining', lastActivity: null })),
        },
        questCatalog: [],
    }),
);
