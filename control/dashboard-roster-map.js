import { btn, colors, ui, il, esc } from './dashboard-roster-ui';
export function createMap({root,$,bot,accounts,order,view,choose,modal,api,signal}) {
 const cache=new Map();
 let frame=0;
 function paintWorld(canvas,w,h,scale,x,z,level){
  const turn=++frame;
  requestAnimationFrame(async()=>{
   if(turn!==frame||signal.aborted)return;
   try {
    const {sheets}=await api.index();
    if(turn!==frame||signal.aborted)return;
    const tiles=sheets.filter(s=>s.level===level && s.size===(scale>1?256:1024)
       && s.x<=x+w/2/scale&&s.x+s.size>x-w/2/scale
       && s.z<=z+h/2/scale&&s.z+s.size>z-h/2/scale);
    const images=await Promise.all(tiles.map(s=>{
     if(!cache.has(s.id)) {
      const image=fetch('/bots/activity?view=travel-map&sheet='+encodeURIComponent(s.id),{signal})
       .then(r=>{if(!r.ok)throw Error();return r.blob()}).then(b=>createImageBitmap(b))
       .catch(()=>{cache.delete(s.id);return null});
      cache.set(s.id,image);
      if(cache.size>32)cache.delete(cache.keys().next().value);
     }
     return cache.get(s.id);
    }));
    if(turn!==frame||signal.aborted||!canvas.isConnected)return;
    canvas.width=Math.round(w);canvas.height=Math.round(h);
    canvas.style.width=w+'px';canvas.style.height=h+'px';
    const c=canvas.getContext('2d');
    c.imageSmoothingEnabled=false;
    tiles.forEach((s,i)=>{if(images[i])c.drawImage(images[i],Math.round(w/2+(s.x-x)*scale),
       Math.round(h/2+(z-s.z-s.size)*scale),s.size*scale,s.size*scale)});
    if(images.some(Boolean))return;
   } catch {if(turn!==frame||signal.aborted)return}
   canvas.width=w;canvas.height=h;
   const c=canvas.getContext('2d');c.fillStyle='#eee';c.fillText('Map unavailable',15,24);
  });
 }
const camera={account:-1,x:0,z:0,zoom:4},scaleSteps=[.5,1,2,3,4,6,8,12];
function centerMap(){
 const p=bot().pos;
 Object.assign(camera,{account:bot().name,hasPosition:!!p,x:p?.x??2900,z:p?.z??3420,level:p?.level??0,zoom:p?4:0,follow:true});
}
function mapHTML(big=false){
 const a=bot();
 return `<div class="mapbox ${big?'giant':''}" id="${big?'big':'mini'}Map"><div class="viewport" id="${big?'big':'mini'}View" tabindex="0" role="region" aria-label="Map of ${esc(a.loc)}. Use arrows to pan, plus or minus to zoom and Home to recenter."><div class="land"><canvas class="sheet"></canvas><div class="markers"></div></div></div>
 <div class="maptag">${ui('pin',13)}<b>${esc(a.loc)}</b><span>${!a.pos?'No position':a.loc.includes(a.pos.x+', '+a.pos.z)?'':[a.pos.x,a.pos.z].join(', ')}</span></div>
 <div class="mapkeys">${il('zoom:1','plus','Zoom in')+il('zoom:-1','minus','Zoom out')+il('center','center','Center on '+esc(a.name))+(big?'':il('fullmap','full','Expand map'))}</div></div>`
}
function worldBox(){return $('modal').open&&$('modal').classList.contains('mapdialog')?$('bigView'):$('miniView')}
function mapPaint(){
 if(!bot())return;
 if(camera.account!==bot().name||camera.follow&&bot().pos&&(camera.level!==bot().pos.level||!camera.hasPosition))centerMap();
 if(camera.follow&&bot().pos)Object.assign(camera,bot().pos);
 const v=worldBox();if(!v||!v.querySelector)return;
 const r=v.getBoundingClientRect();if(!r.width||!r.height)return;
 const scale=scaleSteps[camera.zoom],x=camera.x,z=camera.z;
 let html='';
 const canvas=v.querySelector('canvas');
 if(canvas)paintWorld(canvas,r.width,r.height,scale,x,z,camera.level);
 const markerOrder=order.filter(id=>id!==view.id).concat(view.id);
 for(const id of markerOrder){
  const p=accounts[id]?.pos;if(!p||(p.level??0)!==camera.level)continue;const {x:px,z:pz}=p,left=r.width/2+(px-x)*scale,top=r.height/2+(z-pz)*scale;
  if(left<0||top<0||left>r.width||top>r.height)continue;
  const sel=id===view.id;
  html+=btn('marker:'+id,'','pinpoint '+(sel?'pinFocus':''),`aria-label="${sel?'Recenter on':'Inspect'} ${esc(accounts[id].name)}" title="${esc(accounts[id].name)}" style="left:${left}px;top:${top}px;--pin:${sel?'#ffe193':colors[id%colors.length]}"`)
 }
 v.querySelector('.markers').innerHTML=html;
 const keys=v.parentElement.querySelectorAll('.mapkeys button');
 keys[0].disabled=camera.zoom===scaleSteps.length-1;keys[1].disabled=camera.zoom===0;
}
function panTo(x,z){camera.follow=false;camera.x=x;camera.z=z;mapPaint()}
function zoomMap(n){camera.zoom=Math.max(0,Math.min(scaleSteps.length-1,camera.zoom+n));mapPaint()}
function wideMap(){
 $('modal').classList.add('mapdialog');
 modal(esc(bot().name)+' · Fleet map',mapHTML(true)+`<div class="mapfoot"><small>Fleet positions · Drag to pan</small>${btn('overview','Show fleet')+btn('center','Recenter')}</div>`);
 mapPaint()
}
function mapClick(act,n){
 switch(act){
 case 'zoom':zoomMap(n);break;
 case 'overview':camera.zoom=worldBox().getBoundingClientRect().width>=695?1:0;panTo(2898,3364);break;
 case 'center':centerMap();mapPaint();break;
 case 'fullmap':wideMap();break;
 case 'marker':{
 const wide=$('modal').open;
 if(n!==view.id){const tab=bot().tab;accounts[n].tab=tab;choose(n,false);if(wide)$('modal').close()}
 centerMap();mapPaint();break}
 }
}

function bindMaps(){
 const m=$('modal');if(!m.addEventListener)return;
 m.addEventListener('close',()=>{m.classList.remove('mapdialog');mapPaint()});
 const observer=new ResizeObserver(()=>mapPaint());
 observer.observe($('inspector'));observer.observe(m);signal.addEventListener('abort',()=>observer.disconnect());
 root.addEventListener('keydown',e=>{
  if(!e.target.matches('.viewport'))return;
  const d=40/scaleSteps[camera.zoom], move=({ArrowLeft:[-d,0],ArrowRight:[d,0],ArrowUp:[0,d],ArrowDown:[0,-d]})[e.key];
  if(move)panTo(camera.x+move[0],camera.z+move[1]);
  else if(e.key==='Home')mapClick('center');
  else if(['+','=','-'].includes(e.key))zoomMap(e.key==='-'?-1:1);
  else return;e.preventDefault()
 });
 let drag;
 root.addEventListener('pointerdown',e=>{
  const el=e.target.closest('.viewport');if(!el||e.target.closest('button')||e.button!==0)return;
  el.setPointerCapture(e.pointerId);drag=[e.pointerId,e.clientX,e.clientY,camera.x,camera.z];el.classList.add('panning')
 });
 root.addEventListener('pointermove',e=>{
  if(!drag||drag[0]!==e.pointerId)return;
  const s=scaleSteps[camera.zoom];panTo(drag[3]-(e.clientX-drag[1])/s,drag[4]+(e.clientY-drag[2])/s)
 });
 root.addEventListener('lostpointercapture',e=>{if(drag&&e.pointerId===drag[0]){drag=null;e.target.classList.remove('panning')}});
 root.addEventListener('wheel',e=>{
  if(!e.target.closest('.viewport')||!e.deltaY||e.ctrlKey)return;
  e.preventDefault();zoomMap(e.deltaY<0?1:-1)
 },{passive:false});
}


 bindMaps();
 return {mapHTML,mapClick,mapPaint,camera};
}
