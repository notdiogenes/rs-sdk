import { markup, rosterStyle } from './dashboard-roster-style';
import { installArt } from './dashboard-roster-art';
import { btn, esc, expanded, fmt, il, meter, portrait, pressed, ui } from './dashboard-roster-ui';
import { renderPlan, symbol } from './dashboard-roster-plan';
import { bankCells, bindReadings, bonuses, panel, readout, sprite } from './dashboard-roster-panes';
import { bankDock, bankProjection, quantityButtons, toggleBank, withdrawalPanel } from './dashboard-bank-selection';
import { createMap } from './dashboard-roster-map';
import { createInspectorHistory } from './dashboard-roster-history';

// The signed-in roster shares the desk's reading cache, editors and review dialogs.
// A shadow tree isolates the game layout from table, modal and card rules.
export function createRoster(api) {
const host=document.createElement('fleet-roster');
host.hidden=true;
const root=host.attachShadow({mode:'open'});
root.innerHTML=`<style>${rosterStyle}</style><div id="app"><output id="planner-update" role="status" style="color:#edc485;text-align:center;font-size:13px;padding:6px 12px;display:none"></output>${markup}</div>`;
document.body.append(host);
const disposeArt=installArt(root);
const $=id=>root.getElementById(id),mobile=matchMedia('(max-width: 880px)');
const accounts=[],order=[],controller=new AbortController(),signal=controller.signal;
const avatars=['A Wayfarer','A Vagrant','A Bohemian','A Pirate','A Nomad','A Drifter','A Wanderer','A Vagabond','Lumb90bdaa0'];
const navs=[['quick:stock','bank','Supplies'],['quick:activity','history','Activity']],tabs=[['plan','Plan'],['bag','Backpack'],['bank','Bank'],['gear','Gear'],['skills','Skills']];
const tabSprites={bag:3,gear:4,skills:1};
// Keep the inspector tab for this browser tab, including full document reloads.
const tabStorage='fleet-roster-tab';
let inspectorTab=0;
try{
 const saved=tabs.findIndex(([key])=>key===sessionStorage.getItem(tabStorage));
 if(saved>=0)inspectorTab=saved;
}catch{}
const view={id:0,query:'',filter:0,sort:-1,reverse:false,width:33.33,checked:api.checked,compact:false};
const bot=()=>accounts[view.id],paused=a=>esc(a.state);
function selectInspectorTab(index){
 inspectorTab=bot().tab=index;
 try{sessionStorage.setItem(tabStorage,tabs[index][0])}catch{}
}
const {mapHTML,mapPaint,mapClick}=createMap({root,$,bot:()=>bot(),accounts,order,view,choose,api,signal});
const dot=a=>`<span class="state ${a.paused?'paused':''}"><i></i>${paused(a)}</span>`;
let trayCount=api.trayCount();
const trayLabel=()=>trayCount?'Tray ('+trayCount+')':'Tray';
function nav(){
$('nav').innerHTML=navs.map(([act,k,t])=>btn(act,ui(k,17)+t)).join('');
$('actions').innerHTML=btn('quick:tray',trayLabel(),'traylink','title="Command tray"')+btn('controls',ui('filter',15)+'<span>Fleet</span>'+ui('down',12),'about','aria-label="Fleet controls" aria-expanded="false"')+btn('settings',ui('layout',17)+'<span>Layout</span>'+ui('down',12),'layout','aria-label="Layout options"');
}
const states=['Idle','Busy','Attention','Offline','Manual','Agent'];
function tools(){
const running=accounts.filter(a=>a.state==='Running').length;
const key=JSON.stringify([view.filter,view.query,running,accounts.length,accounts.map(a=>a.state)]);
if($('tools').last===key&&$('search')?.value===view.query)return;
$('tools').last=key;
$('tools').innerHTML=`<div class="toolrow"><h1>Accounts</h1>
<div class="filters">${['All','Running','Paused'].map((t,i)=>btn('filter:'+i,t+' <span>'+[accounts.length,running,accounts.filter(a=>a.paused).length][i]+'</span>','',pressed(i===view.filter))).join('')}<select id="other-status" aria-label="More account filters"><option value="0">${view.filter>2?'All':'More'}</option>${states.map((status,i)=>'<option value="'+(i+3)+'" '+(view.filter===i+3?'selected':'')+'>'+status+' ('+accounts.filter(a=>a.state===status).length+')</option>').join('')}</select></div>
<label class="search">${ui('search',16)}<input id="search" type="search" autocomplete="off" aria-label="Search" placeholder="Search accounts" value="${esc(view.query)}"><kbd>/</kbd></label></div>`;
}
function filtered(){
return order.map(i=>accounts[i]).filter(a=>!view.filter||(view.filter===2?a.paused:a.state===(view.filter===1?'Running':states[view.filter-3]))).filter(a=>[a.name,a.loc,a.task,a.action,a.searchText].join(' ').toLowerCase().includes(view.query.toLowerCase().trim())).sort((a,b)=>{
const sort=view.sort;if(sort<0)return 0;
const v=x=>[x.name,x.task,x.pct,x.loc][sort];return (view.reverse?-1:1)*(sort===2?v(a)-v(b):v(a).localeCompare(v(b)))});
}
function list(){
const all=filtered(), ids=all.map(a=>a.name),n=view.checked.size;
const heads=['Account','Activity','Progress','Location'];
const heading=`<div class="columns grid"><input id="all" aria-label="Select visible accounts" type="checkbox" ${all.length&&ids.every(id=>view.checked.has(id))?'checked':''} ${!all.length?'disabled':''}>${heads.map((h,i)=>btn('sort:'+i,h+ui(view.sort===i?'down':'sort',12),view.sort===i?(view.reverse?'sorted':'sorted up'):'')).join('')}</div>`;
const roster=all.map(a=>`<div class="row grid ${view.id===a.id?'chosen':''} ${a.paused?'hold':''}">
<input type="checkbox" aria-label="Select ${esc(a.name)}" data-id="${a.id}" ${view.checked.has(a.name)?'checked':''}>
<button data-act="account:${a.id}" class="name" aria-label="Inspect ${esc(a.name)} · ${paused(a)} · ${esc(a.task)}" ${pressed(a.id===view.id)}>${portrait(a.avatar)}<span><strong>${esc(a.name)}</strong>${dot(a)}</span></button>
<div class="job"><strong>${symbol(a.icon,a.task)}<span>${esc(a.task)}</span></strong><small>${a.paused?'Plan paused':esc(a.action)}</small></div>
<div class="progress"><div>${esc(a.progress)}</div>${a.pct==null?'':meter(a.pct)}</div>
<div class="location">${ui('pin',14)}${esc(a.loc)}</div></div>`).join('');
const selected=accounts.filter(a=>view.checked.has(a.name));
const bulk=(pause)=>btn('bulk:'+(pause?1:0),pause?'Pause':'Resume','',selected.some(a=>a.canPause&&a.resume!==pause)?'':'disabled');
const footer=n?`<b>${n} selected</b>${btn('clear','Clear')+btn('team:travel','Travel')+btn('team:banking','Bank')+btn('team:plan','Group plan')+btn('team:2','Collect')+btn('team:bank','Visit bank')+btn('team:stock','Compare stock')+btn('team:compare','Compare skills')+bulk(true)+bulk(false)}`:`<span>${all.length} of ${accounts.length} accounts</span>${btn('visible','Select visible')+btn('density',ui('filter',14)+(view.compact?'Comfortable':'Compact'))}`;
const html=heading+(all.length?roster:`<div class="empty">${ui('search',24)}<b>No matches</b>${btn('reset','Clear search and filters')}</div>`)+`<footer class="${n?'selected':''}">${footer}</footer>`;
if($('list').last!==html){
 $('list').innerHTML=html;
 $('list').last=html;
}
if($('all'))$('all').indeterminate=ids.some(id=>view.checked.has(id))&&!ids.every(id=>view.checked.has(id));
}
function travelButton(a){
 const stop=a.travelStop;
 if(!stop)return btn('quick:travel',ui('pin',14)+'Travel','travel',a.managed?'':'disabled');
 return btn('stop-travel',stop.stopping?'Stopping…':ui('stop',14)+'Stop travel','stop-travel',
  stop.stopping?'disabled':stop.position<stop.total?'title="Stop travel and skip remaining queue actions"':'');
}
function identity(){
const a=bot();
const k=JSON.stringify([a.name,a.state,a.canPause,a.resume,a.browser,a.browserDisabled,a.managed,a.travelStop,trayCount]);
if($('identity').dataset.key===k){
 const label=root.querySelector('.maptag');
 label.querySelector('b').textContent=a.loc;
 label.querySelector('span').textContent=a.pos&&!a.loc.includes(a.pos.x+', '+a.pos.z)?[a.pos.x,a.pos.z].join(', '):'';
 $('miniView').setAttribute('aria-label','Map of '+a.loc+'. Use arrows to pan, plus or minus to zoom and Home to recenter.');
 root.querySelectorAll('.tabs button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===a.tab)));
 mapPaint();return;
}
$('identity').dataset.key=k;
$('identity').innerHTML=`<div class="identity">${il('back','left','Back to roster','back square')}${portrait(a.avatar)}<div><h2>${esc(a.name)}</h2><div class="meta">${dot(a)}</div></div>
${!a.canPause?btn('edit','Plan','pause'):btn('pause',ui(a.resume?'play':'pause',13)+(a.resume?'Resume':'Pause'),'pause')}${btn('account-tools','Tools'+ui('down',12),'square account-tools','aria-label="Account tools" aria-expanded="false"')}</div>
<div class="quick" role="group" aria-label="Actions for ${esc(a.name)}">
${travelButton(a)+btn('quick:trade','Trade','',a.managed?'':'disabled')+btn('quick:collect','Collect','',a.managed?'':'disabled')+
(a.browser?btn('quick:browser',esc(a.browser),'',a.browserDisabled?'disabled':''):'')+
btn('quick:tray',trayLabel(),'mobile-tray','title="Command tray"')}</div>
<div id="travel-stop-error" role="alert"></div>
${mapHTML()}<div class="tabs">${tabs.map(([k,t],i)=>btn('tab:'+i,(tabSprites[k]!==undefined?sprite('sidepic',tabSprites[k],13,1):ui(k,15))+t,'',pressed(a.tab===i))).join('')}</div>`;mapPaint()
}
function applySearch(){
 const a=bot();if(a.tab!==2||!$('find'))return;
 a.find=$('find').value;$('content').last=null;$('items').innerHTML=bankCells(a);$('readout').innerHTML=(a.withdrawal?'':readout(a))+itemActions(a);
}
function packSlot(a,slot){
 const row=a.bag[slot];
 return row&&{slot,id:row[0],count:row[2]};
}
function packSlots(a){return a.bag.flatMap((row,slot)=>row?[packSlot(a,slot)]:[])}
function packSelectionChanged(a){return !a.ready[1]||[...a.packSelection.values()].some(({slot,id,count})=>a.bag[slot]?.[0]!==id||a.bag[slot]?.[2]!==count)}
function togglePackSlot(a,n){
 if(!a.bag[n])return;
 if(!a.packSelection){
  a.packSelection=new Map();
  const previous=packSlot(a,a.detail[1]);
  if(previous)a.packSelection.set(previous.slot,previous);
 }
 if(!a.packSelection.delete(n))a.packSelection.set(n,packSlot(a,n));
 a.detail[1]=-1;a.itemChoice=null;
 if(!a.packSelection.size)endPackSelection(a);
 content();
}
function endPackSelection(a){
 a.packSelection=null;
}
function placeWithdrawal(){
 const el=$('withdrawal');
 if(el.hidden)return;
 const parent=mobile.matches?$('inspector'):$('app');
 if(el.parentNode!==parent)parent.append(el);
 if(mobile.matches){el.removeAttribute('style');return}
 const {top,left}=$('content').getBoundingClientRect();
 const y=Math.max(10,Math.min(top+8,innerHeight-530));
 el.style.top=y+'px';
 el.style.right=(innerWidth-left+12)+'px';
 el.style.maxHeight=Math.max(120,innerHeight-y-14)+'px';
}
function renderWithdrawal(a,editing=false){
 const el=$('withdrawal'),d=a.withdrawal;
 el.hidden=a.tab!==2||!d?.rows.size||d.hidden;
 if(el.hidden){if(el.last)el.replaceChildren();el.last=null;return}
 const html=withdrawalPanel(a,a.itemMeta||{});
 if(html===el.last)return;
 const active=root.activeElement;
 const scroll=el.querySelector('.withdraw-list')?.scrollTop||0;
 const template=document.createElement('template');
 template.innerHTML=html;
 // Keep the actual number input and its native caret while typing.
 if(editing&&el.contains(active)){
  for(const sel of ['.withdraw-error','.withdraw-foot']){
   el.querySelector(sel).replaceWith(template.content.querySelector(sel));
  }
  for(const input of el.querySelectorAll('[data-bank-qty]')){
   const next=template.content.querySelector('#'+input.id);
   input.setAttribute('aria-invalid',next.getAttribute('aria-invalid'));
   input.closest('.withdraw-choice').querySelector('.item-quantities').replaceWith(
    next.closest('.withdraw-choice').querySelector('.item-quantities'));
  }
 }else{
  el.replaceChildren(template.content);
  if(active?.id&&el.contains($(active.id)))$(active.id).focus({preventScroll:true});
  else if(active?.dataset.act&&!active.isConnected)target(active.dataset.act)?.focus({preventScroll:true});
 }
 el.last=html;
 placeWithdrawal();
 el.querySelector('.withdraw-list').scrollTop=scroll;
}
function reviewBank(a){
 const d=a.withdrawal;
 if(!d?.rows.size||bankProjection(a,a.itemMeta).error)return;
 d.review=true;d.hidden=false;content();
 $('withdrawal').querySelector('.withdraw-list').scrollTop=0;
 target('bank-edit')?.focus({preventScroll:true});
}
function bankClick(a,action,id,act){
 if(a.tab!==2||!a.managed)return;
 const d=a.withdrawal,row=d?.rows.get(id);
 if(!d)return;
 if(action==='bank-clear')a.withdrawal=null;
 else if(action==='bank-toggle'||action==='bank-hide'){d.hidden=!d.hidden;d.review=false}
 else if(action==='bank-edit')d.review=false;
 else if(action==='bank-remove'){d.rows.delete(id);d.limit=false;if(!d.rows.size)a.withdrawal=null}
 else if(action==='bank-stock'&&row){api.quick('stock',a.name,{item:id});return}
 else if(action==='bank-amount'&&row)row.quantity=Number(act.split(':')[2]);
 else if(action==='bank-review')return reviewBank(a);
 else if(action==='bank-send'||action==='bank-stage'){
  if(!d.review||!d.rows.size||bankProjection(a,a.itemMeta).error)return;
  api.item(a.name,{kind:'withdraw-selected',source:'bank',defer:d.defer,
   rows:[...d.rows.values()].map(r=>({...r})),stage:action==='bank-stage',
   accepted:()=>{if(a.withdrawal===d){a.withdrawal=null;if(bot()===a)content()}}});
  return;
 }
 content();
 if(action==='bank-hide')target('bank-toggle')?.focus({preventScroll:true});
 if(action==='bank-edit')target('bank-review')?.focus({preventScroll:true});
}

function selectSlot(n,b,e){
 const a=bot();
 const multi=e.ctrlKey||e.metaKey;
 if(a.tab===2&&a.managed&&multi){
  if(!a.bank[n])return;
  if(!a.withdrawal){
   const previous=itemContext(a);
   if(previous){
    const q=itemChoice(a,previous);
    toggleBank(a,previous.slot);
    Object.assign(a.withdrawal.rows.get(previous.focusItem),{quantity:q.quantity,noted:q.noted});
    a.withdrawal.defer=q.defer;
   }
  }
  const before=a.withdrawal?.rows.size||0;
  toggleBank(a,n);
  a.detail[2]=-1;a.itemChoice=null;
  if(!a.withdrawal?.rows.size)a.withdrawal=null;
  content();
  const list=$('withdrawal').querySelector('.withdraw-list');
  if(list&&a.withdrawal?.rows.size>before)list.scrollTop=list.scrollHeight;
  return;
 }
 if(a.tab===1&&a.managed&&multi){
  togglePackSlot(a,n);return;
 }
 if(a.tab===1||a.tab===2){
  const row=(a.tab===1?a.bag:a.bank)[n];
  const selected=a.tab===1&&a.packSelection?a.packSelection.has(n):
   a.tab===2&&a.withdrawal?a.withdrawal.rows.has(row?.[0]):a.detail[a.tab]===n;
  if(a.tab===1)endPackSelection(a);else a.withdrawal=null;
  a.detail[a.tab]=row&&!selected?n:-1;
  a.itemChoice=null;content();return;
 }
 a.detail[a.tab]=n;a.itemChoice=null;$('content').last=null;
 $('items').querySelector?.('[aria-pressed="true"]')?.setAttribute('aria-pressed','false');
 b.setAttribute?.('aria-pressed','true');
 $('readout').innerHTML=readout(a)+itemActions(a)
 if(a.tab===3)$('statsbonus').innerHTML=bonuses(a)
}
function content(){
 const a=bot(),c=$('content');

 if(drag?.name===a.name&&drag.tab===a.tab)return;
 renderWithdrawal(a);
 if(a.tab===2&&a.ready[2])bankCells(a);
 const html=(a.tab===0?renderPlan(a,view,{time:api.time}):panel(a,itemActions(a)))+
   (a.tab===0||a.tab===4?`<div class="controls">${btn(a.tab===0?'edit':'manage',a.tab===0?'Edit plan':'Compare skills')}</div>`:'')+
   (a.observed[a.tab]?'<small>Observed '+esc(api.time(a.observed[a.tab]))+'</small>':'');
 if(c.last===html&&c.owner===a.name)return;
 const active=root.activeElement,search=active===$('find')&&!!active;
 const selection=search?[active.selectionStart,active.selectionEnd]:null;
 const expanded=c.owner===a.name&&c.querySelector('.bonuses[open]');
 const scroll=c.scrollTop;
 c.innerHTML=html;c.last=html;c.owner=a.name;
 if(expanded&&c.querySelector('.bonuses'))c.querySelector('.bonuses').open=true;
 if(search&&$('find')){$('find').focus({preventScroll:true});$('find').setSelectionRange(...selection)}
 else if(active?.id==='item-quantity'&&$('item-quantity'))$('item-quantity').focus({preventScroll:true});
 else if(active?.dataset.act)target(active.dataset.act)?.focus({preventScroll:true});
 c.scrollTop=scroll;
}
function size(n){
view.width=Math.min(45,Math.max(26,n));saveLayout();$('shell').style.setProperty('--width',view.width+'%');$('divider').setAttribute('aria-valuenow',Math.round(view.width));
if($('amount'))$('amount').textContent=Math.round(view.width)+'%';
}
function density(){view.compact=!view.compact;saveLayout();$('app').classList.toggle('compact',view.compact);list()}
function modal(title,html){
$('modal').innerHTML=`<div class="head"><h2 id="modalTitle">${title}</h2>${il('close','x','Close')}</div>${html}`;
$('modal').showModal()
}
function target(act){return root.querySelector('[data-act="'+act+'"]')}
function reveal(act){
const el=target(act);if(!el)return;
const box=el.closest('.box')||el,area=$('content'),r=box.getBoundingClientRect(),port=area.getBoundingClientRect();
if(r.top<port.top||r.height>port.height-20)area.scrollTop+=r.top-port.top-8;
else if(r.bottom>port.bottom-8)area.scrollTop+=r.bottom-port.bottom+10
}

let source=null;
const inspectorHistory=createInspectorHistory(window.history);
function closeInspector(){
 clearDrag();
 if(!source)return;
 closeMenu();
 const {act,scroll}=source;source=null;
 $('app').classList.remove('inspect');
 host.removeAttribute('inspecting');
 $('fleet').inert=root.querySelector('header').inert=false;
 host.scrollTop=scroll;
 (target(act)||$('search'))?.focus({preventScroll:true});
}
function returnToFleet(){
 if(!source)return;
 if(!inspectorHistory.back())closeInspector();
}
function restoreInspector(){
 if(host.hidden)return;
 const name=inspectorHistory.name();
 if(!mobile.matches||!name){closeInspector();return}
 const a=accounts.find(a=>a.name===name);
 if(a&&(!source||bot()?.name!==name))choose(a.id,false);
 else if(!a)closeInspector();
}
window.addEventListener('popstate',()=>{
 inspectorHistory.settled();restoreInspector();
},{signal});
function choose(id,bank,origin){
 clearDrag();
 if(bot()&&view.id!==id){endPackSelection(bot());bot().withdrawal=null;}
 view.id=id;
 if(bank)selectInspectorTab(2);else bot().tab=inspectorTab;
 bot().offsets=[];
 if(mobile.matches&&!source){
  source={act:origin||'account:'+id,scroll:host.scrollTop};
  host.setAttribute('inspecting','');
  $('app').classList.add('inspect');
  $('fleet').inert=root.querySelector('header').inert=true;
 }
 if(mobile.matches)inspectorHistory.open(bot().name);
 api.choose(bot().name);
 $('content').scrollTop=0;
 if(bank){
  // Center the matching slot in the usable space above the sticky item readout.
  const slot=target('slot:'+bot().detail[2]),area=$('content');
  if(slot&&$('readout')){
   const r=slot.getBoundingClientRect(),port=area.getBoundingClientRect();
   const room=port.height-$('readout').offsetHeight;
   if(r.bottom>port.top+room)area.scrollTop=r.top-port.top-(room-r.height)/2;
  }
 }
 if(mobile.matches)target('back')?.focus({preventScroll:true});
}
let menuAnchor;
function closeMenu(){
 const menu=$('action-menu');if(menu)menu.remove();
 if(menuAnchor?.isConnected)menuAnchor.setAttribute('aria-expanded','false');
 menuAnchor=null;
}
function dropdown(anchor,html){
 if(menuAnchor===anchor){closeMenu();return}
 closeMenu();menuAnchor=anchor;anchor.setAttribute('aria-expanded','true');
 const menu=document.createElement('div');menu.id='action-menu';menu.className='action-menu';
 menu.innerHTML=html;root.append(menu);
 const rect=anchor.getBoundingClientRect();
 menu.style.top=Math.min(rect.bottom+5,Math.max(5,innerHeight-menu.offsetHeight-5))+'px';
 menu.style.left=Math.max(5,Math.min(rect.right-menu.offsetWidth,innerWidth-menu.offsetWidth-5))+'px';
 menu.querySelector('button')?.focus({preventScroll:true});
}
function controls(anchor){
 const revision=api.revision?'<small title="'+esc(api.revision)+'">Fleet Desk · '+esc(api.revision.slice(0,10))+'</small>':'';
 dropdown(anchor,api.actions.map(([label],i)=>btn('command:'+i,label==='Auto refresh'?(api.auto()?'Pause auto refresh':'Resume auto refresh'):label)).join('')+btn('preset:miners','Select miners')+btn('preset:fishers','Select fishers')+revision);
}
function accountMenu(anchor){
 dropdown(anchor,api.accountActions(bot().name).map(([label,key])=>btn('tool:'+key,esc(label))).join(''));
}
function itemContext(a,slot=a.detail[a.tab]){
 const source=['','pack','bank','gear'][a.tab],row=[null,a.bag,a.bank,a.wear][a.tab]?.[slot];
 if(!source||!row||!a.ready[a.tab]||a.tab===2&&a.find&&!row[1].toLowerCase().includes(a.find.trim().toLowerCase()))return;
 const meta=a.itemMeta,entry=a.sources[0]?.items?.find(it=>it.slot===slot&&it.id===row[0]);
 const max=source==='pack'?a.bag.reduce((n,r)=>n+(r?.[0]===row[0]?r[2]:0),0):row[2];
 return {source,slot,focusItem:row[0],count:row[2],max,entry,meta,managed:a.managed};
}
function choiceKey(c){return [c.source,c.slot,c.focusItem,c.count,c.max].join(':')}
function itemChoice(a,c){
 const key=choiceKey(c);
 if(a.itemChoice?.key!==key)a.itemChoice={key,quantity:1,noted:false,defer:false};
 return a.itemChoice;
}
function packActions(a){
 const selected=[...a.packSelection.values()],stale=packSelectionChanged(a);
 const other=a.bag.filter((row,slot)=>row&&!a.packSelection.has(slot)).length;
 const disabled=stale||!selected.length?'disabled':'';
 return '<div class="item-actions pack-selection"><strong>'+selected.length+' selected slot'+(selected.length===1?'':'s')+' · '+fmt(selected.reduce((n,r)=>n+r.count,0))+' items</strong>'+
 (stale?'<small role="status">Selected slots changed. Clear or reselect them.</small>':'')+
 '<div class="item-buttons">'+btn('pack-clear','Clear','',selected.length?'':'disabled')+'</div>'+
 '<div class="item-buttons">'+btn('item:deposit-selected','Deposit selected','primary',disabled)+btn('item:deposit-others','Deposit other items','',disabled||!other?'disabled':'')+'</div>'+
 '</div>';
}
function itemActions(a){
 if(a.tab===2&&a.withdrawal)return bankDock(a);
 if(a.tab===1&&a.packSelection)return packActions(a);
 const c=itemContext(a),bulk=a.tab===1&&a.ready[1]&&a.bag.some(Boolean)&&a.managed?btn('item:deposit-all','Deposit backpack'):a.tab===3&&a.ready[3]&&a.managed?btn('item:loadouts','Loadouts'):'';
 if(!c)return bulk?'<div class="item-actions">'+bulk+'</div>':'';
 const q=itemChoice(a,c),m=c.meta||{},catalog=m.catalog||{},wear=!!catalog.worn?.[c.focusItem],notable=c.source==='bank'&&!!catalog.notes?.[c.focusItem];
 const canStack=(catalog.stackable||[]).includes(c.focusItem);
 const fill=Math.min(c.max,(canStack||q.noted)?(a.bag.some(r=>r?.[0]===(q.noted?catalog.notes[c.focusItem]:c.focusItem))||a.bag.includes(null)?c.max:0):a.bag.filter(r=>!r).length);
 const amounts=quantityButtons(c.max,c.source==='bank'?fill:0,q.quantity,'quantity:');
 const allow=c.managed?'':'disabled',equipAllowed=c.managed&&!q.noted&&!q.defer?'':'disabled';
 const actions=c.source==='bank'?btn('item:Withdraw','Withdraw','primary',allow)+(wear&&m.canUseItemCommands?btn('item:Equip',canStack?'Withdraw & equip':'Withdraw & equip 1','',equipAllowed):''):
 c.source==='pack'?btn('item:Deposit','Deposit','primary',allow)+(wear&&m.canUseItemCommands?btn('item:Equip',canStack?'Equip stack':'Equip 1','',equipAllowed):'')+
 (c.entry?.canEat&&readingControls(a)?btn('item:eat','Eat now'):'')+(c.entry?.canDrop&&readingControls(a)?btn('item:drop','Drop now…'):''):
 m.canUseItemCommands?btn('item:Unequip','Unequip','primary',allow)+btn('item:Deposit','Unequip & bank','',allow):'';
 return '<div class="item-actions">'+(c.source!=='gear'&&c.managed?'<div class="item-quantities">'+amounts+'<label>Qty <input id="item-quantity" aria-label="Item quantity" type="number" min="1" max="'+c.max+'" value="'+q.quantity+'"></label></div>':'')+
 (notable&&c.managed?'<label><input type="checkbox" id="item-noted" '+(q.noted?'checked':'')+'> Withdraw as notes</label>':'')+
 (c.source!=='gear'&&c.managed&&m.canQueueAtBank?'<label><input type="checkbox" id="item-defer" '+(q.defer?'checked':'')+'> Wait for next bank visit</label>':'')+
 '<div class="item-buttons">'+actions+(c.source!=='gear'&&c.managed?btn('item:trade','Trade','',!q.noted&&!q.defer?'':'disabled'):'' )+btn('item:stock','Find across fleet')+bulk+'</div></div>';
}
function readingControls(a){return a.sources[0]?.controls===true}
function handleItem(kind){
 const a=bot(),c=itemContext(a);
 if(kind==='deposit-selected'||kind==='deposit-others'){
  if(!a.managed||!a.packSelection?.size||packSelectionChanged(a))return;
  const selected=[...a.packSelection.values()];
  const other=kind==='deposit-others';
  const slots=other?packSlots(a).filter(r=>!a.packSelection.has(r.slot)):selected;
  if(slots.length)api.item(a.name,{kind,source:'pack',slots,protectedSlots:other?selected:[]});
  return;
 }
 if(kind==='deposit-all'||kind==='loadouts'){api.item(a.name,{kind,source:'pack'});return;}
 if(!c)return;
 const q=itemChoice(a,c);
 if(kind==='stock'){api.quick('stock',a.name,{item:c.focusItem});return;}
 if(!$('item-quantity')||$('item-quantity').checkValidity()||['eat','drop','Unequip'].includes(kind)){
  api.item(a.name,{...c,kind,quantity:c.source==='gear'?c.count:q.quantity,noted:q.noted,defer:q.defer});
 }else $('item-quantity').reportValidity();
}
// Native drag is an account-local shortcut to the same fresh-reading review as buttons.
const itemDragType='application/x-fleet-desk-item';
let drag=null;
function dragTargets(){
 for(const b of root.querySelectorAll('.tabs button')){
  const kind=drag?.targets[Number(b.dataset.act.split(':')[1])];
  b.classList.toggle('drop-target',!!kind);
  if(kind)b.title='Drop to '+(kind==='withdraw-selected'?'review selected withdrawals':kind==='deposit-selected'?'deposit selected items':kind==='Equip'&&drag.tab===2?'withdraw & equip':kind==='Deposit'&&drag.tab===3?'unequip & bank':kind.toLowerCase());
  else b.removeAttribute('title');
  if(!kind)b.classList.remove('drop-hover');
 }
}
function clearDrag(){
 if(!drag)return;
 drag=null;dragTargets();root.querySelector('.drag-source')?.classList.remove('drag-source');
}
function validDrag(e){
 const a=bot();
 return drag&&a?.name===drag.name&&a.tab===drag.tab&&e.dataTransfer?.types.includes(itemDragType);
}
function dropTab(e){return e.target.closest('.tabs button[data-act^="tab:"]')}
root.addEventListener('dragstart',e=>{
 const b=e.target.closest('#items [data-act^="slot:"][draggable=true]'),a=bot();
 if(!b||!a?.managed||!e.dataTransfer)return;
 const c=itemContext(a,+b.dataset.act.split(':')[1]);
 if(!c)return e.preventDefault();
 const m=c.meta||{},wear=!!m.catalog?.worn?.[c.focusItem],gear=m.canUseItemCommands;
 const q=a.itemChoice?.key===choiceKey(c)?a.itemChoice:null;
 const selected=a.tab===1&&a.packSelection;
 if(selected&&(!selected.has(c.slot)||packSelectionChanged(a)))return e.preventDefault();
 const batch=a.tab===2&&a.withdrawal;
 if(batch&&(!batch.rows.has(c.focusItem)||bankProjection(a,a.itemMeta).error))return e.preventDefault();
 const targets=batch?{1:'withdraw-selected'}:selected?{2:'deposit-selected'}:a.tab===1?{2:'Deposit',...(wear&&gear&&{3:'Equip'})}:a.tab===2?{1:'Withdraw',...(wear&&gear&&!q?.noted&&!q?.defer&&{3:'Equip'})}:a.tab===3&&gear?{1:'Unequip',2:'Deposit'}:{};
 for(const t of Object.keys(targets))if((t==='3'&&!a.ready[3])||(t==='1'&&!a.ready[1]))delete targets[t];
 if(!Object.keys(targets).length)return e.preventDefault();
 // A backpack drag moves the occupied slot, a bank drag uses its chosen amount (default one).
 const quantity=a.tab===2&&!batch?(q?.quantity??1):c.count;
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>c.count)return e.preventDefault();
 clearDrag();
 drag={name:a.name,tab:a.tab,targets,context:selected?
  {source:'pack',slots:[...selected.values()].map(r=>({...r}))}:
  {source:c.source,slot:c.slot,focusItem:c.focusItem,count:c.count,quantity,noted:!!q?.noted,defer:!!q?.defer,dragged:true}};
 e.dataTransfer.effectAllowed='move';
 e.dataTransfer.setData(itemDragType,'fleet-item');
 b.classList.add('drag-source');dragTargets();
});
root.addEventListener('dragover',e=>{
 const b=dropTab(e);
 if(!validDrag(e)||!b||!drag.targets[+b.dataset.act.split(':')[1]])return;
 e.preventDefault();e.dataTransfer.dropEffect='move';
 for(const el of root.querySelectorAll('.tabs .drop-hover'))if(el!==b)el.classList.remove('drop-hover');
 b.classList.add('drop-hover');
});
root.addEventListener('dragleave',e=>{
 const b=dropTab(e);
 if(b&&!b.contains(e.relatedTarget))b.classList.remove('drop-hover');
});
root.addEventListener('drop',e=>{
 const b=dropTab(e);
 if(!validDrag(e))return;
 const kind=b&&drag.targets[+b.dataset.act.split(':')[1]],{name,context}=drag;
 e.preventDefault();clearDrag();content();
 if(kind==='withdraw-selected')reviewBank(bot());
 else if(kind)api.item(name,{...context,kind});
});
root.addEventListener('dragend',()=>{clearDrag();content()});
function outside(e,el){const r=el.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom}
function settings(){
modal('Layout',`<label class="slider wide">Inspector width <output id="amount">${Math.round(view.width)}%</output><input id="ratio" type="range" min="26" max="45" value="${Math.round(view.width)}"></label>
<label class="check"><input id="dense" type="checkbox" ${view.compact?'checked':''}>Compact account rows</label><div class="controls">${btn('default','Reset layout')+btn('close','Done','primary')}</div>`)
}
function reset(){view.filter=0;view.query='';tools();list()}
root.addEventListener('click',e=>{
if(menuAnchor&&!e.target.closest('#action-menu')&&e.target.closest('button')!==menuAnchor)closeMenu();
if(e.target===$('modal')&&outside(e,$('modal'))){$('modal').close();return}
const b=e.target.closest('button[data-act]');if(!b){const row=e.target.closest('.row');if(row&&!e.target.matches('input'))row.querySelector('.name').click();return}
const act=b.dataset.act,[action,arg]=act.split(':'),n=+arg,a=bot(),restore=b.matches(':focus-visible');
if(action.startsWith('bank-')){bankClick(a,action,n,act);return}
switch(action){
case 'controls':controls(b);return;
case 'account-tools':accountMenu(b);return;
case 'stop-travel':{
 const travel=a.travelStop;
 if(!travel||travel.stopping)return;
 $('travel-stop-error').textContent='';
 api.stopTravel(a.name,travel).catch(error=>{
  if(bot()?.name===a.name&&bot().travelStop?.id===travel.id)$('travel-stop-error').textContent=error.message;
 });
 return;
}
case 'tool':closeMenu();api.accountTool(a.name,arg);return;
case 'command':closeMenu();api.actions[n][1](a.name);return;
case 'item':handleItem(arg);return;
case 'pack-clear':endPackSelection(a);content();break;
case 'quantity':{const c=itemContext(a);if(c){itemChoice(a,c).quantity=n;$('readout').innerHTML=readout(a)+itemActions(a)}return;}
case 'edit':api.edit(a.name);return;
case 'edit-step':api.edit(a.name,a.groups[n]?.focus);return;
case 'manage':case 'quick':{
 const slot=a.detail[a.tab],row=[null,a.bag,a.bank,a.wear][a.tab]?.[slot];
 if(action==='manage'||(arg==='items'&&[1,2,3].includes(a.tab)))api.manage(a.name,a.tab,{focusItem:row?.[0],slot});
 else api.quick(arg,a.name);
 return;
}

case 'team':if($('modal').open)$('modal').close();api.team(arg);return;
case 'close':$('modal').close();return;
case 'settings':settings();return;
case 'default':size(100/3);if(view.compact)density();$('modal').close();return;
case 'account':choose(n,false,act);break;
case 'slot':selectSlot(n,b,e);return;
case 'clearbank':$('find').value='';applySearch();$('find').focus();return;
case 'sortbank':a.byName=!a.byName;content();break;
case 'zoom':case 'center':case 'marker':case 'fullmap':mapClick(action,n);return;
case 'back':returnToFleet();return;
case 'reset':reset();break;
case 'sort':view.reverse=view.sort===n?!view.reverse:false;view.sort=n;list();break;
case 'filter':view.filter=n;tools();list();break;
case 'preset':{
 const match=arg==='miners'?/\b(mining|mine|miner)\b/i:/\b(fish|fishing|fisher|sharks)\b/i;
 view.checked.clear();
 filtered().filter(a=>a.state!=='Offline'&&match.test(a.task)).forEach(a=>view.checked.add(a.name));
 closeMenu();api.syncSelection();list();return;
}
case 'visible':filtered().forEach(a=>view.checked.add(a.name));api.syncSelection();list();break;
case 'clear':view.checked.clear();api.syncSelection();list();break;
case 'density':density();break;
case 'bulk':case 'pause':{
const set=action==='pause'?[a.name]:Array.from(view.checked),pause=action==='pause'?!a.resume:!!n;

api.review(set,pause?'pause':'resume');return}
case 'tab':{
 if(n===a.tab)return;
 clearDrag();
 a.offsets[a.tab]=$('content').scrollTop;
 selectInspectorTab(n);update();
 $('content').scrollTop=a.offsets[n]??0;
 break;
}
case 'expand':a.open=a.groups.every(g=>!g.children.length||a.open.has(g.key))?new Set():new Set(a.groups.filter(g=>g.children.length).map(g=>g.key));content();$('content').scrollTop=0;break;
case 'group':{const key=a.groups[n].key;if(a.open.has(key))a.open.delete(key);else a.open.add(key);}content();reveal(act);break;
case 'step':{const path=a.steps.get(arg).path;a.selection=a.selection===path||a.selection?.startsWith(path+'/')?path.slice(0,path.lastIndexOf('/')):path;content();reveal(act);break;}
case 'evidence':api.evidence(a.name,a.run,a.steps.get(arg).s);return;

}
if(restore&&!(mobile.matches&&['account','bank'].includes(action)))target(act)?.focus({preventScroll:true})
});
root.addEventListener('input',e=>{
const x=e.target;
if(x.id==='search'){view.query=x.value;list()}
if(x.id==='find')applySearch();
if(x.hasAttribute('data-bank-qty')){
 const a=bot(), row=a.withdrawal?.rows.get(+x.dataset.bankQty);
 if(row){row.quantity=x.value===''?null:x.valueAsNumber;renderWithdrawal(a,true)}
 return;
}
if(x.id==='item-quantity'){const c=itemContext(bot());if(c)itemChoice(bot(),c).quantity=x.valueAsNumber||0;}

if(x.id==='ratio')size(+x.value)
});
root.addEventListener('change',e=>{
const x=e.target;if(x.id==='dense')density();
if(x.id==='bank-defer'||x.hasAttribute('data-bank-note')){
 const a=bot(),draft=a.withdrawal;if(!draft)return;
 if(x.id==='bank-defer')draft.defer=x.checked;
 else draft.rows.get(+x.dataset.bankNote).noted=x.checked;
 renderWithdrawal(a);return;
}
if(['item-noted','item-defer'].includes(x.id)){const c=itemContext(bot());if(c){itemChoice(bot(),c)[x.id==='item-noted'?'noted':'defer']=x.checked;content();}return;}
if(x.id==='other-status'){view.filter=+x.value;tools();list();$('other-status').focus();return}
if(x.id==='all'||x.hasAttribute('data-id')){
const ids=x.id==='all'?filtered().map(a=>a.name):[accounts[+x.dataset.id].name];ids.forEach(id=>x.checked?view.checked.add(id):view.checked.delete(id));api.syncSelection();list();
(x.id==='all'?$('all'):root.querySelector('[data-id="'+x.dataset.id+'"]'))?.focus({preventScroll:true})}
});
document.addEventListener('pointerdown',event=>{if(menuAnchor&&!event.composedPath().includes(host))closeMenu()},{signal});
document.addEventListener('keydown',event=>{
 if(host.hidden||event.defaultPrevented||event.isComposing||document.querySelector('dialog[open]')||$('modal').open)return;
 if(event.key==='/'&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!(mobile.matches&&$('app').classList.contains('inspect'))){
  event.preventDefault();$('search')?.focus();
 }
},{signal});
const bar=$('divider');
bar.onpointerdown=e=>{bar.setPointerCapture(e.pointerId);$('app').classList.add('drag')};
bar.onpointermove=e=>{if(!bar.hasPointerCapture(e.pointerId))return;const r=$('shell').getBoundingClientRect();size(100*(r.right-e.clientX-10)/(r.width-20))};
bar.onlostpointercapture=()=>$('app').classList.remove('drag');
bar.ondblclick=()=>size(100/3);
root.addEventListener('keydown',e=>{
e.stopPropagation();if($('modal').open)return;
if(e.key==='Escape'&&menuAnchor){const anchor=menuAnchor;closeMenu();anchor.focus();return}
if(e.target===bar&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();size(({ArrowLeft:view.width+1,ArrowRight:view.width-1,Home:26,End:45})[e.key]);return}
if(e.key==='Escape'&&!drag&&!$('withdrawal').hidden&&e.target!==$('find')){
 e.preventDefault();bankClick(bot(),bot().withdrawal.review?'bank-edit':'bank-hide');return;
}
if(e.target.matches('input'))return;
if(e.key==='Escape'&&drag){clearDrag();content();return}
if(e.key==='Escape'&&bot()?.tab===1&&bot().packSelection){endPackSelection(bot());content();target('tab:1')?.focus();return}
if(e.key==='Escape'){if(mobile.matches&&$('app').classList.contains('inspect'))target('back').click();else if(bot().selected&&!bot().tab)target('step:'+bot().selected)?.click();else reset()}
if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!(mobile.matches&&$('app').classList.contains('inspect'))){e.preventDefault();$('search').focus()}
});
mobile.onchange=()=>{if(!mobile.matches)returnToFleet();placeWithdrawal()};

