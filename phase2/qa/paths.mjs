import {solid,plan,places,landings,walkingHeight} from '../routes.js'
import fs from 'node:fs'
const parts=Object.values(JSON.parse(fs.readFileSync('public/index.json')).groups).flat().map(([_,name,col,mat,id,[x,y,z],[a,b,c]])=>({name,mat,id,lo:{x,y,z},hi:{x:a,y:b,z:c},slider:name==='Glazing.038'})).filter(solid)
const nav=plan(parts)
for(const d of places){
 const v=nav.find(1.79,2.91,0,d)
 console.log(d.name,v?.length,nav.grids[d.f].valid(...d.p))
 if(!v)for(const {name,lo,hi} of parts)if(hi.y>3.8*d.f+.29&&lo.y<3.8*d.f+1.72&&lo.x-.3<d.p[0]&&hi.x+.3>d.p[0]&&lo.z-.3<d.p[1]&&hi.z+.3>d.p[1])console.log(name,lo,hi)
}
console.log(nav.find(1.79,2.91,0,places[6]))
import assert from 'node:assert/strict'
let checked=0,failures=[]
for(const start of places)for(const end of places){
 const route=nav.find(...start.p,start.f*3.8,end)
 assert.ok(route,start.name+' → '+end.name)
 for(const stride of [.037,.143]){
  let h=start.f*3.8,from=start.p
  for(const point of route){
   const count=Math.ceil(Math.hypot(point[0]-from[0],point[1]-from[1])/stride)
   for(let i=1;i<=count;i++){
    const [x,z]=point.map((v,j)=>from[j]+(v-from[j])*i/count)
    const next=walkingHeight(x,z,h)
    assert(Math.abs(next-h)<.22,start.name+' → '+end.name+' 楼层跳变')
    if(start.f===end.f)assert.equal(next,start.f*3.8,start.name+' → '+end.name)
    h=next
   }
   from=point
  }
  assert.equal(h,end.f*3.8,start.name+' → '+end.name)
 }
 let prev=start.p,f=start.f
 for(const point of route){
  if(prev[0]===4.95&&point[0]===4.95&&Math.abs(prev[1]-point[1])>7){f=1-f;prev=point;continue}
  const len=Math.ceil(Math.hypot(point[0]-prev[0],point[1]-prev[1])/.035)
  for(let i=0;i<=len;i++){
   const t=i/(len||1),p=point.map((v,j)=>prev[j]*(1-t)+v*t)
   if(!nav.grids[f].valid(...p,.207))failures.push([start.name,end.name,...p])
  }
  prev=point
 }
 checked++
}
console.log({checked,failures:failures.slice(0,5)})
assert.equal(failures.length,0)
