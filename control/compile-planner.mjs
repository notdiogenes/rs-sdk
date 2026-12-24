// Compile static navigation inputs once for this revision. No origin/destination pairs.
import * as rs from "../server/vendor/rsmod-pathfinder";
import { writeFileSync,readFileSync } from "node:fs";
import { allPortals,allTransports,areaPortals,genericLadders,withV3Cuts,toolkitPortalKey,teleportLeg } from "../sdk/navgrid/levels";
import { warmToolkitPlanner } from "../sdk/navgrid/planner-engine";
import { componentAt, entranceComponents,exitComponents,reachStats } from "../sdk/navgrid/reach";
import { collisionZones } from "../sdk/navgrid/collision-tables";
import { locForceApproach,locDims } from "../sdk/navgrid/locmeta";
import { TELEPORTS,STAFF_RUNES } from "../sdk/navgrid/teleports";
import objects from "../sdk/navgrid/obj-tables.json";
const dir=Bun.argv[3]+"/";
const Z=collisionZones();
function flags(x,z,l) {
  if (!rs.isZoneAllocated(x,z,l)) return 0xffffffff;
  if (!rs.isFlagged(x,z,l,0xffffffff)) return 0;
  let mask=0;
  for(let i=0;i<32;i++) if(rs.isFlagged(x,z,l,1<<i)) mask|=1<<i;
  return mask>>>0;
}
function scan(fn){
  let n=0;
  for(let i=0;i<Z.length;i+=3){
    const [l,x,z]=[Z[i],Z[i+1],Z[i+2]];
    for(let a=0;a<8;a++)for(let b=0;b<8;b++)fn(n++,x+a,z+b,l);
  }
}
if (Bun.argv[2]==="base"){
  const { initPathfinding }=await import("../sdk/pathfinding");
  initPathfinding();
  const f=new Uint32Array(Z.length/3*64);
  scan((i,x,z,l)=>{f[i]=flags(x,z,l)});
  writeFileSync(dir+"base",f);
  process.exit(0);
}
warmToolkitPlanner();
withV3Cuts(()=>{
 const base=new Uint32Array(readFileSync(dir+"base").buffer);
 const mask=[], fill=[], sight=[]; const comp=new Uint16Array(Z.length/3*64);
 scan((i,x,z,l)=>{
  const f=flags(x,z,l);
  if(f!==base[i]) mask.push([l,x,z,base[i],f]);
  // The native walking snapshot predates projectile clipping. Retain the
  // final v3 flags for projectile-blocking tiles even if base and v3 agree.
  if(f!==0xffffffff && (f & 0x3fe00)) sight.push([l,x,z,f]);
  const v=componentAt(l,x,z);
  if(v>65535)throw Error("component overflow");
  comp[i]=v;
 });
 for(let x=2304;x<=3392;x+=8) for(let z=2944;z<=3584;z+=8)
  if(!rs.isZoneAllocated(x,z,0)) fill.push([x,z]);
 const portals=[...allPortals(),...genericLadders(),...areaPortals()];
 const edges=[...portals,...allTransports()].map((p,i)=>({
  p, key:toolkitPortalKey(p), input:entranceComponents(p), output:exitComponents(p.dest),
  dims:locDims(p.locId),force:locForceApproach(p.locId),transport:i>=portals.length
 }));
 const teles=TELEPORTS.map(t=>({t,leg:teleportLeg(t)}));
 writeFileSync(dir+"components.gz", Bun.gzipSync(new Uint8Array(comp.buffer)));
 writeFileSync(dir+"zones.gz",Bun.gzipSync(new Uint8Array(Z.buffer)));
 writeFileSync(dir+"graph.gz",Bun.gzipSync(new TextEncoder().encode(JSON.stringify({edges,teles,mask,fill,sight,objects,staff:Object.fromEntries(STAFF_RUNES)}))));
 console.log(reachStats(), {edges:edges.length,mask:mask.length,fill:fill.length,teles:teles.length});
});
