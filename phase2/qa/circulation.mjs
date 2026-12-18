// Run after geometry.mjs validates index.json against the GLB.
// Use --detail for bottleneck coordinates and nearest components. To compare
// to the previous model, run from phase2 in PowerShell:
// git show 47e22ac:phase2/public/index.json | node qa/circulation.mjs --baseline -
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { swungBounds, slideOffset } from '../motion.js'

const baseline = process.argv.includes('--baseline')
const detail = process.argv.includes('--detail')
const input = process.argv.slice(2).find(arg => !arg.startsWith('--'))
const meta = JSON.parse(readFileSync(input==='-' ? 0 : input ?? new URL('../public/index.json',import.meta.url),'utf8'))
const parts = Object.values(meta.groups).flat()
assert.equal(meta.parts,parts.length)
const blockers = [[],[]]
const privateDoors = new Set(['DOOR.01','DOOR.10','DOOR.11'])
const closed = []
const slides = new Set(['DOOR.09','DOOR.11','DOOR.13','SUITE.SLIDE','COMFORT.PATIO.E','COMFORT.PATIO.W'])

// Project every rigid part, including jambs, handles, chair backs, side tables,
// speakers, plant leaves, guard rails and items the avatar collider might skip.
// Floor mats and shallow sills fall below the section band. The two stair
// landings are tested independently; stair headroom is checked by geometry.mjs.
for (const [,name,group,,id,[a,y,b],[c,h,d]] of parts) {
  const type = name.split('.')[0]
  if (group.startsWith('E ') || type==='Shower tray' || type==='Drain') continue
  const owner = meta.devices[id]?.parent || id
  const key = name==='Glazing.038' ? 'SUITE.SLIDE' : owner
  const rect = {a,b,c,d,name,key}
  if (privateDoors.has(key) && h>.06 && y<1.85) closed.push({...rect})
  // Full opening. Include displaced door leaves, not only the fixed frame.
  if (slides.has(key)) {
    const [dx,dz] = slideOffset(key,1)
    rect.a+=dx;rect.c+=dx;rect.b+=dz;rect.d+=dz
  } else if (key.startsWith('DOOR.')) {
    Object.assign(rect,swungBounds(key,meta.devices[key].position,rect))
  }
  for(const f of [0,1]) {
    if (h<=f*3.8+.06 || y>=f*3.8+1.85) continue
    blockers[f].push(rect)
  }
}
// Prevent walking through the upper atrium or cutting beneath the stair flight.
blockers[1].push({name:'中庭及梯井',a:-6,b:-3.1,c:6,d:9})
blockers[0].push({name:'梯段',a:4.06,b:-3.1,c:5.86,d:3.5})

// Isolate the night route with the guest room, daytime entrance and kitchen closed.
if (!baseline) {
  for (const id of ['DOOR.01','DOOR.02','DOOR.10','DOOR.11','DOOR.12']) {
    assert(blockers[0].some(p=>p.key===id), '未找到 '+id)
  }
  blockers.push([...blockers[0].filter(p=>!privateDoors.has(p.key)),...closed])
}

// Protect an unobstructed 1 m approach to the cinema/gym doorway.
// This also catches a control panel fixed within the door opening even
// when enough floor area remains to squeeze past it on the other side.
const d08 = parts.find(([,name,,,id])=>id==='DOOR.08' && name.split('.')[0]==='Pivot')
assert(d08,'未找到影院门扇')
const [left]=d08[5]
const [right,,face]=d08[6]
const obstructions=blockers[0].filter(p=>p.key!=='DOOR.08' &&
  p.a<right&&p.c>left&&p.d>face&&p.b<face+1)
console.log('D08 影院侧进门带内侵入构件',obstructions.length)
if(!baseline)assert.deepEqual(obstructions.map(p=>p.name),[])