function saveLayout(){
 try{localStorage.setItem('fleet-roster-layout',JSON.stringify({width:view.width,compact:view.compact}))}catch{}
}
let pending,failedAt=0;
function notices(){
 const refresh=document.getElementById('fleet-refresh-status');
 const notice=[refresh && !refresh.hidden && refresh.textContent==='Refresh unavailable' && 'Fleet Desk refresh unavailable · readings may be stale',
  document.getElementById('planner-status')?.textContent].filter(Boolean).join(' · ');
 const status=$('planner-update');
 if(status.textContent!==notice)status.textContent=notice;
 status.style.display=notice?'block':'none';
}
const refreshOutput=document.getElementById('fleet-refresh-status');
if(refreshOutput){
 const observer=new MutationObserver(notices);
 observer.observe(refreshOutput,{attributes:true,attributeFilter:['hidden'],childList:true,subtree:true,characterData:true});
 signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
}
function update(){
 notices();if(menuAnchor&&!menuAnchor.isConnected)closeMenu();
 const rows=api.rows();
 if(!rows.length)return;
 if(bot()&&bot().name!==api.selected())bot().withdrawal=null;
 const previous=new Map(accounts.map(a=>[a.name,a]));
 const names=rows.map(r=>r.name);
 const selected=api.selected();
 const tab=inspectorTab;
 const present=new Set(names);
 for(const name of view.checked)if(!present.has(name))view.checked.delete(name);
 accounts.length=order.length=0;
 rows.forEach((row,id)=>{
  const a=previous.get(row.name)??{tab,offsets:[],find:'',byName:false,detail:[0,-1,-1,4,15],open:new Set(),groups:[]};
  Object.assign(a,row,{id,avatar:avatars.includes(row.name)?avatars.indexOf(row.name):id%9});
  const reading=api.items(row.name);
  // Use the catalog that belongs to the displayed reading. A second cache
  // lookup during editing can expire before the next roster refresh.
  if(reading)a.itemMeta=reading.metadata;
  const [pack,gear,bank]=reading?.rows[0]||[];
  const sources=[pack,gear,bank?.bank,row.snapshot];
  if(!a.sources||sources.some((value,i)=>a.sources[i]!==value)){
   bindReadings(a,reading,row.snapshot);
   a.sources=sources;
  }
  accounts.push(a);order.push(id);
 });
 view.id=Math.max(0,names.indexOf(selected));
 const a=bot();a.tab=tab;if(!a.managed)a.withdrawal=null;
 if(drag&&(drag.name!==a.name||drag.tab!==a.tab))clearDrag();
 if(([1,2,3].includes(a.tab))&&!pending&&Date.now()-failedAt>15000){
  const stale=names.some(name=>{const data=api.items(name);return !data||Date.now()-data.at>30000});
  if(stale){
   pending=api.load(names).then(()=>{
    if(names.some(name=>!api.items(name)))failedAt=Date.now();
   }).catch(()=>{failedAt=Date.now()}).finally(()=>{
    pending=null;if(!signal.aborted&&!host.hidden)update();
   });
  }
 }
 a.loading=!!pending;
 let plan;
 try { plan=api.plan(a.name) }
 catch (err) {
  console.error('Could not display plan',err);
  plan={groups:[],message:'Plan unavailable'};
 }
 if(plan.revision!==a.revision){
   a.revision=plan.revision;a.open=new Set(plan.groups.filter(g=>g.childActive||['Running','Paused','Blocked'].includes(g.state)).map(g=>g.key));
   a.selection='';a.offsets[0]=0;
 }
 a.groups=plan.groups;a.message=plan.message;a.run=plan.run;
 const active=root.activeElement;
 if(!active || active!==$('search'))tools();
 list();identity();dragTargets();content();
 if(active?.dataset.act&&!active.isConnected)target(active.dataset.act)?.focus({preventScroll:true});
 // Reloading or traversing forward to an inspector entry restores its account.
 if(!source&&!host.hidden&&mobile.matches&&inspectorHistory.name())restoreInspector();
}
function show(on){
 if(!on)clearDrag();
 host.hidden=!on;
 for(const el of document.querySelectorAll('body>header,body>main'))el.inert=on;
 document.body.classList.toggle('roster-visible',on);
 if(on)update();
}
try{
 const pref=JSON.parse(localStorage.getItem('fleet-roster-layout'));
 if(Number.isFinite(pref?.width))view.width=pref.width;
 if(pref?.compact){view.compact=true;$('app').classList.add('compact')}
}catch{}
const chrome=new ResizeObserver(()=>{
 const height=root.querySelector('header').offsetHeight+$('planner-update').offsetHeight;
 $('shell').style.setProperty('--roster-chrome',height+'px');
});
chrome.observe(root.querySelector('header'));chrome.observe($('planner-update'));
const positionObserver=new ResizeObserver(placeWithdrawal);positionObserver.observe($('inspector'));positionObserver.observe($('identity'));
signal.addEventListener('abort',()=>positionObserver.disconnect(),{once:true});
window.addEventListener('resize',placeWithdrawal,{signal});host.addEventListener('scroll',placeWithdrawal,{signal,passive:true});
signal.addEventListener('abort',()=>chrome.disconnect(),{once:true});
size(view.width);nav();
return {show,update,inspect(name,tab,key){
 const a=accounts.find(a=>a.name===name);if(!a)return;
 const index={inventory:1,bank:2,equipment:3}[tab];if(!index)return;
 inspectorTab=index;a.find='';endPackSelection(a);a.withdrawal=null;a.itemChoice=null;a.detail[index]=Math.max(0,[null,a.bag,a.bank,a.wear][index].findIndex(r=>r?.[0]===key));
 choose(a.id,false,'account:'+a.id);selectInspectorTab(index);update();reveal('slot:'+a.detail[index]);
 },visibleNames:()=>filtered().map(a=>a.name),refreshSelection:()=>{if(!host.hidden)list()},
 setTrayCount(n){
  if(trayCount===n)return;
  trayCount=n;
  for(const el of root.querySelectorAll('[data-act="quick:tray"]'))el.textContent=trayLabel();
 },dispose(){
 show(false);controller.abort();mobile.onchange=null;disposeArt();host.remove();
}};
}
