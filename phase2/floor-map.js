import {Vector3} from 'three'
import {air} from './simulation.js'

// Representative sample areas in the floor plan [x0,z0,x1,z1]. Leave the
// double-height void, deck and garden blank. The two coefficients model
// relative solar exposure and available window opening, not sensor readings.
const rooms=[
 ['客房',1,-12.8,-5.8,-9.2,.55,.45,.4],
 ['客卫',1,-8.83,-5.77,-6.2,-2.12,.24,.3],
 ['儿童房',1,-12.8,1.09,-6.24,7.68,.86,.5],
 ['中厨',1,-5.91,-5.76,1.28,-2.39,.38,.85],
 ['门厅',1,1.52,-5.76,5.83,-3.51,.26,.16],
 ['餐厅',1,-5.85,-2.02,-2.02,4.48,.7,.36],
 ['客厅',1,-1.93,-2.02,3.66,4.48,1,.74],
 ['健身房',1,6.2,-5.79,12.89,-.44,.52,.61],
 ['影院',1,6.2,-.16,12.89,7.54,.67,.24],
 ['家庭书房',2,-12.8,-5.77,-6.24,1.02,.74,.62],
 ['北连廊',2,-5.87,-5.8,5.83,-3.52,.25,.2],
 ['衣帽间',2,6.2,-5.77,9.28,-.44,.26,.12],
 ['主卫',2,9.57,-5.77,12.88,-.44,.38,.4],
 ['主卧',2,6.2,-.12,12.88,4.48,.9,.6]
]
// One room per person per hour of a sample weekend day. Activity is the
// cumulative time spent in each room through the selected hour.
const day=[
 [0,'主卧','主卧','儿童房'],[7,'中厨','主卫','儿童房'],[8,'餐厅','餐厅','餐厅'],
 [9,'健身房','家庭书房','家庭书房'],[11,'中厨','客厅','儿童房'],[12,'餐厅','餐厅','餐厅'],
 [13,'客厅','客厅','儿童房'],[15,'家庭书房','客厅','家庭书房'],[17,'中厨','中厨','客厅'],
 [18,'餐厅','餐厅','餐厅'],[19,'客厅','客厅','客厅'],[20,'影院','影院','儿童房'],
 [21,'客厅','客厅','儿童房'],[22,'主卧','主卫','儿童房'],[23,'主卧','主卧','儿童房']
]
const scales={temp:[22,30,'°C'],rh:[50,60,'%'],pm:[4,20,' μg/m³'],activity:[0,12,' 人时']}
export function sample(hour){
 const time={},count={}
 for(let h=0;h<=hour;h++){
  const [, ...family]=day.findLast(row=>row[0]<=h)
  for(const room of family){
   time[room]=(time[room]||0)+1
   if(h===hour)count[room]=(count[room]||0)+1
  }
 }
 return rooms.map(([name,f,a,b,c,d,solarGain,opening])=>{
  const state={hour,solarGain,window:hour>=7&&hour<21?opening:0,fan:true,crowd:count[name]||0,temp:25,pm:12,rh:55}
  air(state,90)
  return {name,f,a,b,c,d,...state,activity:time[name]||0}
 })
}

export function floorMap(camera,repaint){
 const el=id=>document.getElementById(id)
 const map=el('roomMap'),ctx=map.getContext('2d'),metric=el('metric'),clock=el('mapTime')
 const project=new Vector3()
 function at(x,y,z){
  project.set(x,y,z).project(camera)
  return [(project.x+1)*innerWidth*.5,(1-project.y)*innerHeight*.5,project.z]
 }
 metric.onchange=clock.oninput=repaint
 return floor=>{
  const key=metric.value
  el('mapOptions').hidden=!key
  map.hidden=!floor||!key
  if(map.hidden)return
  const hour=Number(clock.value),[min,max,unit]=scales[key]
  el('mapHour').textContent=String(hour).padStart(2,'0')+':00'
  el('legend').textContent=min+' – '+max+(key==='activity'?'+':'')+unit
  el('mapNote').textContent=key==='activity'?'三人家庭 · 含本小时累计值':'开启新风 · 7 至 21 时开窗'
  const scale=Math.min(devicePixelRatio,2)
  map.width=innerWidth*scale;map.height=innerHeight*scale;ctx.scale(scale,scale)
  const y=floor===1?.16:3.96,labels=[],summary=[]
  const panel=el('floor').getBoundingClientRect()
  for(const room of sample(hour)){
   const {name,f,a,b,c,d}=room
   if(f!==floor)continue
   const t=Math.max(0,Math.min((room[key]-min)/(max-min),1))
   const txt=name+'  '+room[key].toFixed(key==='activity'?0:1)+unit
   summary.push(txt)
   // Follow the L-shaped bedroom around the passage to the shared bathroom.
   const outline=name==='儿童房'?[[a,b],[a,d],[c,d],[c,4.47],[-8.8,4.47],[-8.8,b]]:[[a,b],[a,d],[c,d],[c,b]]
   const corners=outline.map(([x,z])=>at(x,y,z))
   if(corners.some(p=>Math.abs(p[2])>1))continue
   ctx.beginPath()
   for(const [x,z] of corners)ctx.lineTo(x,z)
   ctx.closePath()
   const rgb=t<.5?[48+408*t,135+146*t,254-394*t]:[252,208-270*(t-.5),57]
   ctx.fillStyle='rgba('+rgb.join(',')+',.60)';ctx.fill()
   const [x,z]=at((a+c)/2,y,name==='儿童房'?5.15:(b+d)/2)
   labels.push({txt,x,z})
  }
  map.setAttribute('aria-label',summary.join('，'))
  ctx.font='bold 12px "Microsoft YaHei",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
  const placed=[]
  for(const {txt,x,z} of labels){
   const w=ctx.measureText(txt).width+16
   if(x-w/2<panel.right&&z<panel.bottom+15||placed.some(p=>Math.abs(x-p.x)<(w+p.w)/2+3&&Math.abs(z-p.z)<28))continue
   ctx.beginPath();ctx.roundRect(x-w/2,z-12,w,24,6);ctx.fillStyle='#0b2329e6';ctx.fill()
   ctx.fillStyle='white';ctx.fillText(txt,x,z+1)
   placed.push({x,z,w})
  }
 }
}
