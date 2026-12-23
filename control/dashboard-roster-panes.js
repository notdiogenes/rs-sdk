import { esc, fmt, btn, ui, meter, pressed } from './dashboard-roster-ui';
const slots=[['Head',78,4,0],['Cape',37,43,1],['Neck',78,43,2],['Ammo',119,43,10],['Main hand',22,82,3],['Body',78,82,5],['Offhand',134,82,6],['Legs',78,122,7],['Hands',22,162,8],['Feet',78,162,9],['Ring',134,162,4]];
export const equipmentDisplaySlots=[0,1,2,13,3,4,5,7,9,10,12];
const skillNames=['Attack','Hitpoints','Mining','Strength','Agility','Smithing','Defence','Herblore','Fishing','Ranged','Thieving','Cooking','Prayer','Crafting','Firemaking','Magic','Fletching','Woodcutting','Runecraft','Slayer'];
const skillArt=[0,6,12,1,7,13,2,8,14,3,9,15,4,10,16,5,11,17,18,19];
const levels=[0,0];let sum=0;
for(let j=1;j<99;j++){sum+=Math.floor(j+300*2**(j/10));levels.push(Math.floor(sum/4))}
function levelAt(xp){return levels.findLastIndex(v=>v<=xp)}
const uiSource='https://github.com/notdiogenes/rs-sdk/blob/main/server/content/scripts/';
const bonusData={"577":["skill_magic/configs/magic.obj",{"magicattack":3,"magicdefence":3}],"579":["skill_magic/configs/magic.obj",{"magicattack":2,"magicdefence":2}],"841":["skill_combat/configs/ranged/bows.obj",{"rangeattack":8}],"886":["skill_combat/configs/ranged/arrows.obj",{"rangebonus":16}],"1011":["_unpack/225/all.obj",{}],"1021":["skill_crafting/configs/dye_cape/capes.obj",{"slashdefence":1,"crushdefence":1,"rangedefence":2}],"1025":["_unpack/225/all.obj",{}],"1027":["skill_crafting/configs/dye_cape/capes.obj",{"slashdefence":1,"crushdefence":1,"rangedefence":2}],"1029":["skill_crafting/configs/dye_cape/capes.obj",{"slashdefence":1,"crushdefence":1,"rangedefence":2}],"1031":["skill_crafting/configs/dye_cape/capes.obj",{"slashdefence":1,"crushdefence":1,"rangedefence":2}],"1059":["skill_crafting/configs/leather/leather_gear.obj",{"slashdefence":1,"crushdefence":2}],"1061":["skill_crafting/configs/leather/leather_gear.obj",{"slashdefence":1,"crushdefence":1}],"1063":["skill_crafting/configs/leather/leather_gear.obj",{"rangeattack":4,"stabdefence":2,"slashdefence":2,"crushdefence":1}],"1095":["skill_crafting/configs/leather/leather_gear.obj",{"rangeattack":4,"stabdefence":2,"slashdefence":2,"crushdefence":1}],"1129":["skill_crafting/configs/leather/leather_gear.obj",{"magicattack":-2,"rangeattack":2,"stabdefence":8,"slashdefence":9,"crushdefence":10,"magicdefence":4,"rangedefence":9}],"1169":["skill_crafting/configs/leather/leather_gear.obj",{"magicattack":-1,"rangeattack":2,"stabdefence":4,"slashdefence":6,"crushdefence":8,"magicdefence":4,"rangedefence":4}],"1171":["skill_combat/configs/melee/shields.obj",{"stabdefence":4,"slashdefence":5,"crushdefence":3,"magicdefence":1,"rangedefence":4}],"1359":["skill_woodcutting/configs/axes/axes.obj",{"stabattack":-2,"slashattack":26,"crushattack":24,"slashdefence":1,"strengthbonus":29}],"1381":["skill_combat/configs/magic/staves.obj",{"slashattack":-1,"crushattack":7,"magicattack":10,"stabdefence":2,"slashdefence":3,"crushdefence":1,"magicdefence":10,"strengthbonus":3}],"1478":["_unpack/225/all.obj",{"stabattack":4,"slashattack":4,"crushattack":4,"magicattack":4,"rangeattack":4}],"1704":["skill_magic/configs/enchanted_jewelry.obj",{"stabattack":10,"slashattack":10,"crushattack":10,"magicattack":10,"rangeattack":10,"stabdefence":3,"slashdefence":3,"crushdefence":3,"magicdefence":3,"rangedefence":3,"strengthbonus":6,"prayerbonus":3}],"1727":["skill_magic/configs/enchanted_jewelry.obj",{"magicattack":10}],"2552":["skill_magic/configs/enchanted_jewelry.obj",{}],"2570":["skill_magic/configs/enchanted_jewelry.obj",{}]};
export function sprite(c,i,w,h=w){
 return `<i aria-hidden="true" class="sprite ${c}" data-cell="${i},${w},${h}"></i>`
}
export const thing=id=>sprite('thing',id,64,66);
function talent(i){const n=skillArt[i];return sprite(n>17?'statpic2':'statpic',n%18,6,3)}
function digits(n){
 return `<span class="pixels" aria-hidden="true">${String(n).split('').map(k=>`<i class="digit" data-cell="${k.charCodeAt(0)},16,16"></i>`).join('')}</span>`
}
function amount(count){return count>1?`<span class="qty">${digits(count>=100000?Math.floor(count/1000)+'K':count)}</span>`:''}
function markItem(row){return row?thing(row[0])+amount(row[2]):''}
export function titleFor(s){return `aria-label="${esc(s)}" title="${esc(s)}"`}
function slotInfo(a,idx,i,row,position){
 const label=(position?position+' · ':'')+(row?row[1]+(row[2]>1?' × '+fmt(row[2]):''):'Empty');
 const selecting=idx===1?a.packSelection:idx===2?a.withdrawal?.rows:null;
 const chosen=selecting?!!row&&selecting.has(idx===2?row[0]:i):a.detail[idx]===i;
 const draggable=!!row&&a.managed&&(!selecting||chosen);
 return pressed(chosen)+' '+titleFor(label)+(draggable?' draggable="true"':'')+(selecting&&!row?' disabled':'')
}
function gear(a){
 const links=[[78,39,2],[78,68,2],[78,105,2],[78,146,2],[22,118,2],[22,154,2],[134,118,2],[134,154,2],[48,81,3],[107,81,3],[58,42,3],[112,41,3]];
 const pos=(x,y)=>`style="left:${x/190*100}%;top:${y/204*100}%"`;
 return `<div class="wear rpg" aria-label="Worn equipment">${links.map(([x,y,k])=>`<span class="bridge" ${pos(x,y)}>${sprite('frameart',k,5,3)}</span>`).join('')}
 ${slots.map(([s,x,y,k],i)=>btn('slot:'+i,sprite('frameart',0,5,3)+
 `<span class="gearicon">${a.wear[i]?markItem(a.wear[i]):sprite('worn',k,4,3)}</span>`,'socket',pos(x,y)+' '+slotInfo(a,3,i,a.wear[i],s))).join('')}</div>`
}
function backpack(a){
 return `<div class="baggrid rpg"${a.packSelection?' data-selecting':''}>${Array.from({length:28},(_,i)=>btn('slot:'+i,markItem(a.bag[i]),'bagitem',`style="left:${(14+42*(i%4))*100/190}%;top:${(6+36*Math.floor(i/4))*100/261}%" `+slotInfo(a,1,i,a.bag[i],'Slot '+(i+1)))).join('')}</div>`
}
function skillGrid(a){
 const lv=a.base;
 return `<div class="skillgrid rpg">${skillNames.map((name,i)=>btn('slot:'+i,
 `<span class="slab">${sprite('frameart',4,5,3)+sprite('frameart',5,5,3)}</span>${talent(i)}
 <span class="currentNum">${digits(lv[i]??"-")}</span><span class="baseNum">${digits(lv[i]??"-")}</span>`,'skillcell',pressed(a.detail[4]===i)+' '+titleFor(name+' · Level '+(lv[i]??'unavailable')+(a.skillXP[i]==null?'':' · '+fmt(a.skillXP[i])+' XP')))).join('')}
 <div class="totalstat">Total level<b>${lv.some(v=>v==null)?"—":fmt(lv.reduce((a,b)=>a+b,0))}</b></div></div>`
}
export function bankRows(a){
 const list=a.bank.map((row,i)=>({row,i})).filter(o=>o.row[1].toLowerCase().includes(a.find.trim().toLowerCase()));
 if(a.byName)list.sort((a,b)=>a.row[1].localeCompare(b.row[1]));
 return list
}
export function bankCells(a){
 const rows=bankRows(a);
 if(!a.bank.length)return '<div class="empty">Bank is empty</div>';
 if(!rows.length)return '<div class="empty">No matches'+btn('clearbank','Clear search')+'</div>';
 if(!rows.some(o=>o.i===a.detail[2]))a.detail[2]=rows[0].i;
 return `<div class="vault"${a.withdrawal?' data-selecting':''}>${rows.map(({row,i})=>btn('slot:'+i,markItem(row),'bankitem',slotInfo(a,2,i,row,'Bank'))).join('')}</div>`
}
export function readout(a){
 const t=a.tab,i=a.detail[t];
 if(t===4){
  const xp=a.skillXP[i];
  if(xp==null)return `<div class="picked">${talent(i)}<div><strong>${skillNames[i]}</strong><small>XP unavailable</small></div><b>Base ${a.base[i]??'—'}</b></div>`;
  const level=levelAt(xp),next=levels[level+1],base=levels[level];
  return `<div class="picked">${talent(i)}<div><strong>${skillNames[i]}</strong><small>${fmt(xp)} XP</small></div><b>Level ${level}</b></div>
  <div class="xpnext">${next?meter(100*(xp-base)/(next-base))+'<small>'+fmt(next-xp)+' XP to level '+(level+1)+' · '+fmt(next)+' XP</small>':'<small>Maximum level</small>'}</div>`
 }
 if(t===2&&!bankRows(a).length)return '';
 const row=(t===1?a.bag:t===2?a.bank:a.wear)[i];
 const label=t===1?'Backpack · Slot '+(i+1):t===2?'Bank · Slot '+(i+1):slots[i][0];
 const count=row?.[2]||0,other=t===1?a.bank:a.bag;
 const stock=row?other.reduce((n,r)=>n+(row[0]===r?.[0]?r[2]:0),0):0;
 const badge=t===3?(row?'Equipped':'Empty'):'× '+fmt(count);
 const pic=row?thing(row[0]):t===3?sprite('worn',slots[i][3],4,3):ui('bag',24);
 return `<div class="picked">${pic}<div><strong>${row?esc(row[1]):t===3?label:'Empty slot'}</strong><small>${row||t!==3?label:'Gear'}${t!==3&&row&&a.ready[t===1?2:1]?' · '+fmt(stock)+(t===1?' in bank':' carried'):''}</small></div><b>${badge}</b></div>`
}
export function panel(a,actions=''){
 const t=a.tab;
 if(!a.ready[t])return '<div class="empty">'+(a.loading?'Reading…':'No current reading.')+'</div>';
 const title=['','Backpack','Bank','Worn equipment','Skills'][t];
 const hint=['',a.bag.filter(Boolean).length+' / 28 slots',a.bank.length+' items',a.wear.filter(Boolean).length+' / 11 slots','Base levels'][t];
 const toolbar=t===2?`<div class="banktools"><label class="search">${ui('search')}<input type="search" id="find" value="${esc(a.find)}" placeholder="Search bank" aria-label="Search bank"></label>${btn('sortbank',ui('sort',14)+(a.byName?'A–Z':'Slot order'),'layout',pressed(a.byName))}</div>`:'';
 return `<div class="cap"><h3>${title}</h3><div class="pack-tools"><small>${hint}</small>${t===1&&a.managed?btn('pack-select',a.packSelection?'Done':'Select items','select-items',pressed(!!a.packSelection)):t===2&&a.managed?btn('bank-select',a.withdrawal?'Done':'Select items','select-items',pressed(!!a.withdrawal)):''}</div></div>${toolbar}
 ${t>=1&&t<=3&&a.managed&&!(t===1&&a.packSelection||t===2&&a.withdrawal)?'<small class="drag-hint">Drag an item to a highlighted tab to move it.</small>':''}
 <div class="gamepane p${t}"><div id="items">${[null,backpack,bankCells,gear,skillGrid][t](a)}</div>
 <div id="readout" aria-live="polite">${t===1&&a.packSelection||t===2&&a.withdrawal?'':readout(a)}${actions}</div>${t===3?'<details class="bonuses"><summary>Equipment bonuses</summary><div id="statsbonus">'+bonuses(a)+'</div></details>':''}</div>`;
}
export function bonuses(a){
 if(a.wear.some(it=>it&&!bonusData[it[0]]))return '<small>Bonuses unavailable for one or more equipped items.</small>';
 const it=a.wear[a.detail[3]],keys=['Stab','Slash','Crush','Magic','Range'];
 const equipped=a.wear.filter(Boolean),val=(r,k)=>r?bonusData[r[0]][1][k]||0:0;
 function cell(k){
  const total=equipped.reduce((s,r)=>s+val(r,k),0),n=val(it,k),signed=x=>(x>=0?'+':'')+x;
  return `<td>${signed(total)}</td><td class="${n?'nonzero':''}">${signed(n)}</td>`
 }
 return `<table><thead><tr><th></th><th colspan="2">Attack</th><th colspan="2">Defence</th></tr><tr><th>Style</th><th>All</th><th>Item</th><th>All</th><th>Item</th></tr></thead><tbody>
 ${keys.map(k=>`<tr><td>${k==='Range'?'Ranged':k}</td>${cell(k.toLowerCase()+'attack')}${cell(k.toLowerCase()+'defence')}</tr>`).join('')}</tbody></table>
 <div class="extras">${['Strength','Prayer','Range'].map(k=>{const v=equipped.reduce((s,r)=>s+val(r,k.toLowerCase()+'bonus'),0);return `<span>${k==='Range'?'Ranged':k} <b>+${v}</b></span>`}).join('')}</div>
 ${it?`<a target="_blank" rel="noopener noreferrer" href="${uiSource+bonusData[it[0]][0]}">${esc(it[1])} · Item definition ${ui('link',12)}</a>`:'<small>Select an equipped item to see its contribution.</small>'}`
}

export function bindReadings(a, reading, snapshot) {
    const [pack, gear, bank] = reading?.rows[0] || [];
    const row = it => [it.id, String(it.name), it.count];
    const current = source => source?.availability === 'live' && Array.isArray(source.items);
    a.ready = [true,current(pack),Array.isArray(bank?.bank?.items),current(gear),!!snapshot?.levels];
    a.bag = Array(28).fill(null);
    if (a.ready[1]) for (const it of pack.items) if (it.slot >= 0 && it.slot < 28) a.bag[it.slot] = row(it);
    a.bank = a.ready[2] ? bank.bank.items.map(row) : [];
    const worn = new Map(a.ready[3] ? gear.items.map(it => [it.slot,row(it)]) : []);
    a.wear = equipmentDisplaySlots.map(slot => worn.get(slot));
    a.skillXP = skillNames.map(name => snapshot?.experience?.[name]);
    a.base = skillNames.map((name,i) => snapshot?.levels?.[name] ?? (a.skillXP[i] == null ? null : levelAt(a.skillXP[i])));
    a.observed = [null,pack?.at,bank?.bank?.at,gear?.at,snapshot?.at];
}
