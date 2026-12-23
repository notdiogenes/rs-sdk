import { markup, rosterStyle } from './dashboard-roster-style';
import { installArt } from './dashboard-roster-art';
import { btn, esc, expanded, fmt, il, meter, portrait, pressed, ui } from './dashboard-roster-ui';
import { renderPlan, symbol } from './dashboard-roster-plan';
import { bankCells, bindReadings, bonuses, panel, readout, sprite, thing } from './dashboard-roster-panes';
import { createMap } from './dashboard-roster-map';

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
const navs=[['page:0','users','Roster'],['quick:map','pin','Map'],['quick:items','bag','Items'],['quick:trade','transfer','Transfers'],['page:2','bank','Supplies'],['quick:activity','history','Activity']],tabs=[['plan','Plan'],['bag','Backpack'],['bank','Bank'],['gear','Gear'],['skills','Skills']];
// Keep the inspector tab for this browser tab, including full document reloads.
const tabStorage='fleet-roster-tab';
let inspectorTab=0;
try{
 const saved=tabs.findIndex(([key])=>key===sessionStorage.getItem(tabStorage));
 if(saved>=0)inspectorTab=saved;
}catch{}
const view={id:0,page:0,query:'',filter:0,sort:-1,reverse:false,width:33.33,checked:api.checked,compact:false};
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
$('nav').innerHTML=navs.map(([act,k,t])=>btn(act,ui(k,17)+t,'',act.startsWith('page:')?pressed(act==='page:'+view.page):'')).join('');
$('actions').innerHTML=btn('quick:tray',trayLabel(),'traylink','title="Command tray"')+btn('controls',ui('filter',15)+'<span>Controls</span>','about','aria-label="Fleet controls"')+btn('settings',ui('layout',17)+'<span>Layout</span>'+ui('down',12),'layout','aria-label="Layout options"');
}
const states=['Idle','Busy','Attention','Offline','Manual','Agent'];
function tools(){
const running=accounts.filter(a=>a.state==='Running').length;
const key=JSON.stringify([view.page,view.filter,view.query,running,accounts.length,accounts.map(a=>a.state)]);
if($('tools').last===key&&$('search')?.value===view.query)return;
$('tools').last=key;
$('tools').innerHTML=`<div class="toolrow"><h1>${view.page===2?'Bank supplies':'Accounts'}</h1>
<div class="filters">${['All','Running','Paused'].map((t,i)=>btn('filter:'+i,t+' <span>'+[accounts.length,running,accounts.filter(a=>a.paused).length][i]+'</span>','',pressed(i===view.filter))).join('')}<select id="other-status" aria-label="More account filters"><option value="0">${view.filter>2?'All':'More'}</option>${states.map((status,i)=>'<option value="'+(i+3)+'" '+(view.filter===i+3?'selected':'')+'>'+status+' ('+accounts.filter(a=>a.state===status).length+')</option>').join('')}</select></div>
<label class="search">${ui('search',16)}<input id="search" type="search" autocomplete="off" aria-label="Search" placeholder="${view.page===2?'Search items':'Search accounts'}" value="${esc(view.query)}"><kbd>/</kbd></label></div>`;
}
function filtered(){
return order.map(i=>accounts[i]).filter(a=>!view.filter||(view.filter===2?a.paused:a.state===(view.filter===1?'Running':states[view.filter-3]))).filter(a=>[a.name,a.loc,a.task,a.action,a.searchText,...(view.page===2?a.bank.flat():[])].join(' ').toLowerCase().includes(view.query.toLowerCase().trim())).sort((a,b)=>{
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
let extra='';
if(view.page===2)extra=all.flatMap(a=>a.bank.filter(r=>[a.name,a.loc,a.task,a.action,...r].join(' ').toLowerCase().includes(view.query.trim().toLowerCase())).map(r=>btn('bank:'+a.id+'-'+a.bank.indexOf(r),thing(r[0])+`<strong>${esc(r[1])}</strong><span>${esc(a.name)}</span><b>${fmt(r[2])}</b>${ui('right')}`,'log supplies'))).join('');
const selected=accounts.filter(a=>view.checked.has(a.name));
const bulk=(pause)=>btn('bulk:'+(pause?1:0),pause?'Pause':'Resume','',selected.some(a=>a.canPause&&a.resume!==pause)?'':'disabled');
const footer=n&&view.page===0?`<b>${n} selected</b>${btn('clear','Clear')+btn('team:travel','Travel')+btn('team:banking','Bank')+btn('team:plan','Group plan')+btn('transfers','Transfers')+btn('team:bank','Visit bank')+btn('team:stock','Compare stock')+btn('team:compare','Compare skills')+bulk(true)+bulk(false)}`:`<span>${all.length} of ${accounts.length} accounts</span>${view.page===0?btn('visible','Select visible')+btn('density',ui('filter',14)+(view.compact?'Comfortable':'Compact')):btn('page:0','Back to roster')}`;
const html=(view.page===0?heading:'')+(all.length?(view.page?extra:roster):`<div class="empty">${ui('search',24)}<b>No matches</b>${btn('reset','Clear search and filters')}</div>`)+`<footer class="${n&&view.page===0?'selected':''}">${footer}</footer>`;
if($('list').last!==html){
 $('list').innerHTML=html;
 $('list').last=html;
}
if($('all'))$('all').indeterminate=ids.some(id=>view.checked.has(id))&&!ids.every(id=>view.checked.has(id));
}
function identity(){
const a=bot();
const k=JSON.stringify([a.name,a.state,a.canPause,a.resume,a.browser,a.browserDisabled,a.managed,trayCount]);
if($('identity').dataset.key===k){
 const meta=root.querySelector('.meta');
 meta.lastChild.textContent=a.loc;
 const label=root.querySelector('.maptag');
 label.querySelector('b').textContent=a.loc;
 label.querySelector('span').textContent=a.pos&&!a.loc.includes(a.pos.x+', '+a.pos.z)?[a.pos.x,a.pos.z].join(', '):'';
 $('miniView').setAttribute('aria-label','Map of '+a.loc+'. Use arrows to pan, plus or minus to zoom and Home to recenter.');
 root.querySelectorAll('.tabs button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===a.tab)));
 mapPaint();return;
}
$('identity').dataset.key=k;
$('identity').innerHTML=`<div class="identity">${il('back','left','Back to roster','back square')}${portrait(a.avatar)}<div><h2>${esc(a.name)}</h2><div class="meta">${dot(a)}<span>·</span>${esc(a.loc)}</div></div>
${!a.canPause?btn('edit','Plan','pause'):btn('pause',ui(a.resume?'play':'pause',13)+(a.resume?'Resume':'Pause'),'pause')}${btn('quick:tools','Tools','square account-tools','aria-label="Account tools" aria-haspopup="dialog"')}</div>
<div class="quick" role="group" aria-label="Actions for ${esc(a.name)}">
${btn('quick:travel',ui('pin',14)+'Travel','travel',a.managed?'':'disabled')+btn('quick:trade','Trade','',a.managed?'':'disabled')+btn('quick:banking','Banking','',a.managed?'':'disabled')+btn('quick:commands','Commands')+
(a.browser?btn('quick:browser',esc(a.browser),'',a.browserDisabled?'disabled':''):'')+
btn('quick:tray',trayLabel(),'mobile-tray','title="Command tray"')}</div>
${mapHTML()}<div class="tabs">${tabs.map(([k,t],i)=>btn('tab:'+i,(i?sprite('sidepic',[0,3,2,4,1][i],13,1):ui(k,15))+t,'',pressed(a.tab===i))).join('')}</div>`;mapPaint()
}
function applySearch(){
 const a=bot();if(a.tab!==2||!$('find'))return;
 a.find=$('find').value;$('content').last=null;$('items').innerHTML=bankCells(a);$('readout').innerHTML=readout(a);
}
function selectSlot(n,b){
 const a=bot();a.detail[a.tab]=n;$('content').last=null;
 $('items').querySelector?.('[aria-pressed="true"]')?.setAttribute('aria-pressed','false');
 b.setAttribute?.('aria-pressed','true');
 $('readout').innerHTML=readout(a)
 if(a.tab===3)$('statsbonus').innerHTML=bonuses(a)
}
function content(){
 const a=bot(),c=$('content');
 const html=(a.tab===0?renderPlan(a,view,{time:api.time}):panel(a))+
   `<div class="controls">${btn(a.tab===0?'edit':'manage',a.tab===0?'Edit plan':a.tab===4?'Compare skills':'Manage items')}</div>`+
   (a.observed[a.tab]?'<small>Observed '+esc(api.time(a.observed[a.tab]))+'</small>':'');
 if(c.last===html&&c.owner===a.name)return;
 const active=root.activeElement,search=active===$('find')&&!!active;
 const selection=search?[active.selectionStart,active.selectionEnd]:null;
 const expanded=c.owner===a.name&&c.querySelector('.bonuses[open]');
 const scroll=c.scrollTop;
 c.innerHTML=html;c.last=html;c.owner=a.name;
 if(expanded&&c.querySelector('.bonuses'))c.querySelector('.bonuses').open=true;
 if(search&&$('find')){$('find').focus({preventScroll:true});$('find').setSelectionRange(...selection)}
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
function closeInspector(){
 if(!source)return;
 const {act,scroll}=source;source=null;
 $('app').classList.remove('inspect');
 host.removeAttribute('inspecting');
 $('fleet').inert=root.querySelector('header').inert=false;
 host.scrollTop=scroll;
 (target(act)||$('search'))?.focus({preventScroll:true});
}
function choose(id,bank,origin){
 view.id=id;
 if(bank)selectInspectorTab(2);else bot().tab=inspectorTab;
 bot().offsets=[];
 if(mobile.matches&&!source){
  source={act:origin||'account:'+id,scroll:host.scrollTop};
  host.setAttribute('inspecting','');
  $('app').classList.add('inspect');
  $('fleet').inert=root.querySelector('header').inert=true;
 }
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
function controls(){
 const revision=api.revision?'<small title="'+esc(api.revision)+'">Fleet Desk · '+esc(api.revision.slice(0,10))+'</small>':'';
 modal('Fleet controls',`<div class="sources" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${api.actions.map(([label],i)=>btn('command:'+i,label==='Auto refresh'?(api.auto()?'Pause auto refresh':'Resume auto refresh'):label)).join('')}</div><div class="controls">${btn('preset:miners','Select miners')+btn('preset:fishers','Select fishers')}</div>${revision}`);
}
function outside(e,el){const r=el.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom}
function settings(){
modal('Layout',`<label class="slider wide">Inspector width <output id="amount">${Math.round(view.width)}%</output><input id="ratio" type="range" min="26" max="45" value="${Math.round(view.width)}"></label><p class="wide">Drag the divider or use its arrow keys. Double-click to return to one third.</p>
<label class="check"><input id="dense" type="checkbox" ${view.compact?'checked':''}>Compact account rows</label><div class="controls">${btn('default','Reset layout')+btn('close','Done','primary')}</div>`)
}
function reset(){view.filter=0;view.query='';tools();list()}
root.addEventListener('click',e=>{
if(e.target===$('modal')&&outside(e,$('modal'))){$('modal').close();return}
const b=e.target.closest('button[data-act]');if(!b){const row=e.target.closest('.row');if(row&&!e.target.matches('input'))row.querySelector('.name').click();return}
const act=b.dataset.act,[action,arg]=act.split(':'),n=+arg,a=bot(),restore=b.matches(':focus-visible');
switch(action){
case 'controls':controls();return;
case 'command':$('modal').close();api.actions[n][1](a.name);return;
case 'edit':api.edit(a.name);return;
case 'manage':case 'quick':{
 const slot=a.detail[a.tab],row=[null,a.bag,a.bank,a.wear][a.tab]?.[slot];
 if(action==='manage'||(arg==='items'&&[1,2,3].includes(a.tab)))api.manage(a.name,a.tab,{focusItem:row?.[0],slot});
 else api.quick(arg,a.name);
 return;
}
case 'transfers':modal('Group transfers', '<p>'+esc([...view.checked].join(' · '))+'</p><div class="controls">'+btn('team:1','Distribute')+btn('team:2','Collect')+btn('team:3','Restock')+'</div>');return;
case 'team':if($('modal').open)$('modal').close();api.team(arg);return;
case 'close':$('modal').close();return;
case 'settings':settings();return;
case 'default':size(100/3);if(view.compact)density();$('modal').close();return;
case 'account':choose(n,false,act);break;
case 'bank':{const [id,index]=arg.split('-').map(Number);const dest=accounts[id];dest.find='';dest.byName=false;dest.detail[2]=index||0;choose(id,true,act);break}
case 'slot':selectSlot(n,b);return;
case 'clearbank':$('find').value='';applySearch();$('find').focus();return;
case 'sortbank':a.byName=!a.byName;content();break;
case 'zoom':case 'center':case 'marker':case 'fullmap':mapClick(action,n);return;
case 'back':closeInspector();return;
case 'page':view.page=n;reset();nav();update();break;
case 'reset':reset();break;
case 'sort':view.reverse=view.sort===n?!view.reverse:false;view.sort=n;list();break;
case 'filter':view.filter=n;tools();list();break;
case 'preset':{
 const match=arg==='miners'?/\b(mining|mine|miner)\b/i:/\b(fish|fishing|fisher|sharks)\b/i;
 view.checked.clear();
 filtered().filter(a=>match.test(a.task)).forEach(a=>view.checked.add(a.name));
 $('modal').close();api.syncSelection();list();return;
}
case 'visible':filtered().forEach(a=>view.checked.add(a.name));api.syncSelection();list();break;
case 'clear':view.checked.clear();api.syncSelection();list();break;
case 'density':density();break;
case 'bulk':case 'pause':{
const set=action==='pause'?[a.name]:Array.from(view.checked),pause=action==='pause'?!a.resume:!!n;

api.review(set,pause?'pause':'resume');return}
case 'tab':{
 if(n===a.tab)return;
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

if(x.id==='ratio')size(+x.value)
});
root.addEventListener('change',e=>{
const x=e.target;if(x.id==='dense')density();
if(x.id==='other-status'){view.filter=+x.value;tools();list();$('other-status').focus();return}
if(x.id==='all'||x.hasAttribute('data-id')){
const ids=x.id==='all'?filtered().map(a=>a.name):[accounts[+x.dataset.id].name];ids.forEach(id=>x.checked?view.checked.add(id):view.checked.delete(id));api.syncSelection();list();
(x.id==='all'?$('all'):root.querySelector('[data-id="'+x.dataset.id+'"]'))?.focus({preventScroll:true})}
});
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
if(e.target===bar&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();size(({ArrowLeft:view.width+1,ArrowRight:view.width-1,Home:26,End:45})[e.key]);return}
if(e.target.matches('input'))return;
if(e.key==='Escape'){if(mobile.matches&&$('app').classList.contains('inspect'))target('back').click();else if(bot().selected&&!bot().tab)target('step:'+bot().selected)?.click();else reset()}
if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!(mobile.matches&&$('app').classList.contains('inspect'))){e.preventDefault();$('search').focus()}
});
mobile.onchange=closeInspector;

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
 notices();
 const rows=api.rows();
 if(!rows.length)return;
 const previous=new Map(accounts.map(a=>[a.name,a]));
 const names=rows.map(r=>r.name);
 const selected=api.selected();
 const tab=inspectorTab;
 const present=new Set(names);
 for(const name of view.checked)if(!present.has(name))view.checked.delete(name);
 accounts.length=order.length=0;
 rows.forEach((row,id)=>{
  const a=previous.get(row.name)??{tab,offsets:[],find:'',byName:false,detail:[0,0,0,4,15],open:new Set(),groups:[]};
  Object.assign(a,row,{id,avatar:avatars.includes(row.name)?avatars.indexOf(row.name):id%9});
  const reading=api.items(row.name);
  const [pack,gear,bank]=reading?.rows[0]||[];
  const sources=[pack,gear,bank?.bank,row.snapshot];
  if(!a.sources||sources.some((value,i)=>a.sources[i]!==value)){
   bindReadings(a,reading,row.snapshot);
   a.sources=sources;
  }
  accounts.push(a);order.push(id);
 });
 view.id=Math.max(0,names.indexOf(selected));
 const a=bot();a.tab=tab;
 if((view.page===2||[1,2,3].includes(a.tab))&&!pending&&Date.now()-failedAt>15000){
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
 list();identity();content();
 if(active?.dataset.act&&!active.isConnected)target(active.dataset.act)?.focus({preventScroll:true});
}
function show(on){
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
size(view.width);nav();
return {show,update,visibleNames:()=>filtered().map(a=>a.name),refreshSelection:()=>{if(!host.hidden)list()},
 setTrayCount(n){
  if(trayCount===n)return;
  trayCount=n;
  for(const el of root.querySelectorAll('[data-act="quick:tray"]'))el.textContent=trayLabel();
 },dispose(){
 show(false);controller.abort();mobile.onchange=null;disposeArt();host.remove();
}};
}
