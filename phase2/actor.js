import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {plan,places,walkingHeight} from './routes.js'
import {bed,sitEnd,clearPillow} from './bed.js'
import {motion,materials} from './jett.js'
import {resident} from './resident.js'
import './resident.css'
const turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
const clamp=T.MathUtils.clamp
export async function actorSystem(scene,blockers,notify,items,openingAhead){
 const nav=plan(blockers)
 const glb=await new GLTFLoader().loadAsync(window.atriumFiles?.['Jett.glb']??'./Jett.glb')
 const man=glb.scene
 man.visible=false;scene.add(man)
 clearPillow(items)
 materials(man)
 const {animate,legs,hips,head,reset,shoes}=motion(glb,items)
 const costume=[]
 man.traverse(o=>{if(o.isMesh)costume.push(o)})
 const original=costume.find(o=>o.material.name.includes('TattooMI'))
 const figure=resident(original.skeleton)
 man.add(figure)
 const toggle=document.querySelector('#jettToggle')
 const dress=document.querySelector('#dress')
 function setNatural(on){
  figure.userData.dress(on)
  dress.setAttribute('aria-pressed',String(on))
  dress.textContent=on?'白模':'着色'
  dress.title=on?'切换到白模住户':'显示住户的肤色、五官与日常服饰'
 }
 dress.onclick=()=>setNatural(dress.getAttribute('aria-pressed')!=='true')
 setNatural(new URLSearchParams(location.search).has('demo'))
 function setJett(on){
  for(const mesh of costume)mesh.visible=on
  figure.visible=!on
  dress.hidden=on
  shoes(on?original:figure)
  toggle.setAttribute('aria-checked',String(on))
  toggle.title=on?'关闭彩蛋，恢复住户':'开启彩蛋，使用 Jett'
 }
 toggle.onclick=()=>setJett(figure.visible)
 setJett(false)
 const c=document.createElement('canvas');c.width=c.height=64
 const ctx=c.getContext('2d'),grad=ctx.createRadialGradient(32,32,1,32,32,32)
 grad.addColorStop(0,'#000b');grad.addColorStop(1,'#0000');ctx.fillStyle=grad;ctx.fillRect(0,0,64,64)
 const shadow=new T.Mesh(new T.PlaneGeometry(.92,.61),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false}))
 shadow.rotation.x=-Math.PI/2;scene.add(shadow);shadow.visible=false
 const state={x:1.79,z:2.91,h:0,angle:0,route:[],dest:null,fast:false,sit:0,rest:0,status:'待机',manual:false}
 let seated=null
 const contacts=legs.map(()=>{const obj=shadow.clone();obj.scale.set(.37,.41,1);scene.add(obj);return obj})
 const armLight=new T.PointLight(0xfff2e7,2.4,3.5,1.5)
 scene.add(armLight);armLight.visible=false
 const bedShadow=shadow.clone()
 bedShadow.scale.set(2.25,.96,1);bedShadow.visible=false;scene.add(bedShadow)
 function go(i){
  const d=i===bed?bed:places[i]
  if(d===bed&&state.rest>0){state.dest=bed;state.route=[];return true}
  const route=nav.find(state.x,state.z,state.h,d)
  if(!route){notify('请先移到空旷位置再选择目的地');return false}
  state.route=route;state.dest=d;state.manual=false;return true
 }
 function set(on){
  man.visible=shadow.visible=armLight.visible=on;contacts.forEach(o=>o.visible=on)
  if(!on){state.rest=0;bedShadow.visible=false;state.route=[];state.dest=null;state.sit=0;seated=null;reset()}
 }
 function stop(){state.route=[];state.dest=null}
 function tick(dt,control){
  const s=state
  if(control)stop()
  const wants=s.dest?.seat&&!s.route.length&&Math.abs(turn(s.angle,s.dest.face))<.002
  if(wants&&!s.sit)seated=s.dest
  if(s.rest>0||seated===bed&&wants&&s.dest===bed){
   s.rest=clamp(s.rest+(wants&&s.dest===bed?1:-1)*dt/3.85,0,1)
   s.sit=Math.min(1,s.rest/sitEnd)
  }else s.sit=clamp(s.sit+(wants&&seated===s.dest?1:-1)*dt*.96,0,1)
  const oldX=s.x,oldZ=s.z
  let walking=false,running=false
  const stair=s.x>4.025&&s.x<5.9&&s.z<3.48&&s.z> -3.1
  if(!s.sit){
   const next=s.route[0]
   if(control||next){
    const dx=control?control.x:next[0]-s.x,dz=control?control.z:next[1]-s.z
    const angle=Math.atan2(dx,dz),delta=turn(s.angle,angle)
    const d=Math.hypot(dx,dz)
    if(!control&&d<.002)s.route.shift()
    else{
     s.angle+=clamp(delta,-6.7*dt,6.7*dt)
     running=(control?control.fast:s.fast)&&!(s.x>4.02&&s.x<5.9&&s.z<3.94&&s.z> -3.55)
     if(running&&s.h<1&&openingAhead())running=false
     const step=Math.min(d,dt*(stair?.82:running?3.14:1.48))*(Math.abs(delta)>1.1?0:1)
     const x=s.x+dx/d*step,z=s.z+dz/d*step
     const crossing=x>4.36&&x<5.57&&z<3.79&&z> -3.51&&(z>=-3.1||s.h>1.9)
     const f=s.h>1.9?1:0
     const h=walkingHeight(x,z,s.h)
     if(step>0&&(!control||((crossing||nav.grids[f].valid(x,z,.216))&&Math.abs(h-s.h)<.22&&(!stair||crossing)))){
      s.x=x;s.z=z;s.h=h;walking=true
      if(!control&&step>=d-.00001)s.route.shift()
     }
    }
   }else if(s.dest)s.angle+=clamp(turn(s.angle,s.dest.face),-dt*5,dt*5)
  }
  s.status=s.sit>.99?'已入座':s.sit>0?(wants?'落座':'起身'):walking?(stair?(Math.cos(s.angle)<0?'上楼':'下楼'):running?'跑步':'行走'):'待机'
  if(s.rest>0)s.status=s.dest!==bed?'起床':s.rest>=1?'已躺下':s.rest<sitEnd?'床边落座':'躺下'
  const {floor,stair:slope,forward,lower}=animate(s,dt,Math.hypot(s.x-oldX,s.z-oldZ),running,seated)
  shadow.position.copy(man.position).addScaledVector(forward,.4*lower)
  shadow.position.y=floor+.006;shadow.visible=slope<.15
  armLight.position.copy(man.position).addScaledVector(forward,1.27);armLight.position.y+=1.95
  if(s.rest>sitEnd){
   shadow.visible=false
   armLight.position.set(11.48,5.95,1.55)
   bedShadow.position.set(11.19,4.575,2.17)
  }
  bedShadow.visible=s.rest>.58
  if(bedShadow.visible)bedShadow.scale.x=2.25*T.MathUtils.smoothstep(s.rest,.58,.95)
  for(const [i,obj] of contacts.entries()){
   const l=legs[i]
   obj.position.copy(l.ankle).addScaledVector(forward,.042);obj.position.y=l.ground+.007
   obj.scale.set(.24,slope>.5?.46:.58,1)
   obj.rotation.set(-Math.PI/2,s.angle,0,'YXZ')
   obj.visible=s.rest<.275&&l.ankle.y-l.bind.y-l.ground<.042
   if(s.rest>.72){
    l.foot.getWorldPosition(obj.position)
    obj.position.y=4.613;obj.rotation.set(-Math.PI/2,0,0)
    obj.visible=true
    obj.scale.set(.46*T.MathUtils.smoothstep(s.rest,.72,.96),.29,1)
   }
  }
  return state
 }
 return {man,state,nav,tick,go,set,stop,legs,hips,head,reset,setJett,setNatural,
  get body(){return figure.visible?figure:original}}
}
