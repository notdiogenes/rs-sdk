import { markup, rosterStyle } from './dashboard-roster-style';
import { installArt } from './dashboard-roster-art';
import { btn, esc, expanded, fmt, il, icon, meter, portrait, pressed, ui } from './dashboard-roster-ui';
import { renderPlan, symbol } from './dashboard-roster-plan';
import { bankCells, bindReadings, bonuses, panel, readout, sprite, thing } from './dashboard-roster-panes';
import { createMap } from './dashboard-roster-map';

// The signed-in roster shares the desk's reading cache, editors and review dialogs.
// A shadow tree isolates the game layout from table, modal and card rules.
export function createRoster(api) {
const host=document.createElement('fleet-roster');
host.hidden=true;
const root=host.attachShadow({mode:'open'});
root.innerHTML=`<style>${rosterStyle}</style><div id="app">${markup}</div>`;
document.body.append(host);
const disposeArt=installArt(root);
const $=id=>root.getElementById(id),mobile=matchMedia('(max-width: 880px)');
const accounts=[],order=[],controller=new AbortController(),signal=controller.signal;
const avatars=['A Wayfarer','A Vagrant','A Bohemian','A Pirate','A Nomad','A Drifter','A Wanderer','A Vagabond','Lumb90bdaa0'];
const navs=[['users','Roster'],['history','Activity'],['bank','Supplies']],tabs=[['plan','Plan'],['bag','Backpack'],['bank','Bank'],['gear','Gear'],['skills','Skills']];
const view={id:0,page:0,query:'',filter:0,sort:-1,reverse:false,width:33.33,checked:new Set(),compact:false,travel:500,forecast:false};
const bot=()=>accounts[view.id],paused=a=>esc(a.state);
const {mapHTML,mapPaint,mapClick,camera}=createMap({root,$,bot:()=>bot(),accounts,order,view,choose,modal,api,signal});
const dot=a=>`<span class="state ${a.paused?'paused':''}"><i></i>${paused(a)}</span>`;
function nav(){
$('nav').innerHTML=navs.map(([k,t],i)=>btn('page:'+i,ui(k,17)+t,'',pressed(i===view.page))).join('');
$('actions').innerHTML=btn('controls',ui('filter',15)+'<span>Controls</span>','about','aria-label="Fleet controls"')+btn('settings',ui('layout',17)+'<span>Layout</span>'+ui('down',12),'layout','aria-label="Layout options"');
}
function tools(){
const running=accounts.filter(a=>a.state==='Running').length;
$('tools').innerHTML=`<div class="toolrow"><h1>${['Accounts','Activity log','Bank supplies'][view.page]}</h1>
<div class="filters">${['All','Running','Paused'].map((t,i)=>btn('filter:'+i,t+' <span>'+[accounts.length,running,accounts.filter(a=>a.paused).length][i]+'</span>','',pressed(i===view.filter))).join('')}</div>
<label class="search">${ui('search',16)}<input id="search" type="search" autocomplete="off" aria-label="Search" placeholder="${['Search accounts','Search activity','Search items'][view.page]}" value="${esc(view.query)}"><kbd>/</kbd></label></div>`;
}
function filtered(){
return order.map(i=>accounts[i]).filter(a=>!view.filter||(view.filter===2?a.paused:a.state==='Running')).filter(a=>[a.name,a.loc,a.task,a.action,...(view.page===2?a.bank.flat():[])].join(' ').toLowerCase().includes(view.query.toLowerCase().trim())).sort((a,b)=>{
const sort=view.sort;if(sort<0)return 0;
const v=x=>[x.name,x.task,x.pct,x.loc][sort];return (view.reverse?-1:1)*(sort===2?v(a)-v(b):v(a).localeCompare(v(b)))});
}
function list(){
const all=filtered(), ids=all.map(a=>a.id),n=view.checked.size;
const heads=['Account','Activity','Progress','Location'];
const heading=`<div class="columns grid"><input id="all" aria-label="Select visible accounts" type="checkbox" ${all.length&&ids.every(id=>view.checked.has(id))?'checked':''} ${!all.length?'disabled':''}>${heads.map((h,i)=>btn('sort:'+i,h+ui(view.sort===i?'down':'sort',12),view.sort===i?(view.reverse?'sorted':'sorted up'):'')).join('')}</div>`;
const roster=all.map(a=>`<div class="row grid ${view.id===a.id?'chosen':''} ${a.paused?'hold':''}">
<input type="checkbox" aria-label="Select ${esc(a.name)}" data-id="${a.id}" ${view.checked.has(a.id)?'checked':''}>
<button data-act="account:${a.id}" class="name" aria-label="Inspect ${esc(a.name)} · ${paused(a)} · ${esc(a.task)}" ${pressed(a.id===view.id)}>${portrait(a.avatar)}<span><strong>${esc(a.name)}</strong>${dot(a)}</span></button>
<div class="job"><strong>${symbol(a.icon,a.task)}<span>${esc(a.task)}</span></strong><small>${a.paused?'Plan paused':esc(a.action)}</small></div>
<div class="progress"><div>${esc(a.progress)}</div>${a.pct==null?'':meter(a.pct)}</div>
<div class="location">${ui('pin',14)}${esc(a.loc)}</div></div>`).join('');
let extra='';
if(view.page===1)extra=all.map(a=>btn('account:'+a.id,portrait(a.avatar)+`<span><strong>${esc(a.name)}</strong><small>${esc(a.task)}</small></span><span>${a.paused?'Plan paused':esc(a.action)}</span>${dot(a)}${ui('right')}`,'log')).join('');
if(view.page===2)extra=all.flatMap(a=>a.bank.filter(r=>[a.name,a.loc,a.task,a.action,...r].join(' ').toLowerCase().includes(view.query.trim().toLowerCase())).map(r=>btn('bank:'+a.id+'-'+a.bank.indexOf(r),thing(r[0])+`<strong>${esc(r[1])}</strong><span>${esc(a.name)}</span><b>${fmt(r[2])}</b>${ui('right')}`,'log supplies'))).join('');
const footer=n&&view.page===0?`<b>${n} selected</b>${btn('clear','Clear')+btn('bulk:1',ui('pause',14)+'Pause')+btn('bulk:0',ui('play',14)+'Resume')}`:`<span>${all.length} of ${accounts.length} accounts</span>${view.page===0?btn('visible','Select visible')+btn('density',ui('filter',14)+(view.compact?'Comfortable':'Compact')):btn('page:0','Back to roster')}`;
$('list').innerHTML=(view.page===0?heading:'')+(all.length?(view.page?extra:roster):`<div class="empty">${ui('search',24)}<b>No matches</b>${btn('reset','Clear search and filters')}</div>`)+`<footer class="${n&&view.page===0?'selected':''}">${footer}</footer>`;
if($('all'))$('all').indeterminate=ids.some(id=>view.checked.has(id))&&!ids.every(id=>view.checked.has(id));
}
function identity(){
const a=bot();
const k=JSON.stringify([a.name,a.state,a.canPause]);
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
${!a.canPause?btn('edit','Plan','pause'):btn('pause',ui(a.paused?'play':'pause',13)+(a.paused?'Resume':'Pause'),'pause')}</div>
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
const toolsData=[['Bronze',7,0,'#d8915e'],['Iron',6,140,'#bbb6b5'],['Steel',5,500,'#d8e5e8'],['Mithril',4,1300,'#96a9f5'],['Adamant',3,3200,'#90bf93'],['Rune',2,32000,'#73cad1']];
function table(){
const sim=view.forecast,qty=sim?1022:131;
const data=toolsData.map(([n,rate,price,c])=>({n,price,c,work:rate*qty,score:rate*qty+(price?(sim?10+view.travel:100)+price/10:0)}));
const win=data.reduce((x,y)=>x.score<=y.score?x:y);
return `<table><thead><tr><th>Pickaxe</th><th>Price (gp)</th><th>Work</th><th>Score</th></tr></thead><tbody>${data.map(r=>`<tr class="${r===win?'winner':''}"><td>${icon('pick',r.c)}${r.n}</td><td>${r.price?fmt(r.price):'Owned'}</td><td>${fmt(r.work)}</td><td>${fmt(r.score)}</td></tr>`).join('')}</tbody></table>
<div class="result">${ui('check',15)}${win.price?win.n+' saves '+fmt(data[0].score-win.score)+' points over bronze.':'Keep bronze. No upgrade saves points.'}</div>`
}
function comparison(){
return `<div class="switch">${btn('quote:0','At purchase','',pressed(!view.forecast))+btn('quote:1','Revised estimate','',pressed(view.forecast))}</div>
<p>${view.forecast?'131 now + 891 forecast = 1,022 essence. Adjust the example round trip to compare scores.':'Historical replay · The original calculation counted 131 essence and a fixed trip cost. Mithril had the lowest score.'}</p>
${view.forecast?`<label class="slider">Example trip <output id="tiles">${fmt(view.travel)} tiles</output><input type="range" id="distance" min="0" max="4000" step="1" value="${view.travel}" aria-label="Example round trip in tiles"></label>`:''}
<div id="quoteTable">${table()}</div><details class="formula"><summary>How scores work</summary><p>Lower wins. Work is the tool rate × essence. Purchases add 0.1 point per gp and ${view.forecast?'10 setup points plus the routed distance. This replay uses a sample distance.':'100 points for travel and setup.'}</p></details>`
}

function content(){
 const a=bot(),c=$('content');
 const html=(a.tab===0?renderPlan(a,view,{time:api.time,replay:comparison}):panel(a))+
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

function choose(id,bank){
 const current=bot().tab;
 view.id=id;bot().tab=bank?2:current;
 if(mobile.matches){$('app').classList.add('inspect');$('fleet').inert=true}
 api.choose(bot().name);
 update();
 $('content').scrollTop=0;
 if(mobile.matches)target('back')?.focus({preventScroll:true});
}
function controls(){
 modal('Fleet controls',`<div class="sources" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${api.actions.map(([label],i)=>btn('command:'+i,label)).join('')}</div>`);
}
function outside(e,el){const r=el.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom}
function settings(){
modal('Layout',`<label class="slider wide">Inspector width <output id="amount">${Math.round(view.width)}%</output><input id="ratio" type="range" min="26" max="45" value="${Math.round(view.width)}"></label><p class="wide">Drag the divider or use its arrow keys. Double-click to return to one third.</p>
<label class="check"><input id="dense" type="checkbox" ${view.compact?'checked':''}>Compact account rows</label><div class="controls">${btn('default','Reset layout')+btn('close','Done','primary')}</div>`)
}
function reset(){view.filter=0;view.query='';view.checked.clear();tools();list()}
root.addEventListener('click',e=>{
if(e.target===$('modal')&&outside(e,$('modal'))){$('modal').close();return}
const b=e.target.closest('button[data-act]');if(!b){const row=e.target.closest('.row');if(row&&!e.target.matches('input'))row.querySelector('.name').click();return}
const act=b.dataset.act,[action,arg]=act.split(':'),n=+arg,a=bot(),restore=b.matches(':focus-visible');
switch(action){
case 'controls':controls();return;
case 'command':$('modal').close();api.actions[n][1](a.name);return;
case 'edit':api.edit(a.name);return;
case 'manage':api.manage(a.name,a.tab);return;
case 'close':$('modal').close();return;
case 'settings':settings();return;
case 'default':size(100/3);if(view.compact)density();$('modal').close();return;
case 'account':choose(n,false);break;
case 'bank':{const [id,index]=arg.split('-').map(Number);const dest=accounts[id];dest.find='';dest.byName=false;dest.detail[2]=index||0;choose(id,true);break}
case 'slot':selectSlot(n,b);return;
case 'clearbank':$('find').value='';applySearch();$('find').focus();return;
case 'sortbank':a.byName=!a.byName;content();break;
case 'zoom':case 'overview':case 'center':case 'marker':case 'fullmap':mapClick(action,n);return;
case 'back':$('app').classList.remove('inspect');$('fleet').inert=false;target('account:'+view.id)?.focus({preventScroll:true});return;
case 'page':view.page=n;reset();nav();update();break;
case 'reset':reset();break;
case 'sort':view.reverse=view.sort===n?!view.reverse:false;view.sort=n;list();break;
case 'filter':view.filter=n;tools();list();break;
case 'visible':filtered().forEach(a=>view.checked.add(a.id));list();break;
case 'clear':view.checked.clear();list();break;
case 'density':density();break;
case 'bulk':case 'pause':{
const set=action==='pause'?[a.id]:Array.from(view.checked),pause=action==='pause'?!a.paused:!!n;

api.review(set.map(id=>accounts[id].name),pause?'pause':'resume');return}
case 'tab':a.tab=n;update();$('content').scrollTop=0;if(!n&&a.selected)reveal('step:'+a.selected);break;
case 'expand':a.open=a.groups.every(g=>a.open.has(g.key))?new Set():new Set(a.groups.map(g=>g.key));content();$('content').scrollTop=0;break;
case 'group':{const key=a.groups[n].key;if(a.open.has(key))a.open.delete(key);else a.open.add(key);}content();reveal(act);break;
case 'step':a.selection=a.selected===arg?'':a.steps.get(arg).path;content();reveal(act);break;
case 'evidence':api.evidence(a.name,a.run,a.steps.get(arg).s);return;
case 'quote':view.forecast=!!n;content();reveal('step:'+a.selected);break;
}
if(restore&&!(mobile.matches&&['account','bank'].includes(action)))target(act)?.focus({preventScroll:true})
});
root.addEventListener('input',e=>{
const x=e.target;
if(x.id==='search'){view.query=x.value;list()}
if(x.id==='find')applySearch();
if(x.id==='distance'){view.travel=+x.value;$('tiles').textContent=fmt(view.travel)+' tiles';$('quoteTable').innerHTML=table()}
if(x.id==='ratio')size(+x.value)
});
root.addEventListener('change',e=>{
const x=e.target;if(x.id==='dense')density();
if(x.id==='all'||x.hasAttribute('data-id')){
const ids=x.id==='all'?filtered().map(a=>a.id):[+x.dataset.id];ids.forEach(id=>x.checked?view.checked.add(id):view.checked.delete(id));list();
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
mobile.onchange=()=>{$('app').classList.remove('inspect');$('fleet').inert=false};

function saveLayout(){
 try{localStorage.setItem('fleet-roster-layout',JSON.stringify({width:view.width,compact:view.compact}))}catch{}
}
let pending,failedAt=0;
function update(){
 const rows=api.rows();
 if(!rows.length)return;
 const previous=new Map(accounts.map(a=>[a.name,a]));
 const names=rows.map(r=>r.name);
 const selected=api.selected();
 const tab=bot()?.tab??3;
 const checked=new Set([...view.checked].map(i=>accounts[i]?.name));
 accounts.length=order.length=0;
 view.checked.clear();
 rows.forEach((row,id)=>{
  const a=previous.get(row.name)??{tab,find:'',byName:false,detail:[0,0,0,4,15],open:new Set(),groups:[]};
  Object.assign(a,row,{id,avatar:avatars.includes(row.name)?avatars.indexOf(row.name):id%9});
  bindReadings(a,api.items(row.name),row.snapshot);
  accounts.push(a);order.push(id);
  if(checked.has(row.name))view.checked.add(id);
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
   a.selection='';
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
return {show,update,dispose(){
 show(false);controller.abort();mobile.onchange=null;disposeArt();host.remove();
}};
}
