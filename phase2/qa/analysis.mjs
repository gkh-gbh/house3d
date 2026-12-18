import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {fromIndex, sunAt, daylight, daySeries, ventilation, heatLoss, transmission} from '../analysis-model.js'

const index = JSON.parse(await readFile(new URL('../public/index.json',import.meta.url),'utf8'))
const villa = fromIndex(index)
const near = (a,b,eps=1e-6) => assert(Math.abs(a-b)<eps, `${a} differs from ${b}`)
assert(villa.inlet>0 && villa.outlet>0 && villa.area>0)
assert(villa.obstacles.length>0)
assert.equal([...villa.modules.values()].reduce((a,b)=>a+b),villa.panes.length)
assert.equal(villa.facade.filter(p=>p.type==='Pane').length,8)
assert.equal(villa.facade.filter(p=>p.type==='Clerestory').length,8)
assert(villa.totalGlass > villa.area)
assert.throws(()=>fromIndex({groups:{}}),/未识别/)

const winter = {date:'2026-12-21', latitude:31.2, rotation:0, height:0, distance:20}
const noon = sunAt(winter,12)
near(noon.azimuth,180)
near(noon.altitude,90-31.2-23.44,0.2)
assert(sunAt(winter,8).x > 0)
assert(sunAt(winter,16).x < 0)
near(daylight(villa,winter,0).lit,0)
near(daylight(villa,{...winter,rotation:180},12).lit,0)
const unshaded = {...villa,obstacles:[]}
near(daylight(unshaded,winter,12,true).lit,villa.area)
near(daylight(unshaded,{...winter,height:50,distance:2},12,true).lit,0)
const shadowed = daylight(villa,winter,10,true)
assert(shadowed.fraction > 0 && shadowed.fraction < 1)
const mapArea = shadowed.faces.flatMap(x=>x.runs).reduce((sum,[,,w,h])=>sum+w*h,0)
near(mapArea,shadowed.lit)
const daily = daySeries(villa,winter)
const obstructed = daySeries(villa,{...winter,height:40,distance:10})
assert.equal(daily.values.length,96)
assert(obstructed.equivalent < daily.equivalent)
assert(daily.values.every((n,i)=>n>=0 && n<=1 && n>=obstructed.values[i]))

near(villa.passage,1.82*2.594)
const wind = {kitchenOpen:100,windowOpen:60,patioOpen:25,speed:1.5,pressure:0.35}
for(const key of Object.keys(wind)) {
  near(ventilation(villa,{...wind,[key]:0}).flow,0)
}
const v = ventilation(villa,wind)
assert(v.flow>0 && v.equivalent < Math.min(v.north,v.south))
near(ventilation(villa,{...wind,speed:3}).flow,2*v.flow)
near(heatLoss(50,{u:2,delta:15}).watts,1500)
near(heatLoss(villa.area,{u:2,delta:0}).watts,0)
near(transmission(villa.area,{reduction:35,gap:0}).effective,35)
near(transmission(1,{reduction:35,gap:10000}).effective,0)
assert(transmission(villa.area,{reduction:35,gap:100}).effective < 35)
console.log('Analysis checks passed', {
  panes:villa.facade.length,area_m2:villa.area,glazingTypes:villa.modules.size,
  unblockedHours:daily.equivalent,obstructedHours:obstructed.equivalent,
  flow_m3s:v.flow
})

const {tableShade}=await import('../analysis-model.js')
near(tableShade(villa,{x:0,y:1,z:0}),1)
near(tableShade(villa,{x:1,y:.1,z:0}),0)
assert.equal(tableShade(villa,{x:0,y:-1,z:0}),null)
const half=(villa.canopy.hi[0]+villa.canopy.lo[0])*.5
const sunX=(villa.canopy.hi[0]-half)/((villa.canopy.lo[1]+villa.canopy.hi[1])/2-villa.table.hi[1])
near(tableShade(villa,{x:sunX,y:1,z:0}),.5)
console.log('Reading table canopy projection passed')
const {sample}=await import('../floor-map.js')
for(let h=0;h<24;h++){
 const rooms=sample(h)
 assert.equal(rooms.reduce((s,r)=>s+r.activity,0),3*(h+1))
 assert.equal(rooms.reduce((s,r)=>s+r.crowd,0),3)
 assert(rooms.every(r=>[r.temp,r.rh,r.pm].every(Number.isFinite)))
}
console.log('Daily occupancy 72 person-hours passed')
