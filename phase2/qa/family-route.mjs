import {page,close,errors} from './open.mjs'
import assert from 'node:assert/strict'
import {places} from '../routes.js'

try {
 await page.click('#person')
 // Advance the actual resident and door controllers at a fixed step. Inspect
 // in both directions so that each entrance is tested on the return trip.
 const stops=['中式厨房','儿童书桌','共用客卫','儿童房','共用客卫','客房','家庭影院','健身房','家庭书房','空中花园']
 const route=stops.map(label=>places.findIndex(p=>p.name===label))
 const result=await page.evaluate(list=>{
  const {actor,doors,updateDoors}=tour
  const s=actor.state
  const log=[],samples=[]
  const portals=[
   ['DOOR.10','z',4.34,'x',-8.35,-7.13],
   ['DOOR.12','x',-8.66,'z',1.14,2.34],
   ['DOOR.01','x',-8.66,'z',-.35,.77],
   ['DOOR.11','z',-2.264,'x',-1.94,-.12],
   ['DOOR.02','z',-1.97,'x',-7.29,-6.15],
   ['DOOR.08','z',-.29,'x',7.04,8.32],
   ['DOOR.13','z',1.131,'x',-8.298,-6.852]
  ]
  for(const index of list){
   const from=s.dest?.name
   if(!actor.go(index)) throw Error('Destination unreachable '+index)
   const night=from?.startsWith('儿童')&&s.dest.name==='共用客卫'
   const first=samples.length
   let steps=0
   do {
    const prev={x:s.x,z:s.z}
    actor.tick(1/30)
    updateDoors(1/30)
    if(s.dest.name==='家庭书房'&&from==='健身房'&&s.h>3.7&&(s.z>0||doors.get('DOOR.13').userData.open>0))
     throw Error('The indoor trip to the study must not use the terrace')
    if(night&&(s.x> -6.1||doors.get('DOOR.01').userData.open>0))
     throw Error('Night walk detoured by the dining table or opened the guest bedroom')
    for(const [id,axis,line,across,start,end] of portals){
     // The garden door is directly above the night route to the bathroom.
     if(Math.abs(s.h-doors.get(id).position.y)>.3)continue
     if((prev[axis]<line)===(s[axis]<line))continue
     const t=(line-prev[axis])/(s[axis]-prev[axis])
     const at=prev[across]+t*(s[across]-prev[across])
     if(at>start&&at<end)samples.push([id,doors.get(id).userData.open])
    }
    if(++steps>1500)throw Error('Stuck at '+s.dest.name)
   } while(s.route.length)
   // Each zone uses its nearer exit, including the return from the bathroom.
   const child=night?from:from==='共用客卫'&&s.dest.name.startsWith('儿童')?s.dest.name:null
   if(child){
    const expected=[child==='儿童书桌'?'DOOR.10':'DOOR.12','DOOR.02']
    if(!night)expected.reverse()
    const crossed=samples.slice(first).map(([id])=>id)
    if(crossed.join()!==expected.join())throw Error(from+' → '+s.dest.name+' crossed '+crossed.join())
   }
   log.push([s.dest.name,s.x,s.z])
  }
  return {log,samples}
 },route.concat(route.slice(0,-1).reverse()))
 console.log(result)
 for(const [i,[name,x,z]] of result.log.entries()){
  const goal=places[i<route.length?route[i]:route[2*route.length-i-2]]
  assert.equal(name,goal.name)
  assert(Math.hypot(goal.p[0]-x,goal.p[1]-z)<.01,name)
 }
 assert.equal(new Set(result.samples.map(([id])=>id)).size,7)
 for(const [id,open] of result.samples) assert(open>=.9,id+' only '+open+' open')
 // A panel can sweep across a running resident before they cross its sill.
 // Transform the person's centre into each moving part's closed coordinates.
 const {night,study}=await page.evaluate(({wc,desk,reading,garden,suite})=>{
  const {actor,doors,items,updateDoors}=tour,s=actor.state
  const lobby=items.filter(p=>doors.get(p.id)?.userData.portal)
  const entry=items.filter(p=>['DOOR.03','DOOR.04','DOOR.13'].includes(p.id))
  function trip(dest,parts){
   if(!actor.go(dest))throw Error('No route to '+dest)
   let gap=Infinity,steps=0
   while(s.route.length){
    actor.tick(1/60)
    updateDoors(1/60)
    if(++steps>1500)throw Error('Blocked route to '+s.dest.name)
    if(dest===wc&&doors.get('DOOR.01').userData.open)throw Error('Guest room opened')
    for(const {id,lo,hi} of parts){
     const d=doors.get(id),o=d.userData.closed,dx=s.x-d.position.x,dz=s.z-d.position.z
     const c=Math.cos(d.rotation.y),sin=Math.sin(d.rotation.y)
     const X=o.x+dx*c-dz*sin,Z=o.z+dx*sin+dz*c
     gap=Math.min(gap,Math.hypot(Math.max(0,lo.x-X,X-hi.x),Math.max(0,lo.z-Z,Z-hi.z)))
    }
   }
   return gap
  }
  const night=[],study=[]
  for(const [x,z] of [[-10.08,2.16],desk])for(const fast of [false,true]){
   Object.assign(s,{x,z,h:0,fast,angle:Math.PI})
   night.push(trip(wc,lobby))
  }
  for(const fast of [false,true]){
   Object.assign(s,{x:.7,z:-4.18,h:3.8,fast,angle:-Math.PI/2})
   for(const dest of [reading,garden,reading,suite])study.push(trip(dest,entry))
  }
  return {night,study}
 },{
  wc:places.findIndex(p=>p.name==='共用客卫'),desk:places.find(p=>p.name==='儿童书桌').p,
  reading:places.findIndex(p=>p.name==='家庭书房'),garden:places.findIndex(p=>p.name==='空中花园'),
  suite:places.findIndex(p=>p.name==='主人套房')
 })
 console.log('Route centre to moving doors (m)',{night,study})
 for(const gap of [...night,...study])assert(Number.isFinite(gap)&&gap>=.235,'Door clearance '+gap)
 assert.deepEqual(errors,[])
} finally {await close()}
