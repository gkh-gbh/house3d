import {page,errors,close,snap} from './open.mjs'
import {Box3,Ray,Vector3} from 'three'
import {bed} from '../bed.js'
import {places} from '../routes.js'
import {air,grid} from '../simulation.js'
import assert from 'node:assert/strict'
try {
 for(const hour of [6,8,12,17,18,20]) for(const stored of [0,4,9.99,10]) for(const cloud of [0,.52,1]) for(const load of [.5,2.5,6]){
  const state={hour,stored,cloud,load}
  const {solar,battery,utility}=grid(state,1)
  assert(Math.abs(solar+utility-load-battery)<1e-6)
  assert(Math.abs(battery)<=2.5 && state.stored<=10 && state.stored>=0)
  assert(Math.abs((state.stored-stored)*30-battery)<1e-6)
 }
 const closed={hour:14,window:0,fan:false,temp:29.8,pm:48,rh:66,crowd:3},vented={...closed,window:.6,fan:true}
 assert(air(closed,60)<air(vented,60))
 assert(vented.pm<closed.pm&&vented.temp<closed.temp&&vented.rh<closed.rh)
 console.log('216 power balances and ventilation passed')
 for (const k of ['safe','comfort','green','smart']){
  await page.evaluate(k=>location.hash=k,k)
  await page.waitForFunction(k=>tour.lab.tab===k,k)
  await page.waitForTimeout(600)
  if(k==='green')await snap('green')
  const fps=await page.evaluate(async()=>{
   const raf=()=>new Promise(resolve=>requestAnimationFrame(resolve))
   const start=await raf()
   for(let i=0;i<59;i++)await raf()
   return Math.round(60000/((await raf())-start))
  })
  console.log(k,fps,'FPS')
 }
 for (const [index,id,name] of [[0,2,'home'],[2,4,'bedroom'],[3,3,'movie'],[1,8,'exit']]){
  const a=await page.evaluate(index=>{
   if(index)document.querySelector('[data-do=routine'+index+']').click()
   const {lab,actor}=tour,a=actor.state,status=new Set()
   for(let i=0;i<1450;i++){
    const lastHeight=a.h
    lab.update(1/30);tour.updateDoors(1/30);status.add(a.status)
    if(Math.abs(a.h-lastHeight)>.22)throw Error('height discontinuity')
    if(index===2?a.rest===1:!a.route.length&&(a.sit>=.999||(!a.dest?.seat&&a.status==='待机')))break
   }
   return {x:a.x,z:a.z,h:a.h,sit:a.sit,dest:a.dest?.name,stages:[...status]}
  },index)
  console.log(name,a)
  const d=index===2?bed:places[id]
  assert.equal(a.dest,d.name)
  assert(Math.hypot(d.p[0]-a.x,d.p[1]-a.z)<.04)
  assert.equal(a.h,d.f*3.8)
  if(d.seat)assert(a.sit>.99)
  if(index===2)assert(a.stages.includes('上楼')&&a.stages.includes('已躺下'))
  if(index===3)assert(a.stages.includes('起床'))
  if(index===3)assert(a.stages.includes('下楼'))
  await page.waitForTimeout(900);await snap('arrive-'+name)
  if(index===1)assert.deepEqual(await page.evaluate(()=>['DOOR.05','DOOR.06'].map(id=>tour.doors.get(id).userData.open)),[0,0])
 }
 await page.click('[data-do=device4]'); await page.click('[data-do=fan]');await snap('supply')
 await page.click('#person')
 const pos=await page.evaluate(()=>[tour.actor.state.x,tour.actor.state.z])
 assert.deepEqual(pos,[1.79,2.91])
 // From the entrance, changing to movie mode used to put the camera
 // behind the open gym door. Test the entire segment to the resident,
 // both at the threshold and when the door swings shut behind them.
 const trace=await page.evaluate(()=>{
  const {doors,actor,lab,camera,items}=tour
  document.querySelector('#lab').click()
  document.querySelector('[data-tab="smart"]').click()
  document.querySelector('[data-do="routine3"]').click()
  const leaf=items.find(o=>o.id==='DOOR.08'&&o.name.startsWith('Pivot'))
  const door=doors.get(leaf.id),frames=[]
  for(let i=0;i<330;i++){
   lab.update(1/30);tour.updateDoors(1/30);door.updateMatrixWorld()
   const local=p=>door.worldToLocal(p).add(door.userData.closed).toArray()
   const target=actor.man.position.clone()
   target.y=actor.state.h+.911-actor.state.sit*.207
   frames.push([local(camera.position.clone()),local(target)])
  }
  return {frames,lo:leaf.lo.toArray(),hi:leaf.hi.toArray(),seated:actor.state.sit}
 })
 assert(trace.seated>.99)
 const panel=new Box3(new Vector3(...trace.lo),new Vector3(...trace.hi))
 for(const [i,[p,q]] of trace.frames.entries()){
  const a=new Vector3(...p),b=new Vector3(...q)
  assert(panel.distanceToPoint(b)>.2,'D08 hit the resident at frame '+i)
  const hit=new Ray(a,b.clone().sub(a).normalize()).intersectBox(panel,new Vector3())
  assert(!hit||hit.distanceTo(a)>b.distanceTo(a),'D08 blocked the resident at frame '+i)
 }
 console.log('cinema follow camera PASS',trace.frames.length)
 assert.deepEqual(errors,[])
}finally{await close()}
