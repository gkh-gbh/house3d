import {lobbyObstacles,solid,plan,places,walkingHeight} from '../routes.js'
import fs from 'node:fs'
const meta=JSON.parse(fs.readFileSync('public/index.json'))
const parts=Object.values(meta.groups).flat().map(([_,name,col,mat,id,[x,y,z],[a,b,c]])=>({name,mat,id,lo:{x,y,z},hi:{x:a,y:b,z:c},slider:name==='Glazing.038'})).filter(solid)
const nav=plan(parts.concat(lobbyObstacles(meta)))
for(const d of places){
 const v=nav.find(1.79,2.91,0,d)
 console.log(d.name,v?.length,nav.grids[d.f].valid(...d.p))
 if(!v)for(const {name,lo,hi} of parts)if(hi.y>3.8*d.f+.29&&lo.y<3.8*d.f+1.72&&lo.x-.3<d.p[0]&&hi.x+.3>d.p[0]&&lo.z-.3<d.p[1]&&hi.z+.3>d.p[1])console.log(name,lo,hi)
}
console.log(nav.find(1.79,2.91,0,places[6]))
import assert from 'node:assert/strict'
const wc=places.find(p=>p.name==='共用客卫')
for(const [name,start,budget] of [['床侧',[-10.08,2.16],8],['儿童房',places[10].p,10.5],['书桌',places[11].p,10.8]]){
 const points=[start,...nav.find(...start,0,wc)]
 const length=points.slice(1).reduce((d,[x,z],i)=>d+Math.hypot(x-points[i][0],z-points[i][1]),0)
 console.log(name+' → 共用客卫 '+length.toFixed(2)+' m')
 assert(length<budget&&points.every(([x])=>x< -6.1),name+' 绕行餐厅或超出夜间距离目标')
}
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
   if(!f&&!start.name.startsWith('儿童')&&!end.name.startsWith('儿童'))
    assert(!((p[0]< -8.76&&p[1]>1.06)||(p[0]< -6.1&&p[1]>4.44)),start.name+' → '+end.name+' 穿行儿童卧室')
   if(!nav.grids[f].valid(...p,.207))failures.push([start.name,end.name,...p])
  }
  prev=point
 }
 checked++
}
console.log({checked,failures:failures.slice(0,5)})
assert.equal(failures.length,0)
