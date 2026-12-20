// bun control/dashboard-items-smoke.ts > items-smoke.html
// Open locally in Chromium. All reads and writes are intercepted by this fixture.
import { buildFleetControls } from './dashboard-presentation';
import { fleetPage } from './dashboard-fleet-page';
const names = ['Scout', 'Mage', 'Drifter', 'Thief', 'Second', 'Third', 'Miner', 'Smith', 'Fisher'];
const controls = await buildFleetControls(import.meta.dir);
const fixture = String.raw`
const names = ${JSON.stringify(names)};
const orders = [];
const smoke = document.documentElement;
function fail(error) { smoke.dataset.smoke='failed'; document.title='FAIL · '+String(error) }
window.addEventListener('error', e=>fail(e.message));
window.addEventListener('unhandledrejection', e=>fail(e.reason));
const item = (id,name,count=1,slot=0)=>({id,name,count,slot,canDrop:true,canEat:id===385});
const bank=[item(563,'Law rune',200),item(385,'Shark',100,1),item(1275,'Rune pickaxe',1,2),item(2353,'Steel bar',100,3),item(1515,'Yew logs',22,4),item(1061,'Leather boots',1,5)];
const caps={canUseDailyCommands:true,canUseItemCommands:true,maxCommandSteps:8,
    catalog:{stackable:[563],worn:{1275:'righthand',1265:'righthand',1061:'feet'},twoHanded:[]}};
window.fetch=async (url,options)=>{
 const query=new URL(url,'https://fixture.invalid').searchParams, bot=query.get('bot'), view=query.get('view');
 if(options?.method==='POST'){
    if(view!=='command')throw Error('Unexpected write');
    const body=JSON.parse(options.body);
    orders.push({bot,body});
    return Response.json({command:{id:String(orders.length),bot,command:body.steps?.[0]??body,status:'succeeded',message:'Fixture'}});
 }
 const live={availability:'live',capturedAt:Date.now()};
 const data={command:{...caps,commands:[]},inventory:{...live,items:bot==='Scout'?Array.from({length:8},(_,i)=>item(1515,'Yew logs',1,i)):[]},
 equipment:{...live,items:[item(1265,'Bronze pickaxe',1,3),item(1061,'Leather boots',1,10)]},
 bank:{bank:{at:new Date().toISOString(),items:bank}},'fleet-data':[],updates:{bots:[]},quests:{scores:{},journals:{}},'map-bookmarks':{bookmarks:[]}};
 return Response.json(query.has('session')?{signedIn:true,configured:true}:data[view]??{});
};
`;
const checks = String.raw`
(async()=>{
 const tick=()=>new Promise(r=>setTimeout(r,50));
 await tick();
 document.querySelector('#stock-open').click();
 await tick();
 const root=document.querySelector('#item-desk>div').shadowRoot;
 const el=s=>root.querySelector(s);
 const click=a=>{
   const b=el('[data-a="'+a+'"]');
   if(!b||b.disabled)throw Error('Unavailable '+a+' '+el('dialog').innerText.slice(-200));
   b.click()
 };
 function set(s,v){
    const input=el(s);input.value=v;input.dispatchEvent(new Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}));
 }
 function check(ok,label){if(!ok)throw Error(label)}
 async function send(){
    click('review');click('run');await tick();
    check(!el('dialog').open,'Submission failed');
 }
 check(el('tbody').rows.length===9,'Fleet count');
 click('locate:0');click('part:pack');click('pick:pack:1515');click('amount:qty:8');click('stage:Deposit');click('undo');
 check(el('[data-a="review"]').disabled,'Undo');
 click('stage:Deposit');await send();
 click('page:stock');set('#stockText','563');set('#from','0');set('#to','1');set('#sendQty','201');
 check(el('[data-a="stage:Transfer"]').disabled,'Overdraft');
 set('#sendQty','50');click('stage:Transfer');await send();
 click('page:stock');click('locate:2');click('part:bank');set('#term','');click('pick:bank:1275');click('stage:Equip');await send();
 click('page:stock');click('stockitem:385');set('#from','8');click('mode:many');
 for(const i of [0,1,2,3,4,5,6,7]){
    const box=el('[data-target="'+i+'"]');if(box.checked!==[3,4,5].includes(i))box.click();
 }
 set('#sendQty','10');click('stage:Transfer');await send();
 click('page:stock');click('locate:6');click('loadouts');click('preset:0');click('applypreset');await send();
 click('page:stock');click('locate:7');click('part:bank');set('#term','');click('pick:bank:2353');
 set('#qty','100');check(el('[data-a="stage:Withdraw"]').disabled,'Capacity');
 set('#qty','12');click('stage:Withdraw');await send();
 check(orders.length===6,'Duplicate request');
 const [logs,runes,pick,food,kit,bars]=orders.map(x=>x.body);
 check(logs.action==='deposit'&&logs.items[0].quantity===8,'Logs');
 check(runes.bankTransfer&&runes.partner==='Mage'&&runes.items[0].quantity===50,'Runes');
 check(pick.steps.map(s=>s.action).join()==='withdraw,equip','Gear');
 check(food.steps.map(s=>s.partner).join()==='Thief,Second,Third'&&food.steps.every(s=>s.bankTransfer&&s.items[0].quantity===10),'Distribution');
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
 document.querySelector('[data-equipment="Scout"]').click();await tick();
 check(el('.gear')?.innerText.includes('Weapon'),'Equipment shortcut');
 click('commands');await tick();
 check(document.querySelector('#command-dialog').open,'Original commands');
 document.querySelector('#command-dialog').close();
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