// A circular footprint. At every 20 mm grid node compute Euclidean distance
// to the closest projected component. Cap diameters only above 3 metres.
const step=.02, maxR=1.5, width=1401, rows=901, size=width*rows
const col=x=>Math.round((x+14)/step),row=z=>Math.round((z+9)/step)
const index=([x,z])=>row(z)*width+col(x)
const point=i=>[+(i%width*step-14).toFixed(2),+(Math.floor(i/width)*step-9).toFixed(2)]
function field(boxes) {
  const squared = new Float64Array(size).fill(maxR*maxR)
  for(const {a,b,c,d} of boxes) {
    const x0=Math.max(0,col(a-maxR)), x1=Math.min(width-1,col(c+maxR))
    const z0=Math.max(0,row(b-maxR)), z1=Math.min(rows-1,row(d+maxR))
    for(let j=z0;j<=z1;j++) {
      const z=j*step-9, dz=Math.max(b-z,z-d,0)
      for(let k=x0,i=j*width+x0;k<=x1;k++,i++) {
        const x=k*step-14, dx=Math.max(a-x,x-c,0)
        squared[i]=Math.min(squared[i],dx*dx+dz*dz)
      }
    }
  }
  // Subtract a grid step from the diameter. Every point on a horizontal
  // or vertical edge lies within half a grid step of a tested endpoint.
  return Uint16Array.from(squared,r2=>Math.max(0,Math.floor((2*Math.sqrt(r2)-step)*1000+1e-6)))
}
const fields=blockers.map(field)
const parent=new Int32Array(size)
function widest(f,start,end,[left,top,right,bottom]) {
  // Widest path with buckets in descending capacity. The first arrival at
  // each node is optimal since incoming edges share its node-capacity bound.
  const minX=col(left),maxX=col(right),minZ=row(top),maxZ=row(bottom)
  assert(minX>=0&&maxX<width&&minZ>=0&&maxZ<rows)
  for(const [x,z] of [start,end]) assert(x>=left&&x<=right&&z>=top&&z<=bottom)
  const diameter=fields[f], first=index(start), last=index(end)
  const bins=[]
  let level=diameter[first]
  parent.fill(-1)
  function visit(i,from) {
    if(parent[i]!==-1||!diameter[i])return
    const key=Math.min(level,diameter[i])
    bins[key]??=[]
    bins[key].push(i)
    parent[i]=from
  }
  visit(first,first)
  for(;level>0;level--) {
    while(bins[level]?.length) {
      const i=bins[level].pop()
      if (i===last) {
        let p=i
        while(diameter[p]!==level) p=parent[p]
        return [level,point(p)]
      }
      if(i%width>minX)visit(i-1,i)
      if(i%width<maxX)visit(i+1,i)
      if(i>=width*(minZ+1))visit(i-width,i)
      if(i<width*maxZ)visit(i+width,i)
    }
  }
  return [0,!diameter[first]?start:end]
}

