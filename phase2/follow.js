import * as T from 'three'
import {bed} from './bed.js'
import {places} from './routes.js'
const V=(...a)=>new T.Vector3(...a)
export function follow(actor,colliders,camera,keys,ui,doors){
 const s=actor.state,head=actor.head
 let portrait=false,azimuth=0,elevation=0,range=.94
 function closeup(on){
  portrait=on;azimuth=.26;elevation=.06;range=.94;reset=true
  if(on&&s.route.length)actor.stop()
 }
 const solids=colliders.filter(o=>o.mat!=='glass').map(o=>new T.Box3(o.lo,o.hi).clone().expandByScalar(.115))
 // The pedestrian can pass through a doorway, but the follow camera must
 // stay on the resident's side of the rotating opaque leaf. Index in hinge
 // coordinates so a partly open door does not block the whole opening.
 const panels=[]
 for(const door of doors.values()){
  const box=new T.Box3()
  for(const mesh of door.children)for(const p of mesh.userData.parts){
   if(/^(Pivot|Veneer|Pull)\b/.test(p.name))box.expandByPoint(p.lo).expandByPoint(p.hi)
  }
  if(!box.isEmpty()){
   box.translate(door.userData.closed.clone().negate()).expandByScalar(.09)
   panels.push({door,box,inverse:new T.Matrix4(),local:new T.Ray()})
  }
 }
 const ray=new T.Ray(),hit=V(),focus=V(),ahead=V()
 let angle=0,pitch=.23,radius=3.32,manual=false,reset=true,offset=0
 function enter(){
  closeup(false);if(!actor.man.visible&&!s.h&&s.x===1.79)s.angle=-1.079
  actor.set(true);manual=false;angle=s.angle;offset=0;reset=true;pitch=.23;radius=3.32
 }
 function aim(dx,dy){
  if(portrait){azimuth-=dx*.005;elevation=T.MathUtils.clamp(elevation+dy*.004,-.14,.54);return}
  angle-=dx*.005;pitch=T.MathUtils.clamp(pitch+dy*.004,-.12,1.12);manual=true;offset=0}
 function go(i){if(actor.go(i)){closeup(false);manual=false;offset=0}}
 function update(dt){
  const pressed=(a,b)=>Number(keys.has(a)||keys.has(b))
  const x=pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft'),z=pressed('KeyS','ArrowDown')-pressed('KeyW','ArrowUp')
  let input=null
  if(x||z){
   if(portrait)closeup(false)
   manual=true;angle+=offset;offset=0
   input={x:x*Math.cos(angle)+z*Math.sin(angle),z:z*Math.cos(angle)-x*Math.sin(angle),fast:keys.has('ShiftLeft')||keys.has('ShiftRight')||s.fast}
  }
  actor.tick(dt,input)
  if(!manual){
   let desired=s.angle+(s.route.length?Math.PI:0)
   if(s.dest?.seat&&!s.route.length)desired=s.angle-.75
   if(s.dest===places[6]&&!s.route.length)desired=Math.PI+.16
   if(!s.route.length&&s.dest===places[5])desired=Math.PI-.25
   if(!s.route.length&&!s.dest&&s.x===1.79)desired=-1.079
   angle+=Math.atan2(Math.sin(desired-angle),Math.cos(desired-angle))*(1-Math.exp(-dt*4.1))
  }
  const pos=actor.man.position
  focus.set(pos.x,s.h+.911-s.sit*.207,pos.z)
  if(portrait){head.getWorldPosition(focus);focus.y-=.064}
  const resting=T.MathUtils.smoothstep(s.rest,.03,.61)
  if(resting)focus.lerp(V(11.34,4.84,2.13),resting)
  const nearBed=s.h>3.7&&s.dest===bed&&Math.hypot(s.x-bed.p[0],s.z-bed.p[1])<1.18
  if(!manual&&!portrait&&(s.rest>0||nearBed)){
   const shift=T.MathUtils.smoothstep(s.rest,.24,.68)
   camera.position.lerp(V(9.58,6.52,.31),1-Math.exp(-dt*6.6))
   camera.fov=T.MathUtils.damp(camera.fov,58-18*shift,8,dt)
   camera.updateProjectionMatrix();camera.lookAt(focus);reset=false
   ui(s,portrait);return
  }
  const viewPitch=portrait?elevation:!manual&&s.status==='下楼'?.61:!manual&&s.status==='上楼'?.1:pitch
  for(const {door,inverse,local} of panels){
   door.updateMatrix()
   inverse.copy(door.matrix).invert()
   local.origin.copy(focus).applyMatrix4(inverse)
  }
  function free(r){
   ahead.set(Math.sin(r)*Math.cos(viewPitch),Math.sin(viewPitch),Math.cos(r)*Math.cos(viewPitch))
   ray.set(focus,ahead)
   let dist=portrait?range:radius
   for(const box of solids){
    if(box.containsPoint(focus))continue
    if(ray.intersectBox(box,hit))dist=Math.min(dist,hit.distanceTo(focus))
   }
   for(const {box,inverse,local} of panels){
    if(box.distanceToPoint(local.origin)>dist||box.containsPoint(local.origin))continue
    local.direction.copy(ahead).transformDirection(inverse)
    if(local.intersectBox(box,hit))dist=Math.min(dist,hit.distanceTo(local.origin))
   }
   if(ahead.y>.01)dist=Math.min(dist,((s.h<.1?3.239:7.022)-focus.y)/ahead.y)
   return Math.max(.43,dist-.046)
  }
  if(!manual&&!portrait){
   let best=free(angle+offset)-.4*Math.abs(offset),delta=offset
   for(const side of [0,.65,-.65,1.25,-1.25,1.85,-1.85,2.45,-2.45,3.14]){
    const weight=free(angle+side)-.4*Math.abs(side)
    if(weight>best+.28){delta=side;best=weight}
   }
   offset=delta
  }
  let len=free(portrait?s.angle+azimuth:angle+offset)
  if(s.status==='下楼'&&!manual)len=Math.min(len,2.67)
  camera.position.copy(focus).addScaledVector(ahead,len)
  camera.fov=T.MathUtils.damp(camera.fov,portrait?T.MathUtils.clamp(39*range/len,34,86):Math.max(52,Math.min(91,122/len)),reset?999:9,dt||.02)
  camera.updateProjectionMatrix();camera.lookAt(focus);reset=false
  ui(s,portrait)
 }
 return {enter,go,update,aim,closeup,get portrait(){return portrait},zoom(d){
  if(portrait)range=T.MathUtils.clamp(range+.11*d,.86,1.75)
  else radius=T.MathUtils.clamp(radius+.36*d,1.3,5.1)
 }}
}
