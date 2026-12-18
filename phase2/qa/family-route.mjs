import {page,close,errors} from './open.mjs'
import assert from 'node:assert/strict'
import {places} from '../routes.js'

try {
 await page.click('#person')
 // Advance the actual resident and door controllers at a fixed step. Inspect
 // in both directions so that each entrance is tested on the return trip.
 const stops=['中式厨房','儿童书桌','儿童房','共用客卫','客房','家庭影院','健身房']
 const route=stops.map(label=>places.findIndex(p=>p.name===label))
 const result=await page.evaluate(list=>{
  const {actor,doors,updateDoors}=tour
  const s=actor.state
  const log=[],samples=[]
  const portals=[
   ['DOOR.10','x',-6,'z',1.61,2.81],
   ['DOOR.11','z',-3.624,'x',-1.94,-.12],
   ['DOOR.02','z',-1.97,'x',-7.29,-6.15],
   ['DOOR.08','z',-.29,'x',7.04,8.32]
  ]
  for(const index of list){
   if(!actor.go(index)) throw Error('Destination unreachable '+index)
   let steps=0
   do {
    const prev={x:s.x,z:s.z}
    actor.tick(1/30)
    updateDoors(1/30)
    for(const [id,axis,line,across,start,end] of portals){
     if((prev[axis]-line)*(s[axis]-line)<0&&s[across]>start&&s[across]<end)
      samples.push([id,doors.get(id).userData.open])
    }
    if(++steps>1500)throw Error('Stuck at '+s.dest.name)
   } while(s.route.length)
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
 assert.equal(new Set(result.samples.map(([id])=>id)).size,4)
 for(const [id,open] of result.samples) assert(open>=.9,id+' only '+open+' open')
 assert.deepEqual(errors,[])
} finally {await close()}
