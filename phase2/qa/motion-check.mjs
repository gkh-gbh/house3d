// Run from phase2 after each export. Axis-aligned door panels stay parallel
// to their closed pose. For the rotating sash, test in its own local frame.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three'
import {suiteCentre,artworkCentre,curtainStretch,slideOffset,maxWindowAngle,ventAngle,breezePath,breezeStage,doorSign} from '../motion.js'

const meta=JSON.parse(fs.readFileSync('public/index.json','utf8'))
const V=(...p)=>new T.Vector3(...p)
const parts=Object.values(meta.groups).flat().map(([,name,,,id,a,b])=>({
 name,id:name==='Glazing.038'?'SUITE.SLIDE':id,box:new T.Box3(V(...a),V(...b))
}))
const byId=id=>parts.filter(p=>p.id===id)

// Separating-axis test for upright rotated prisms. Check the hinge stile,
// door panel, veneers and fittings together, including the parented lock.
const swingAngle=new Map()
for(const n of [1,2,3,4,5,6,7,8,10,12]){
 const id='DOOR.'+String(n).padStart(2,'0')
 assert.ok(byId(id).some(p=>p.name.startsWith('Pivot')),id+' missing')
 swingAngle.set(id,doorSign(id)*Math.PI*.495)
}
const prisms=parts.map(({name,id,box})=>{
 const owner=meta.devices[id]?.parent||id
 const [x,y,z]=box.getCenter(V()).toArray()
 const [w,h,d]=box.getSize(V()).multiplyScalar(.5).toArray()
 return {name,owner,x,y,z,w,h,d,a:0}
})
function swing(p,t){
 const [X,Y]=meta.devices[p.owner].position
 const a=t*swingAngle.get(p.owner),c=Math.cos(a),s=Math.sin(a)
 return {...p,a,x:X+c*(p.x-X)+s*(p.z+Y),z:-Y+c*(p.z+Y)-s*(p.x-X)}
}
function overlap(p,q){
 const dx=p.x-q.x,dz=p.z-q.z
 const C=Math.abs(Math.cos(p.a-q.a)),S=Math.abs(Math.sin(p.a-q.a))
 // Project both horizontal rectangles onto each of their two local axes.
 function project(u,v){
  const c=Math.cos(u.a),s=Math.sin(u.a)
  return Math.min(u.w+C*v.w+S*v.d-Math.abs(dx*c-dz*s),
                  u.d+C*v.d+S*v.w-Math.abs(dx*s+dz*c))
 }
 return Math.min(project(p,q),project(q,p),p.h+q.h-Math.abs(p.y-q.y))
}
const swingParts=prisms.filter(p=>swingAngle.has(p.owner))
const conflicts=new Map()
function checkPrisms(p,q,percent){
 const depth=overlap(p,q)
 if(depth<=.0001)return
 const key=p.owner+' '+p.name+' × '+q.name
 if(depth>(conflicts.get(key)?.depth||0))conflicts.set(key,{depth,percent})
}
for(const p of swingParts){
 const [X,Y]=meta.devices[p.owner].position
 const reach=Math.hypot(p.x-X,p.z+Y)+Math.hypot(p.w,p.d)
 const nearby=prisms.filter(q=>q.owner!==p.owner&&p.h+q.h>Math.abs(p.y-q.y)
  &&Math.hypot(X-q.x,Y+q.z)<=reach+Math.hypot(q.w,q.d))
 for(let i=0;i<=100;i++){
  const moving=swing(p,i/100)
  for(const q of nearby)checkPrisms(moving,q,i)
 }
}
// Both halves can be operated independently. Include asynchronous starts,
// stops and reversals by testing every pair of sampled opening angles.
for(const [left,right] of [['DOOR.03','DOOR.04'],['DOOR.05','DOOR.06']]){
 const poses=id=>{
  const leaves=swingParts.filter(p=>p.owner===id)
  return Array.from({length:101},(_,i)=>leaves.map(p=>swing(p,i/100)))
 }
 const l=poses(left),r=poses(right)
 for(let i=0;i<=100;i++)for(let j=0;j<=100;j++){
  const state=i+'% / '+j
  for(const p of l[i])for(const q of r[j])checkPrisms(p,q,state)
 }
}
assert.equal(conflicts.size,0,[...conflicts].map(([key,{depth,percent}])=>
 key+' at '+percent+'%, prism overlap '+(depth*1000).toFixed(1)+' mm').join('\n'))
