import {page,close,errors} from './open.mjs'
import assert from 'node:assert/strict'
import {places} from '../routes.js'

try {
 await page.click('#person')
 // Advance the actual resident and door controllers at a fixed step. Inspect
 // in both directions so that each entrance is tested on the return trip.
 const stops=['中式厨房','儿童书桌','共用客卫','儿童房','共用客卫','客房','家庭影院','健身房']
 const route=stops.map(label=>places.findIndex(p=>p.name===label))
 const result=await page.evaluate(list=>{
  const {actor,doors,updateDoors}=tour
  const s=actor.state
  const log=[],samples=[]
  const portals=[
   ['DOOR.10','x',-6,'z',2.97,4.17],
   ['DOOR.12','z',.96,'x',-8.48,-7.24],
   ['DOOR.01','x',-8.66,'z',-.35,.77],
   ['DOOR.11','z',-3.624,'x',-1.94,-.12],
   ['DOOR.02','z',-1.97,'x',-7.29,-6.15],
   ['DOOR.08','z',-.29,'x',7.04,8.32]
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
    if(night&&(s.x> -6.1||doors.get('DOOR.01').userData.open>0))
     throw Error('Night walk entered the dining area or opened the guest bedroom')
    for(const [id,axis,line,across,start,end] of portals){
     if((prev[axis]-line)*(s[axis]-line)<0&&s[across]>start&&s[across]<end)
      samples.push([id,doors.get(id).userData.open])
    }
    if(++steps>1500)throw Error('Stuck at '+s.dest.name)
   } while(s.route.length)
   if(night&&samples.slice(first).map(([id])=>id).join()!=='DOOR.12,DOOR.02')
    throw Error('Night route did not cross the shared lobby')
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
 assert.equal(new Set(result.samples.map(([id])=>id)).size,6)
 for(const [id,open] of result.samples) assert(open>=.9,id+' only '+open+' open')
 // A panel can sweep across a running resident before they cross its sill.
 // Transform the person's centre into each moving part's closed coordinates.
 const gaps=await page.evaluate(wc=>{
  const {actor,doors,items,updateDoors}=tour
  const s=actor.state, parts=items.filter(p=>doors.get(p.id)?.userData.portal)
  const checks=[]
  for(const [x,z] of [[-10.08,2.16],[-8.12,5.48]])for(const fast of [false,true]){
   Object.assign(s,{x,z,h:0,fast,angle:Math.PI})
   if(!actor.go(wc))throw Error('No night route')
   let gap=Infinity,steps=0
   while(s.route.length){
    actor.tick(1/60)
    updateDoors(1/60)
    if(++steps>900||doors.get('DOOR.01').userData.open)throw Error('Blocked route or guest room opened')
    for(const {id,lo,hi} of parts){
     const d=doors.get(id), o=d.position, dx=s.x-o.x, dz=s.z-o.z
     const c=Math.cos(d.rotation.y),sin=Math.sin(d.rotation.y)
     const X=o.x+dx*c-dz*sin,Z=o.z+dx*sin+dz*c
     gap=Math.min(gap,Math.hypot(Math.max(0,lo.x-X,X-hi.x),Math.max(0,lo.z-Z,Z-hi.z)))
    }
   }
   checks.push(gap)
  }
  return checks
 },places.findIndex(p=>p.name==='共用客卫'))
 console.log('Night route centre to swinging parts (m)',gaps)
 for(const gap of gaps)assert(Number.isFinite(gap)&&gap>=.235)
 assert.deepEqual(errors,[])
} finally {await close()}