const failures=[]
let count=0
// Project-specific walk-through targets: 0.80 m on local paths and
// 0.90 m on busy circulation routes. No accessibility or code rating.
function check(f,title,start,end,region,target=800) {
  const [capacity,[x,z]]=widest(f,start,end,region)
  const near=detail||capacity<target ? blockers[f]
    .map(o=>[o.name, Math.hypot(Math.max(o.a-x,0,x-o.c),Math.max(o.b-z,0,z-o.d))])
    .sort((a,b)=>a[1]-b[1]).slice(0,3).map(([s])=>s).join(' / ') : ''
  count++
  if(capacity<target)failures.push(title)
  console.log([title,capacity,target,near?'('+x+', '+z+') '+near:''].join('\t'))
}
console.log('指定路线可通过圆盘直径估计，单位 mm。默认门全开，计入高度 60–1850 mm 范围内家具、五金与枝叶的外包矩形，扣除 20 mm 网格余量。')
console.log('路线\t估计值\t回归目标\t瓶颈坐标及邻近构件')
const lounge=[1.4,2.9], entry=[2.72,-4.12], stair=[4.92,4.16]
const cinema=[7.62,4.16], front=[7.66,1.52], gym=[7.8,-2]
const west=[-5.5,-1.28], guest=baseline?[-8.88,-.7]:[-9.46,-.7], bath=[-6.68,-3.84]
check(0,'入口平台→门厅',[2.86,-7.56],entry,[1.9,-7.7,3.8,-4],900)
check(0,'门厅→客厅',entry,lounge,[-1,-5,3.9,4],900)
check(0,'客厅→池畔推拉门',lounge,[0,6.3],[-1.7,2.4,2.3,6.6],900)
check(0,'客厅→梯段起点',lounge,stair,[1,2.2,5.4,4.7],900)
check(0,'梯段起点→影院后排',stair,cinema,[4.5,3.1,8,4.7],900)
check(0,'影院西侧过道',cinema,front,[6.1,.6,8.6,4.9],900)
check(0,'影院东侧过道',[11.14,4.16],[11.14,1.48],[10.7,.6,12.8,4.9],900)
check(0,'影院后排横向',cinema,[11.14,4.16],[6.8,3.3,12.3,4.9],900)
check(0,'影院前排横向',front,[11.14,1.48],[6.8,.1,12.2,2.32],900)
check(0,'影院正面→健身房',front,gym,[7,-2.25,8.5,1.95],900)
check(0,'健身房→洗衣机前',gym,[11.02,-1.24],[6.4,-2.7,11.54,-.44],900)
check(0,'影院→球桌南侧',cinema,[9.36,7],[6.3,3.5,12.6,7.65],900)
check(0,'餐厅→共用客卫门前',[-5.48,.34],[-6.72,-1.16],[-7.26,-1.8,-5.12,.6])
check(0,'客房→共用卫生间',guest,bath,[-9.5,-4.45,-6.15,.84])
check(0,'客房→客房书桌前',guest,[-10.72,-3.36],[-12.7,-4.1,-8.08,.6])
check(0,'门厅→餐厅',entry,west,[-5.82,-5.1,3.5,1.7],900)
check(0,'餐桌与客厅沙发间',[-2.14,-1.58],[-2.14,3.22],[-2.55,-2,-1.72,3.5])
if(!baseline) {
  const child=[-10.92,4.14], study=[-8.12,6.46]
  const nightZone=[-12.4,-4.35,-6.15,6.9]
  check(2,'儿童房→共用卫生间（经夜间门）',child,bath,nightZone)
  check(2,'儿童床侧→共用卫生间',[-10.08,2.16],bath,[-10.3,-4.35,-6.15,2.32])
  check(0,'儿童书桌→共用卫生间（经学习区门）',study,bath,[-8.46,-4.35,-6.15,6.9])
  check(0,'餐厅西侧南北贯通',[-6.78,-1.16],[-6.78,3.46],[-7.2,-1.8,-5.25,3.7],900)
  check(0,'儿童床侧→床尾',[-10.08,2.16],child,[-10.96,1.8,-9.76,4.58])
  check(0,'儿童房→学习区',child,study,[-12.4,1.5,-6.2,7.6])
  check(0,'儿童房→客厅',child,[0,3.48],[-12.4,1.5,.44,5.96])
  const dining=west, hotKitchen=[-2.34,-4.34]
  check(0,'餐厅→热厨内侧',dining,hotKitchen,[-5.82,-4.98,.64,-1.1],900)
  // Test for a bypass at least 100 mm wide, without claiming air-tightness.
  assert(widest(2,dining,hotKitchen,[-6.5,-5.76,2.32,-1.1])[0]<100,'闭合移门后仍能穿入热厨')
  check(0,'热厨西侧→灶台',[-4.14,-4.34],[-.82,-4.34],[-4.74,-4.98,.64,-3.66],900)
}
const landing=[4.88,-4.52], hall=[6.76,-2.94], suite=[8.7,.78]
check(1,'上层梯口→套房过厅',landing,hall,[4.3,-5.6,7.25,-2.72],900)
check(1,'套房过厅→衣帽间',hall,[8.16,-2.88],[6.2,-3.5,8.86,-.6])
check(1,'套房过厅→主卧',hall,suite,[6.16,-3,9.16,1.52])
check(1,'主卧→主卫',suite,[11.14,-2.7],[8.5,-3.3,12.3,1.24])
check(1,'主卧→南阳台',suite,[9.44,6.78],[8.03,.5,10.17,7.25],900)
if (baseline) check(1,'上层梯口→花园',landing,[-7.56,-.38],[-8.28,-5.72,5.67,-.14],900)
if (baseline) check(1,'花园→露台',[-7.56,-.38],[-7.28,5.96],[-8.15,-1,-6.22,6.74])
else {
  const reading=[-7.59,-1.97],garden=[-7.36,3.37]
  check(1,'上层梯口→家庭书房',landing,reading,[-8.26,-5.68,5.67,-1.8],900)
  check(1,'家庭书房→空中花园',reading,garden,[-8.45,-2.1,-6.22,3.65],900)
  check(1,'共读桌东侧→南窗座位',reading,[-10.77,-.13],[-11.33,-2,-6.28,.25],800)
  check(1,'共读桌东侧→西墙书柜',reading,[-11.79,-1.88],[-12.5,-4.51,-6.22,-1.4],800)
  check(1,'花园入口→阅读桌东侧',[-7.56,2.34],[-8.28,4.98],[-8.58,1.6,-6.3,5.48],900)
}
console.log('共 '+count+' 条路线，'+failures.length+' 条低于项目回归目标。结果限于指定起终点和通行区域，不作规范结论。')
if(!baseline)assert.deepEqual(failures,[])
