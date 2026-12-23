// bun control/dashboard-items-smoke.ts > items-smoke.html
// Open locally in Chromium. All reads and writes are intercepted by this fixture.
import { buildFleetControls } from './dashboard-presentation';
import { fleetPage } from './dashboard-fleet-page';
const art = Buffer.from(await Bun.file(new URL('./dashboard-items.webp', import.meta.url)).arrayBuffer()).toString('base64');
const names = ['Scout', 'Mage', 'Drifter', 'Thief', 'Second', 'Third', 'Miner', 'Smith', 'Fisher'];
const controls = await buildFleetControls(import.meta.dir);
const fixture = String.raw`
const names = ${JSON.stringify(names)};
const orders = [], instant = [];
for (const key of ['stars','layouts']) localStorage.removeItem('fleet-items:' + key);
sessionStorage.removeItem('fleet-desk:workspace:1');
localStorage.removeItem('fleet-desk:workspace:1');
let artRequests=0;
let issued, rejectOnce, testingTransfers=false, reducedStock=false;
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
       if (reducedStock && ['Thief','Second'].includes(name)) bank.bank.items.find(x=>x.id===563).count=1;
       rows[name]={data:{},pack,gear,bank:bank.bank};
       versions[name]=String(testingTransfers)+'/'+String(reducedStock);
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
 const data={command:{...caps,command:issued,commands:issued?[{bot:'Scout',command:issued}]:[]},inventory:{...live,items:bot==='Scout'?Array.from({length:8},(_,i)=>item(1515,'Yew logs',1,i)):[]},
 equipment:{...live,items:[item(1265,'Bronze pickaxe',1,3),item(1061,'Leather boots',1,10)]},
 bank:{bank:{at:new Date().toISOString(),items:testingTransfers?bank.map(x=>x.id===385&&[3,4,5].includes(names.indexOf(bot))?{...x,count:[1,2,0][names.indexOf(bot)-3]}:x):bank}},'fleet-data':[],updates:{bots:[]},quests:{scores:{},journals:{}},'map-bookmarks':{bookmarks:[]}};
 return Response.json(query.has('session')?{signedIn:true,configured:true}:data[view]??{});
};
`;
const checks = String.raw`
(async()=>{
 const tick=()=>new Promise(r=>setTimeout(r,50));
 await tick();
 const desk=document.querySelector('fleet-roster').shadowRoot;
 const act=key=>desk.querySelector('[data-act="'+key+'"]').click();
 const closeTools=()=>document.querySelector('[data-close-tools]').click();
 const fleetStock=()=>{act('controls');[...desk.querySelectorAll('#modal button')].find(b=>b.textContent==='Fleet stock').click()};
 fleetStock();
 await tick();
 const root=document.querySelector('#item-desk>div').shadowRoot;
 const el=s=>root.querySelector(s);
 const click=a=>{
   const b=el('[data-a="'+a+'"]');
   if(!b||b.disabled)throw Error('Unavailable '+a+' '+(a==='tx:review'?el('.tx').innerText.slice(-220):el('dialog').innerText.slice(-200)));
   b.click()
 };
 function set(s,v){
    const input=el(s);
    if(!input)throw Error('Missing item control '+s);
    input.value=v;input.dispatchEvent(new Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}));
 }
 function check(ok,label){if(!ok)throw Error(label)}
 async function send(){
    click('review');click('run');await tick();
    check(!el('dialog').open,'Submission failed');
 }
 for(let i=0;i<80&&!el('tbody');i++)await tick();
 check(el('tbody')?.rows.length===9,'Fleet count');
 const [manageBox,transferBox]=[...el('.stock-actions').children].map(b=>b.getBoundingClientRect());
 check(transferBox.left>=manageBox.right+4 || transferBox.top>=manageBox.bottom+4,'Separate stock actions');
 for(let i=0;i<60&&!el('[data-art="563"] canvas');i++)await tick();
 const rune=el('[data-art="563"] canvas');
 check(rune?.getContext('2d').getImageData(0,0,32,32).data.some((v,i)=>i%4===3&&v),'Missing law rune art');
 check(rune.parentElement.getAttribute('aria-label')==='Law rune','Missing accessible item name');
 click('stockitem:563');click('inspect-stock:1');await tick();
 const compact=document.querySelector('.inspected .desk-inspector[data-tab="bank"]');
 check(compact?.closest('.inspected').dataset.name==='Mage' && compact.querySelector('input').value==='Law rune'
    && compact.querySelectorAll('.inspect-item').length===1 && !document.querySelector('#item-desk').open,'Stock opens filtered compact bank');
 closeTools();fleetStock();await tick();
 click('locate:0');click('part:pack');click('pick:pack:1515');click('amount:qty:8');click('stage:Deposit');click('undo');
 check(el('[data-a="review"]').disabled,'Undo');
 click('stage:Deposit');await send();
 click('page:stock');set('#stockText','563');click('supply:0:bank');
 check(!el('[data-recipient]:checked') && el('[data-a="tx:review"]').disabled,'Explicit recipient');
 el('[data-recipient="1"]').click();
 const quantity=el('#tx-qty-563');quantity.focus();set('#tx-qty-563','201');
 check(root.activeElement===quantity && quantity.isConnected,'Keep numeric caret on update');
 check(el('[data-a="tx:review"]').disabled,'Overdraft');
 set('#tx-qty-563','50');
 click('tx:delivery');
 check(el('[data-recipient="1"]').checked && el('#tx-qty-563').value==='50','Delivery keeps offer');
 click('tx:delivery');
 check(el('[data-a="tx:destination:bank"]') && el('#tx-qty-563').value==='50','Restore meeting');
 const recipient=el('[data-recipient="1"]');
 check(recipient.getBoundingClientRect().width <= 20, 'Compact recipient radio');
 check(recipient.closest('label').querySelector('.tx-values .green').textContent==='+50','Recipient preview updates with quantity');
 click('page:stock');
 check(el('#stockText').value==='563','Stock search retained');
 click('page:transfers');click('tx:mode:2');click('tx:mode:0');
 check(el('[data-recipient="1"]').checked&&el('#tx-qty-563').value==='50','Offer retained');
 check(JSON.parse(localStorage.getItem('fleet-desk:workspace:1')).drafts[0].cart[0][1]===50,'Draft persisted');
 click('page:stock');set('#stockText','');click('stockitem:385');click('supply:8:bank');
 check(el('dialog').open && el('#keep-offer'),'Protect pending offer from Fleet stock');
 el('#keep-offer').click();
 check(el('[data-recipient="1"]').checked && el('#tx-qty-563').value==='50','Keep existing offer');
 click('tx:review');click('run');await tick();
 click('page:stock');click('locate:2');click('part:bank');set('#term','');click('pick:bank:1275');click('stage:Equip');await send();
 click('page:stock');set('#stockText','');click('stockitem:385');click('supply:8:bank');click('tx:mode:1');
 set('#tx-owner','8');set('#tx-key','385');
 for(const i of [3,4,5])el('[data-worker="'+i+'"]').click();
 set('#tx-amount','10');click('tx:review');click('run');await tick();
 click('page:stock');click('locate:6');click('loadouts');click('preset:0');click('applypreset');await send();
 click('page:stock');click('locate:7');click('part:bank');set('#term','');click('pick:bank:2353');
 const editor=el('#qty');editor.focus();
 set('#qty','100');check(root.activeElement===editor && editor.isConnected,'Keep bank quantity caret');
 check(el('[data-a="stage:Withdraw"]').disabled,'Capacity');
 set('#qty','12');click('stage:Withdraw');await send();
 check(orders.length===6,'Duplicate request');
 const [logs,runes,pick,food,kit,bars]=orders.map(x=>x.body);
 check(logs.action==='deposit'&&logs.items[0].quantity===8,'Logs');
 check(runes.transfer.destination==='bank'&&runes.partner==='Mage'&&runes.items[0].quantity===50,'Runes');
 check(pick.steps.map(s=>s.action).join()==='withdraw,equip','Gear');
 check(food.steps.map(s=>s.partner).join()==='Thief,Second,Third'&&food.steps.every(s=>s.transfer.destination==='bank'&&s.items[0].quantity===10),'Distribution');
 check(kit.steps.map(s=>s.action).join()==='withdraw,equip,withdraw'&&kit.steps.at(-1).items[0].quantity===4,'Loadout');
 check(bars.action==='withdraw'&&bars.items[0].quantity===12,'Bars');
 check(el('#app').scrollWidth<=innerWidth,'Overflow');
 click('page:items');click('bot:0');click('pick:pack:1515');click('fav');click('starfilter');
 check(el('#bankBody').textContent.includes('22'),'Favorite');
 click('fav');click('clearsearch');click('list');check(el('#bankBody').textContent.includes('Steel bar'),'Bank list');
 click('loadouts');click('savepreset');el('#presetName').value='Eight <logs>';click('save');
 check(el('dialog').textContent.includes('Eight <logs>')&&!el('dialog logs'),'Safe custom name');
 click('preset:3');check(el('dialog').textContent.includes('Already equipped'),'Satisfied loadout');
 click('loadouts');click('delete-layout:3');click('close');
 click('multi');click('pick:pack:1515');click('bulk');click('applypreset');
 click('pick:bank:2353');click('stage:Withdraw');click('review');
 click('up:1');click('edit:0');el('#editQty').value='12';click('update');
 check(el('dialog').innerText.includes('12 × Steel bar'),'Edit and reorder');
 click('remove:0');click('clear');click('pick:pack:1515');click('drop');
 check(el('dialog').open,'Drop confirmation');click('close');
 check(orders.length===6,'No writes from drafts');
 click('exit');await tick();
 act('account:0');act('quick:tools');await tick();
 const detail=()=>document.querySelector('.inspected .desk-inspector');
 async function waitForControl(selector,container=detail){
   for(let i=0;i<60;i++){
     await tick();
     const node=container()?.querySelector(selector);
     if(node)return node;
   }
   throw Error('Missing control '+selector);
 }
 check(document.querySelectorAll('.inspected .card-links svg').length===5,'Five account icons');
 document.querySelector('[data-inventory="Scout"]').click();
 check((await waitForControl('[aria-label="Find Yew logs across fleet"]')).closest('.inspect-item').querySelector('b').textContent==='8'&&!document.querySelector('#item-desk').open,'Inline bag');
 closeTools();act('tab:1');act('account:1');await tick();
 check(desk.querySelectorAll('.bagitem').length===28&&!desk.querySelector('.bagitem .thing'),'Account switch preserves tab');
 act('account:0');act('quick:tools');await tick();
 document.querySelector('[data-bank="Scout"]').click();
 check((await waitForControl('[aria-label="Transfer Law rune"]')).closest('.inspect-item').querySelector('b').textContent==='200','Inline bank');
 document.querySelector('[data-equipment="Scout"]').click();await tick();
 check(detail().textContent.includes('Bronze pickaxe'),'Inline gear');
 detail().querySelector('button').click();await tick();
 check(el('.gear')?.innerText.includes('Weapon'),'Equipment shortcut');
 const find=s=>document.querySelector(s), hit=s=>find(s).click();
 const editorReady=()=>waitForControl('#action-editor[open] #command-submit:enabled:not([hidden])',()=>document);
 check(!find('#command-dialog')&&!el('[data-a="commands"]'),'Legacy workspace removed');
 click('tab:pack');set('#bagTerm','385');check(!el('[data-slot]'),'Backpack filter');
 set('#bagTerm','1515');el('[data-slot="2"]').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));
 check(root.activeElement?.dataset.slot==='6','Arrow navigation');set('#bagTerm','');
 el('[data-slot="6"]').click();click('now:drop');click('close');
 check(!instant.length,'Cancelled drop');
 click('now:drop');click('execute');await tick();
 check(instant.length===1&&instant[0].slot===6&&instant[0].id===1515&&instant[0].count===1,'Exact immediate slot');
 click('pick:bank:2353');click('stage:Withdraw');click('review');click('bank-options:0');await editorReady();
 check(find('#command-stock option[value="2353"]')?.textContent==='Steel bar','Stock picker');
 hit('#action-editor [data-close]');await tick();click('undo');
 click('options:withdraw');await editorReady();
 check(find('#action-editor').open&&find('[data-command-item]').value==='Steel bar','Options prefill');
 check(find('#action-editor').scrollWidth<=find('#action-editor').clientWidth,'Editor overflow');
 find('[data-command-quantity]').value='40';hit('[data-command-noted]');hit('#command-wait-bank');hit('#command-submit');await tick();
 check(!find('#action-editor').open,'Noted staged');
 click('compose:travel');await editorReady();
 find('#command-travel-x').value=3185;find('#command-travel-y').value=3436;
 find('#command-travel-floor').value='0';hit('#command-submit');await tick();
 click('compose:trade');
 check(el('#replace-offer') && el('dialog').open,'Different sender must not silently overwrite a draft');
 el('#replace-offer').click();click('tx:advanced');await editorReady();
 find('#command-partner').value='My player';hit('#command-manual-recipient');
 find('[data-command-item]').value='Steel bar';find('[data-command-quantity]').value='4';hit('[data-command-noted]');
 hit('#command-submit');await tick();
 check(orders.length===6,'Drafts are local');
 click('exit');await tick();check(find('#commands-open').textContent.includes('(3)'),'Tray count');
 hit('#commands-open');await tick();check(el('dialog').open,'Reopen drafts');
 click('revise:2');await editorReady();
 check(find('#command-manual-recipient').checked && find('[data-command-noted]').checked,'Draft settings restored');
 find('[data-command-quantity]').value='5';hit('#command-submit');await tick();
 check(el('dialog').textContent.includes('Manual recipient')&&el('dialog').textContent.includes('Wait for bank'),'Review settings');
 click('run');await tick();
 const mixed=orders[6]?.body.steps;
 check(mixed?.length===3&&mixed[0].queueAtBank&&mixed[0].items[0].noted&&mixed[0].items[0].item==='2353'&&
 mixed[1].action==='travel'&&mixed[1].x===3185&&mixed[1].level===0&&mixed[2].manualRecipient&&
 mixed[2].partner==='My player'&&mixed[2].items[0].quantity===5,'Mixed tray');
 click('exit');await tick();hit('#commands-open');await tick();
 check(el('dialog').open && el('#sender'),'Empty tray opens Add action');
 click('close');click('exit');await tick();
 hit('[data-command-bot="Scout"]');await tick();
 check(el('.tx-direct'),'Transfers shortcut');
 click('tx:advanced');await editorReady();
 check(find('#command-action').value==='trade','Trade shortcut');
 find('#command-partner').value='mage';hit('#command-bank-recipient');
 find('[data-command-item]').value='563';find('[data-command-quantity]').value=20;hit('#command-submit');await tick();
 await send();check(orders[7]?.body.bankRecipientItems&&orders[7].body.partner==='Mage','Managed trade with banking');
 click('exit');await tick();
 testingTransfers=true;const start=orders.length;
 hit('#transfers-open');await tick();click('refresh');await tick();
 const fits=()=>check(el('#app').scrollWidth<=innerWidth,'Transfers overflow '+innerWidth);
 fits();
 set('#tx-owner','0');el('[data-recipient="1"]').click();
 set('#tx-search','law');click('tx:pick:563');set('#tx-qty-563','201');
 check(el('[data-a="tx:review"]').disabled,'Overdraw');
 set('#tx-qty-563','50');set('#tx-search','');
 const drag=new DataTransfer();
 for (const [node,type] of [[el('[data-a="tx:pick:385"]'),'dragstart'],[el('.tx-offer'),'dragover'],[el('.tx-offer'),'drop']])
   node.dispatchEvent(new DragEvent(type,{dataTransfer:drag,bubbles:true,cancelable:true}));
 click('tx:destination:pack');fits();
 click('tx:review');check(orders.length===start,'Local review');
 click('revise:0');await editorReady();
 find('[data-command-quantity]').value='45';hit('#command-submit');await tick();click('run');await tick();
 const direct=orders[start+0].body;
 check(direct.action==='transfer'&&direct.transfer.source==='bank'&&direct.transfer.destination==='pack'&&direct.items.length===2&&direct.items[0].quantity===45,'Edited multi-item offer');
 click('page:transfers');click('tx:mode:1');set('#tx-owner','8');set('#tx-key','385');
 const trio=()=>[3,4,5].forEach(i=>el('[data-worker="'+i+'"]').click());
 trio();set('#tx-amount','10');click('tx:split');set('#tx-amount','31');fits();
 check(el('.tx').textContent.includes('1 left with'),'Split remainder');
 click('tx:delivery');fits();check(el('.tx').innerText.includes('Carried') && !el('[data-a="tx:review"]').disabled,'Distribute here');
 click('tx:delivery');
 click('tx:review');click('run');await tick();
 check(orders[start+1].bot==='Fisher'&&orders[start+1].body.steps.map(x=>x.items[0].quantity).join()==='10,10,10','Split');
 click('page:transfers');click('tx:mode:3');set('#tx-owner','8');set('#tx-key','385');trio();fits();
 set('#tx-goal-3','11');check(el('.tx').textContent.includes('28 × Shark'),'Individual goal');
 click('tx:delivery');check(el('.tx').textContent.includes('31 × Shark'),'Restock carried counts');
 click('tx:delivery');check(el('#tx-goal-3').value==='11','Keep individual target');
 click('tx:apply');click('tx:review');click('run');await tick();
 check(orders[start+2].body.steps.map(x=>x.items[0].quantity).join()==='9,8,10'&&orders[start+2].body.steps.every(x=>x.transfer.target===10),'Restock');
 click('page:transfers');click('tx:mode:2');set('#tx-owner','0');set('#tx-key','563');click('tx:all');
 set('#tx-reserve','');check(el('[data-a="tx:review"]').disabled,'Blank reserve');
 set('#tx-reserve','185');fits();click('tx:delivery');fits();
 check(el('.tx').textContent.includes('Collect into one backpack') && !el('[data-a="tx:review"]').disabled,'Collect here');
 click('tx:mode:1');click('tx:mode:2');
 check(el('#tx-reserve').value==='185' && el('[role="switch"]').getAttribute('aria-checked')==='true','Restore collection');
 click('tx:delivery');click('tx:review');
 check(el('dialog').textContent.includes('Mage (bank) → Scout (bank)'),'Collector direction');
 check(!el('[data-a="run-now"]'),'Bank collection does not imply delivery to the current location');
 click('run');await tick();
 check(orders[start+3].bot==='Scout'&&orders[start+3].body.steps.length===8&&orders[start+3].body.steps.every(x=>x.transfer.reserve===185&&x.items[0].quantity===15),'8 workers in one queue');
 click('page:transfers');click('tx:mode:2');click('tx:all');click('tx:delivery');click('tx:review');
 check(el('[data-a="run-now"]').textContent==='Run now · 8 workers'&&el('[data-a="run"]').textContent==='Wait for safe checkpoints','Universal collection choice');
 click('run-now');await tick();
 check(orders.at(-1).bot==='Scout'&&orders.at(-1).body.action==='collect-now'&&orders.at(-1).body.steps.length===8&&orders.at(-1).body.steps.every(x=>x.transfer.destination==='here'&&x.transfer.reserve===185),'One immediate request for all 8 donors');
 click('exit');await tick();
 if(find('#account-tools').open)closeTools();
 if(innerWidth<=880)act('back');
 desk.querySelector('[aria-label="Select Thief"]').click();desk.querySelector('[aria-label="Select Second"]').click();
 act('team:compare');await tick();
 check(find('.skill-comparison thead').textContent==='SkillThiefSecond' && find('.skill-comparison tbody').rows.length>20,'Compare selected skills');
 hit('[data-daily-close]');await tick();
 fleetStock();await tick();set('#stockText','');
 click('locate:0');click('part:bank');click('visit');click('exit');await tick();
 reducedStock=true;
 act('team:banking');await waitForControl('dialog[open] #batch-direction',()=>root);
 check(el('#app').hidden && el('dialog').open,'Banking overlays Fleet without the Items workspace');
 el('#batch-direction').value='bank';el('#batch-direction').dispatchEvent(new Event('change'));
 set('#batch-item','563');set('#batch-count','50');
 check(el('#batch-stage').disabled&&el('#batch-checks').innerText.includes('Insufficient stock'),'Banking rechecks stock after the fleet preview');
 reducedStock=false;
 el('#batch-item').value='385';el('#batch-item').dispatchEvent(new Event('change'));
 el('#batch-count').value='2';el('#batch-count').dispatchEvent(new Event('input'));
 check(el('#batch-stage').textContent==='Review 1 of 2 accounts','Partial banking preview');
 el('#batch-stage').click();check(el('dialog').innerText.includes('Withdraw 2 × Shark'),'Bulk banking respects amount');
 check(!el('dialog').innerText.includes('Visit bank') && el('dialog').innerText.includes('excluded from this review'),'Unrelated work excluded');
 click('clear');for(let i=0;i<60 && find('#item-desk').open;i++)await tick();check(!find('#item-desk').open,'Banking returns directly to Fleet');
 hit('#commands-open');await tick();
 check(el('dialog').innerText.includes('Visit bank'),'Cancel keeps original tray');
 click('clear');click('exit');await tick();
 act('team:stock');await tick();
 check(el('tbody').rows.length===2,'Compare selected stock');
 click('exit');await tick();
 act('transfers');act('team:1');await tick();
 check(el('[data-worker="3"]').checked && el('[data-worker="4"]').checked,'Selection to distribute');
 click('exit');await tick();act('clear');
 hit('[data-deliver="Mage"]');await tick();fits();
 check(el('[data-recipient="1"]').checked && el('[role="switch"]').getAttribute('aria-checked')==='true' && !el('[data-a="tx:swap"]'),'Pinned recipient');
 set('#tx-owner','0');click('tx:pick:563');set('#tx-qty-563','12');
 set('#tx-draft','0');
 check(el('#tx-draft').value==='0' && !el('#tx-qty-563'),'Independent direct draft');
 set('#tx-draft','deliver-1');
 check(el('#tx-qty-563').value==='12' && el('[data-recipient="1"]').checked &&
    el('[role="switch"]').getAttribute('aria-checked')==='true','Restore recipient draft');
 click('tx:review');
 check(el('dialog').textContent.includes('Deliver to Mage'),'Delivery review');
 click('run');await tick();
 check(orders.at(-1).bot==='Scout'&&orders.at(-1).body.transfer.destination==='here','Delivery direction');
 click('exit');await tick();orders.splice(start);testingTransfers=false;
 issued={id:'live',editRevision:'a',bot:'Scout',status:'running',message:'Travelling',sequence:{id:'s',position:1,total:2},
    command:mixed[1],steps:[{command:mixed[1]},{command:orders[7].body}]};
 hit('[data-command-monitor="Scout"]');await tick();
 check(find('#command-stop').innerText==='Stop queue'&&find('#command-composer').hidden,'Running monitor');
 hit('#command-issued-actions button');await tick();
 check(find('#command-bank-recipient').checked&&find('#command-partner').readOnly,'Fixed recipient, preserved settings');
 find('[data-command-quantity]').value='17';hit('#command-submit');await tick();
 check(orders[8]?.body.action==='edit-command-step'&&orders[8].body.revision==='a'&&orders[8].body.command.items[0].quantity===17,'Edit issued step');
 hit('#action-editor [data-close]');await tick();
 hit('#session-open');await tick();
 const manage=[...document.querySelectorAll('#daily-body button')].find(b=>b.textContent==='Manage queue');
 check(manage,'Activity route');manage.click();await tick();
 hit('#command-stop');await tick();check(orders[9]?.body.action==='stop-command'&&find('#command-stop').hidden,'Stop queue');
 hit('#action-editor [data-close]');await tick();
 check(!document.querySelector('dialog[open]'),'No leftover dialogs');
 issued={id:'wait',bot:'Scout',status:'waiting',message:'Waiting',command:mixed[1]};
 hit('[data-command-monitor="Scout"]');await tick();
 check(!find('#command-run-now').hidden,'Run now available');
 const confirmBefore=window.confirm;
 window.confirm=()=>false;hit('#command-run-now');await tick();
 check(orders.length===10,'Cancelled run now');
 window.confirm=()=>true;hit('#command-run-now');await tick();window.confirm=confirmBefore;
 check(orders[10]?.body.action==='run-now'&&orders[10].body.commandId==='wait','Run now identifies command');
 hit('#action-editor [data-close]');await tick();
 issued={id:'collection',bot:'Scout',status:'running',message:'Preparing deliveries in parallel.',parallelDelivery:true,
    command:{action:'trade',partner:'Mage',items:[{item:'563',quantity:15}],transfer:{source:'bank',destination:'here',reserve:185}}};
 hit('[data-command-monitor="Scout"]');await tick();
 check(!find('#command-run-now').hidden&&find('#command-run-now').textContent==='Run now · all workers','Running collection can escalate');
 window.confirm=()=>true;hit('#command-run-now');await tick();window.confirm=confirmBefore;
 check(orders.at(-1).body.action==='run-now'&&orders.at(-1).body.commandId==='collection','Escalate the whole running collection');
 hit('#action-editor [data-close]');await tick();
 issued=undefined;
 if(desk.host.hasAttribute('inspecting'))act('back');
 desk.querySelector('[aria-label="Select Thief"]').click();desk.querySelector('[aria-label="Select Second"]').click();
 act('team:banking');await waitForControl('dialog[open] #batch-direction',()=>root);
 set('#batch-direction','bank');set('#batch-item','563');set('#batch-count','1');
 el('#batch-stage').click();
 const beforeRetry=orders.length;
 rejectOnce='Second';click('run');await tick();
 check(el('dialog').innerText.includes('Accepted actions were removed') && orders.length===beforeRetry+1,'Partial success reported');
 click('remaining');
 check(el('dialog').innerText.includes('Second')&&!el('dialog').innerText.includes('Thief'),'Review only failed accounts');
 click('run');await tick();
 check(orders.slice(beforeRetry).map(o=>o.bot).join(',')==='Thief,Second','No duplicate order on retry');
 click('exit');
 if(!smoke.dataset.smoke){check(artRequests===1,'Artwork reload');smoke.dataset.smoke='passed';document.title='PASS · Items'}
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