const at=(p,t)=>{
 const [dx,dz]=slideOffset(p.id,t)
 return p.box.clone().translate(V(dx,0,dz))
}
const frames=[-1,1].map(d=>({
 name:'artwork',box:new T.Box3().setFromCenterAndSize(V(artworkCentre+.345*d,5.44,-.128),V(.646,1.028,.064))
}))
const solid=parts.filter(p=>/^(Jamb|Wall|Mullion|Pane|Glazing|Kitchen frame|Kitchen glass|Kitchen track|Kitchen lintel|Glass keypad)(\.|$)/.test(p.name))
const separation=(a,b)=>Math.hypot(...['x','y','z'].map(k=>Math.max(0,a.min[k]-b.max[k],b.min[k]-a.max[k])))
const patio=['COMFORT.PATIO.W','COMFORT.PATIO.E']
for(const id of ['DOOR.09','DOOR.11','DOOR.13','SUITE.SLIDE',...patio]){
 const moving=byId(id)
 assert.ok(moving.length,id+' missing')
 // D11 moves in a straight line. Include every part near the swept leaf,
 // including the new cabinets, pulls, counter and loose items on top.
 const sweep=new T.Box3()
 for(const p of moving)sweep.union(at(p,0)).union(at(p,1))
 sweep.expandByScalar(.1)
 const fixed=(id==='DOOR.11'||id==='DOOR.13')?parts.filter(q=>q.id!==id&&sweep.intersectsBox(q.box))
  :solid.filter(q=>q.id!==id&&!patio.includes(q.id)).concat(frames)
 const counters=fixed.filter(q=>/^Counter(\.|$)/.test(q.name))
 let gap=Infinity
 for(const p of moving){
  for(let i=0;i<=100;i++){
   const box=at(p,i/100)
   for(const q of counters)gap=Math.min(gap,separation(box,q.box))
   box.expandByScalar(-.0001) // ignore face contact at the stop
   const hit=fixed.find(q=>box.intersectsBox(q.box))
   assert.ok(!hit, p.name+' × '+hit?.name+' at '+i+'%')
  }
 }
 if(id==='DOOR.11'){
  assert.ok(Number.isFinite(gap)&&gap>=.0299,'D11 counter clearance '+gap+' m')
  console.log('D11 to worktop, including pulls: '+(gap*1000).toFixed(1)+' mm minimum.')
 }
}
// Top-hung west window. Transform each stile, rail, pane and pull around
// the live Z hinge. Bounds of rotated parts give a conservative clearance.
{
 const id='CHILD.VENT',sash=byId(id)
 assert.equal(ventAngle,-.19)
 assert.equal(sash.length,6,id+' incomplete')
 const [x,north,h]=meta.devices[id].position,hinge=V(x,h,-north)
 const reach=Math.max(...sash.map(p=>p.box.getCenter(V()).distanceTo(hinge)+p.box.getSize(V()).length()/2))
 const fixed=parts.filter(q=>q.id!==id&&q.box.distanceToPoint(hinge)<=reach+.1)
 const lower=sash.filter(p=>p.name.startsWith('Vent rail')).sort((a,b)=>a.box.min.y-b.box.min.y)[0]
 let gap=Infinity
 for(let i=0;i<=100;i++){
  const rotation=new T.Matrix4().makeRotationZ(ventAngle*i/100)
  for(const p of sash){
   const box=p.box.clone().translate(hinge.clone().negate()).applyMatrix4(rotation).translate(hinge)
   if(p===lower&&i===100)assert.ok(box.max.x<p.box.max.x-.29,'West window must swing outward')
   for(const q of fixed){
    const d=separation(box,q.box)
    assert.ok(d>0,p.name+' × '+q.name+' at '+i+'%')
    gap=Math.min(gap,d)
   }
  }
 }
 assert.ok(lower&&Number.isFinite(gap))
 console.log('CHILD.VENT outward sweep (101 positions): '+(gap*1000).toFixed(1)+' mm minimum box clearance.')
}
for(const side of ['L','R']){
 const id='SMART.CURTAIN.'+side, anchor=meta.devices[id].position[0]
 const hooks=byId(id).filter(p=>p.name.startsWith('Hook'))
 const folds=byId(id).filter(p=>p.name.startsWith('Linen fold'))
 assert.equal(hooks.length,16)
 assert.equal(folds.length,16)
 const reach=Math.max(...folds.flatMap(p=>[p.box.min.x,p.box.max.x]).map(x=>Math.abs(x-anchor)))
 for(let i=0;i<=100;i++){
  const stretch=curtainStretch(anchor,reach,i/100)
  for(const {box} of hooks){
   const offset=Math.abs(box.getCenter(V()).x-anchor)*stretch
   const width=box.getSize(V()).x
   assert.ok(Math.abs(width-.024)<.0001)
   assert.ok(offset+width/2<Math.abs(anchor-suiteCentre))
  }
  assert.ok(reach*stretch<Math.abs(anchor-suiteCentre))
 }
}
const axis=V(1,0,0)
const paths=Array.from({length:6},(_,stage)=>Array.from({length:4},(_,i)=>{
 const curve=new T.CatmullRomCurve3(breezePath(i,stage).map(p=>V(...p)),false,'catmullrom',.22)
 return curve.getSpacedPoints(130)
}))
const ray=new T.Ray()
function check(pts,panels,tag){
 for(const p of panels){
  const b=p.box.clone().expandByScalar(.04) // tube r14 mm, arrowhead r37.8 mm
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],end=pts[i]
   ray.set(a,end.clone().sub(a).normalize())
   const hit=ray.intersectBox(b,V())
   assert.ok(!hit||hit.distanceTo(a)>a.distanceTo(end),tag+' × '+p.name)
  }
 }
}
const frame=parts.filter(p=>/^(Wall|Jamb|Mullion|Rail)(\.|$)/.test(p.name)
 &&p.box.max.y>1&&p.box.min.y<2.8&&p.box.min.z<-5.75&&p.box.max.x>-4.7&&p.box.min.x<-1.35)
for(const set of paths)for(const pts of set) {
 check(pts,frame,'inlet')
 check(pts,[...parts.filter(p=>/^Kitchen (frame|glass|track|lintel)|^Extractor/.test(p.name)),
  ...byId('DOOR.11').map(p=>({name:p.name,box:at(p,1)}))],'hot kitchen')
}
for(let i=0;i<=100;i++){
 const angle=maxWindowAngle*i/100
 const stage=breezeStage(angle,1)
 for(const side of ['L','R']){
  const id='COMFORT.WINDOW.'+side,[x,y,z]=meta.devices[id].position
  const centre=V(x,z,-y)
  for(const pts of paths[stage]){
   const local=pts.map(p=>p.clone().sub(centre).applyAxisAngle(axis,-angle).add(centre))
   check(local,byId(id),'inlet at '+i+'%')
  }
 }
 const leaves=patio.flatMap(byId).map(p=>({name:p.name,box:at(p,i/100)}))
 for(const pts of paths[breezeStage(maxWindowAngle,i/100)])check(pts,leaves,'outlet at '+i+'%')
}
console.log('D01–08/10/12 swing SAT, slide travel, curtain seam and ventilation paths passed (101 positions).')
