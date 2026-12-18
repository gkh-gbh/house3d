import {lobbyDoors,swungBounds} from './motion.js'
// Coordinates [east, south]. The two walkable plans connect only via the stair spine.
export const places=[
 {name:'泳池露台',p:[0,8.2],f:0,face:0},
 {name:'挑空客厅',p:[1.79,2.91],f:0,face:Math.PI},
 {name:'客厅沙发',p:[-.199,1.49],f:0,face:Math.PI/2,seat:[-.835,1.49,.575]},
 {name:'家庭影院',p:[8.18,2.00],f:0,face:Math.PI,seat:[8.18,2.665,.555]},
 {name:'主人套房',p:[8.767,.954],f:1,face:1.345},
 {name:'衣帽间',p:[8.165,-2.87],f:1,face:1.57},
 {name:'主卫',p:[11.139,-2.697],f:1,face:3.04},
 {name:'空中花园',p:[-7.36,3.37],f:1,face:-.89},
 {name:'入户门厅',p:[2.64,-4.32],f:0,face:0},
 {name:'中式厨房',p:[-2.34,-4.35],f:0,face:2.3},
 {name:'儿童房',p:[-10.92,4.14],f:0,face:Math.PI},
 {name:'儿童书桌',p:[-8.12,6.46],f:0,face:Math.PI/2},
 {name:'共用客卫',p:[-6.63,-3.51],f:0,face:-1.57},
 {name:'健身房',p:[7.5,-1.96],f:0,face:2.25},
 {name:'客房',p:[-9.46,-.54],f:0,face:-1.57},
 {name:'家庭书房',p:[-7.59,-1.97],f:1,face:-Math.PI/2},
]
export const landings=[[4.95,4.11],[4.95,-4.18]]
// The ground-floor hallway passes below the upper landing. Never snap up to it.
export function walkingHeight(x,z,previous){
 const floor=previous>1.9?3.8:0
 if(x<=4.36||x>=5.57||z>=3.79||z<=-3.51)return floor
 const ramp=Math.max(0,Math.min(3.8,(3.5-z)*3.8/6.6))
 return Math.abs(ramp-previous)<.22?ramp:floor
}
const spacing=.12,width=225,rows=202, count=width*rows
const coord=i=>[(i%width-112)*spacing,(Math.floor(i/width)-56)*spacing]
const cell=([x,z])=>Math.round(z/spacing+56)*width+Math.round(x/spacing+112)
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
// Only residents starting or ending in the child's room use its second door.
// Keep a small margin around both thresholds for interrupted trips.
const inChildRoom=([x,z])=>(x< -8.46&&z>.88)||(x< -5.8&&z>4.14)
// Include open panels and handles when rounding the lobby corners or
// turning south from the upper double door into the study.
// The additional 30 mm allowance is for the guided path, not physical walls.
export function lobbyObstacles(meta){
 const leaves=[]
 for(const [,name,,,id,[a,y,b],[c,h,d]] of Object.values(meta.groups).flat()){
  if(!lobbyDoors.has(id)&&id!=='DOOR.03'&&id!=='DOOR.04')continue
  const box=swungBounds(id,meta.devices[id].position,{a,b,c,d})
  leaves.push({name,lo:{x:box.a-.03,y,z:box.b-.03},hi:{x:box.c+.03,y:h,z:box.d+.03}})
 }
 return leaves
}
export function plan(blockers){
 const grids=[0,1].map(f=>{
  const boxes=blockers.filter(p=>p.hi.y>3.8*f+.29&&p.lo.y<3.8*f+1.72)
  // Include the stair void in the exact segment test as well as the floor grid.
  const sweep = f ? boxes : boxes.concat({lo:{x:3.83,z:-3.32},hi:{x:6,z:3.73},pad:0})
  function valid(x,z,margin=.235){
   if(f){
    if(!(x>=6&&x<=13.14&&z>=-5.91&&z<=8.67||x<=-6&&x>=-12.91&&z>=-5.91&&z<=8.54||Math.abs(x)<=6&&z<=-3.38&&z>=-5.77))return false
   }else{
    if(x< -12.85||x>12.85||z>10.52||z< -5.88)return false
    if(x>3.83&&x<6&&z> -3.32&&z<3.73)return false
   }
   for(const {lo,hi} of boxes)if(x>lo.x-margin&&x<hi.x+margin&&z>lo.z-margin&&z<hi.z+margin)return false
   return true
  }
  const grid=Uint8Array.from({length:count},(_,i)=>valid(...coord(i))?1:0)
  const publicGrid=f?grid:grid.map((v,i)=>v&&!inChildRoom(coord(i))?1:0)
  function clear(a,b,publicOnly){
   // Sweep the expanded obstacles analytically so a smoothed diagonal cannot
   // clip a jamb between samples. Keep the grid checks for floor boundaries.
   const dx=b[0]-a[0], dz=b[1]-a[1]
   for (const {lo,hi,pad=.218} of sweep) {
    let near=0,far=1
    if (dx===0) { if(a[0]<=lo.x-pad||a[0]>=hi.x+pad) continue }
    else {
     const x0=(lo.x-pad-a[0])/dx,x1=(hi.x+pad-a[0])/dx
     near=Math.max(near,Math.min(x0,x1));far=Math.min(far,Math.max(x0,x1))
     if(near>far)continue
    }
    if (dz===0) { if(a[1]<=lo.z-pad||a[1]>=hi.z+pad) continue }
    else {
     const z0=(lo.z-pad-a[1])/dz,z1=(hi.z+pad-a[1])/dz
     near=Math.max(near,Math.min(z0,z1));far=Math.min(far,Math.max(z0,z1))
    }
    if(near<=far)return false
   }
   const n=Math.ceil(dist(a,b)/.05)
   for(let i=0;i<=n;i++){
    const k=i/(n||1)
    const x=a[0]+dx*k,z=a[1]+dz*k
    if((publicOnly&&inChildRoom([x,z]))||!valid(x,z,.218))return false
   }
   return true
  }
  function route(start,end){
   const publicOnly=!f&&!inChildRoom(start)&&!inChildRoom(end)
   const walkable=publicOnly?publicGrid:grid
   const goal=cell(end)
   let first=cell(start)
   if(!walkable[first]){
    let near=Infinity
    walkable.forEach((v,i)=>{if(v&&dist(coord(i),start)<near){first=i;near=dist(coord(i),start)}})
    if(near>.43)return null
   }
   if(!walkable[goal])return null
   const open=new Set([first]),cost=new Float64Array(count).fill(Infinity),rank=cost.slice(),parent=new Int32Array(count).fill(-1)
   cost[first]=0;rank[first]=0
   while(open.size){
    let u=-1,score=Infinity
    for(const v of open)if(rank[v]<score){score=rank[v];u=v}
    if(u===goal){
     const rev=[end]
     for(let j=u;j>=0;j=parent[j])rev.push(coord(j))
     rev.push(start);rev.reverse()
     const path=[]
     for(let j=0;j<rev.length-1;){
      let k=rev.length-1
      while(k>j+1&&!clear(rev[j],rev[k],publicOnly))k--
      path.push(rev[k]);j=k
     }
     return path
    }
    open.delete(u)
    for(const dx of [-1,0,1])for(const dz of [-width,0,width]){
     const v=u+dx+dz
     if(!walkable[v]||!walkable[u+dx]||!walkable[u+dz])continue
     const g=cost[u]+(dx&&dz?Math.SQRT2:1)
     if(g>=cost[v])continue
     parent[v]=u;cost[v]=g;rank[v]=g+dist(coord(v),end)/spacing;open.add(v)
    }
   }
   return null
  }
  return {route,valid}
 })
 return {grids,find(x,z,height,d){
  const onStair=x>4&&x<5.9&&z>=-3.13&&z<=3.54
  const f=onStair?d.f:Number(height>3)
  let start=[x,z],points=[]
  if(onStair){start=landings[f];points.push([4.95,z],start)}
  if(f!==d.f){
   const first=grids[f].route(start,landings[f])
   if(!first)return null
   start=landings[d.f];points.push(...first,start)
  }
  const last=grids[d.f].route(start,d.p)
  return last?points.concat(last):null
 }}
}
export function solid(p){
 const n=p.name.split('.')[0]
 // Furniture and finishes omitted by the earlier room-only filter matter at shoulder height.
 if (n==='Column' && (p.hi.x-p.lo.x>.3 || p.hi.z-p.lo.z>.3)) return true
 return !p.slider&&!p.id.startsWith('DOOR.')&&!p.id.startsWith('COMFORT.PATIO')&&p.mat!=='light'&&/^(Wall|Glazing|Pane|Jamb|Mullion|Balustrade|Travertine pier|Stone core|Travertine monolith|Footboard.*|Cabinet|Fridge|Sofa base|Table|Upholstery|Hearth|Platform|Bench|Headboard|Kitchen frame|Kitchen glass|Counter|Library .*|Child .*|Bar|Daybed|Pool table|Vanity|Jewellery island|Closet|Bath|Running belt|Balcony seat|Pergola|Cedar plunge|Spa step|Spa post|Garden bed|Teak lounger|Seat|Display wall|Laundry|Mirror wall|Mirror support|Console|Privacy return|Privacy glass|Tank|WC|Seat lid|Glass|Vanity desk|Ottoman|Upholstered bench|Silver|Panel|Coffee table|Arm|Back|Mattress|Speaker cone|Cabinet door|Planter|Saddle|Backrest|Speaker|Desk|Quartz|Niche|Basin)$/.test(n)
}
