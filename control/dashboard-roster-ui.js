const paths={
transfer:'M3 7h17l-4-4m4 14H3l4-4M3 17l4 4M20 7l-4 4',
users:'M14 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4a3.5 3.5 0 0 1 0 7M17 14q5 1 5 6',
history:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2',
bank:'M2 9h20L12 3 2 9M5 12v6m5-6v6m4-6v6m5-6v6M2 21h20',
search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 0 1 14 0M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
layout:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M14 4v16',
plan:'M4 5h4v4H4zM12 7h8M4 15h4v4H4zM12 17h8',
bag:'M5 21q-2 0-2-2v-7q0-8 9-8t9 8v7q0 2-2 2H5ZM9 4q0-5 6 0M7 21v-6h10v6M9 10h6',
gear:'M12 2l9 4v6q-1 6-9 10-8-4-9-10V6zM12 6v12',
skills:'M4 20v-7h3v7zM11 20V9h3v11zM18 20V4h3v16z',
stop:'M5 5h14v14H5z',play:'M6 4l13 8-13 8z',pause:'M7 5v14M16 5v14',
down:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',left:'M15 6l-6 6 6 6',check:'M5 12l5 5L20 7',
x:'M5 5l14 14M19 5 5 19',link:'M14 4h6v6m0-6L10 14m8-1v6H5V6h6',
expand:'M7 8l5-5 5 5M7 16l5 5 5-5',sort:'M8 4v16m-4-4 4 4 4-4m4 4V4m-4 4 4-4 4 4',
info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.5',
book:'M4 6q0-3 3-3h13v15H7q-3 0-3 3V6M4 21h15M8 8h8M8 12h6',
filter:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0'};
export function ui(k,w=16){return `<svg class="ic" aria-hidden="true" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${k==='pause'?3:1.8}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`}
export const colors=['#9984ee','#6fcaa2','#dc9362','#7dbade','#e3bf6e','#d77684','#94b8a6','#6e9ed0','#ae9bcc'];
export function portrait(id){
id=id%colors.length;
const hats=[
['          aa   ','        aaAa   ','       aaDaa   ','      aaDDaa   ','     aaAAAAaa  ','    agggggggga ','  aaaaAAAAAAAaa',' aADDDDDDDDDDDAa'],
['      aaAAa   ','    aaAAAAAaa  ','   aaAAgAAAAAa ','  aaAAgGgAAAADa',' aaADDDDDDDDAAa',' aaDggGGGGggDAa',' aaDDDDDDDDDDAa',' aAD        DDa'],
['          aga','    aaaaaaaa','   aaaAAaAaaA','  aaAAAAAAAAAa',' aaAAgggggggAAa',' aAAADDDDDDDDAAa','  DDDaaaaaaDDD','  DD         D'],
['     aaaa     ','    aaAAAaa','  aaaAAAAAAaa',' aaAgAgggggAAa',' aaDggGGGGggDAa','aaDDDDDDDDDDDDAa',' DDAaaaaaaaaADD',' DA         ADD'],
['      ggg     ',' gg   gGg   gg ',' gGg agGga gGg ','  gGgggGgggGg  ','  ggGGGgGGGgg  ','  ggggggggggg  ','  DDDDDDDDDDD  ','  AD        DA ']];
const base=['','','','','   DDDDDDDDD  ','  DDDDDDDDDDDD ','  DDDDDDDDDDDD ','  DDDwDDDDDwDD ','  ADDwwDDwwDDA ','  ADDDDDDDDDDA ','  AaDDDDDDDDaA ','  AAaDDDDDDaAA ','  aAAaDDDDaAAa ',' aaAAAaggAAAAAa ','aaAAADdGGdDAAAAa','aAAADddddddDAAAA'];
const map={a:colors[id],A:'color-mix(in srgb,'+colors[id]+' 68%, #171830)',d:'color-mix(in srgb,'+colors[id]+' 40%, #101319)',D:'#14161f',G:'#ffedab',g:'#d09b4d',w:'#ffe8aa'};
let svg=''; const hat=hats[[0,1,2,3,4,1,3,4,2][id]];
for(let y=0;y<16;y++)for(let x=0;x<16;x++){const k=(hat[y]?.[x]||' ').trim()||base[y]?.[x];if(map[k])svg+=`<rect x="${x}" y="${y}" width="1" height="1" fill="${map[k]}"/>`}
return `<span class="portrait" style="--tone:${colors[id]}"><svg viewBox="-2 -2 20 18" shape-rendering="crispEdges" aria-hidden="true">${svg}</svg></span>`}
export function item(key){
const special={
air:'<path d="M5 11h10q4-4-1-4M5 14h12q3 3 0 4M9 8h2" stroke="#454956" fill="none" stroke-width="1.7"/>',
mind:'<path d="M12 18C3 14 10 5 15 9s-2 9-3 4l1-1M12 18l3-3" stroke="#8a421f" fill="none" stroke-width="2"/>',
law:'<path d="M12 5v13M6 9h12L12 16 6 9" stroke="#335a9f" fill="none" stroke-width="1.8"/>',
ess:'<path d="M6 14l5-7 6 6-4 5-5-1z" fill="#9d9bc7"/><path fill="#e2dfff" d="M6 14l5-7 1 6z"/>'};
if(special[key])return icon('rune').replace(/<path fill="none".*?<\/svg>/,special[key]+'</svg>');
if(key==='coins')return '<svg class="graphic" viewBox="0 0 24 24" aria-hidden="true"><path fill="#ac7028" d="M2 12h11v9H2zM11 5h11v15H11z"/><path stroke="#ffd870" stroke-width="2" d="M2 12h10M2 15h10M2 18h10M11 5h11M11 8h11M11 11h11M11 14h11M11 17h11"/></svg>';
return icon(key)}

export function icon(key,tint='#91a7e9'){
const shapes={
pick:'<path fill="#ac7444" d="M2 18 14 6l3 3L5 21H2Z"/><path fill="'+tint+'" d="M3 5 9 2h5l7 7 1 9-4-6-7-6Z"/><path fill="#fff9" d="m5 4 6-2h3l4 4-6-2z"/>',
hat:'<path fill="#808de3" d="m2 17 4-2 4-13 9 4-6 1 4 8 5 2-1 3H3Z"/><path fill="#5363b2" d="M11 6 8 16h9l-4-9 5-1-8-4Z"/><path fill="#f3ce7e" d="M7 12h9l1 3H6Z"/><path fill="#d1deff" d="m4 17 15 1-14 1Z"/>',
quest:'<path fill="#628dcf" d="m12 1 4 7 7 4-7 4-4 7-4-7-7-4 7-4Z"/><path fill="#cce9ff" d="m12 3 1 8 8 1-8 1-1 8-1-8-8-1 8-1Z"/>',
staff:'<path fill="#ad7540" d="M3 20 15 6l3 2L6 22Z"/><circle cx="17" cy="6" r="5" fill="#bcd8e8"/><circle cx="16" cy="5" r="2.5" fill="#eaffff"/>',
mask:'<path fill="#aa91cf" d="M2 7h7l3 2 3-2h7l-2 9-5 2-3-3-3 3-5-2Z"/><path fill="#312842" d="m5 10 5 2-4 1zm14 0-5 2 4 1z"/>',
tree:'<path fill="#ab8352" d="M10 14h4v8h-4z"/><path fill="#65975d" d="m12 1 7 8h-3l6 8H2l6-8H5Z"/><path fill="#a5c57b" d="M12 2 6 9h3l-5 7h5Z"/>',
fish:'<path fill="#80b7cb" d="m1 6 6 4 6-3 1-5 3 5 6 5-5 5H9l-3-3-5 4z"/><circle cx="18" cy="11" r="1" fill="#142023"/>',
rune:'<path fill="#acafad" d="M6 3h10l5 5v9l-5 4H7l-5-5V8Z"/><path fill="#d5d4c9" d="m3 9 4-5h9l3 3-10 1-5 8Z"/><path fill="none" stroke="'+tint+'" stroke-width="2" d="m8 15 5-8 3 8-5-3"/>'
};return '<svg aria-hidden="true" class="graphic" viewBox="0 0 24 24">'+(shapes[key]||shapes.rune)+'</svg>'}
export const btn=(act,label,cls='',attrs='')=>`<button data-act="${act}" class="${cls}" ${attrs}>${label}</button>`;
export const il=(act,key,label,cls='square')=>btn(act,ui(key,17),cls,`aria-label="${label}" title="${label}"`);
export const pressed=b=>'aria-pressed="'+b+'"', expanded=b=>'aria-expanded="'+b+'"';
export const meter=(p,cls='')=>`<span class="meter ${cls}" aria-hidden="true"><i style="width:${p}%"></i></span>`;
export const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US'):'—';
Object.assign(paths,{plus:'M4 12h16M12 4v16',minus:'M4 12h16',center:'M12 2v4m0 12v4M2 12h4m12 0h4M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M11 12h2',full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6'});
