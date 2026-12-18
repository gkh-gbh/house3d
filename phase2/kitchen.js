import * as T from 'three'
import {slideOffset} from './motion.js'

// The screen and hood have independent controls. Starting the fan requests
// a closed screen. An occupant who approaches the opening takes priority.
export function kitchenControls(scene,doors,notice){
 const doorButton=document.querySelector('#kitchenDoor')
 const fanButton=document.querySelector('#hood')
 const shutter=()=>doors.get('DOOR.11').userData
 let fan=false, holdOpen=false, auto=false
 const flow=new T.Group()
 flow.visible=false
 const panel=new T.Mesh(new T.BoxGeometry(.213,.014,.026),new T.MeshBasicMaterial({color:0x80fdd8}))
 panel.position.set(-1.16,1.87,-5.081)
 flow.add(panel)
 const motes=new T.InstancedMesh(new T.SphereGeometry(1,6,4),
  new T.MeshBasicMaterial({color:0xffe4a6,transparent:true,opacity:.76,depthWrite:false}),36)
 motes.frustumCulled=false
 flow.add(motes)
 scene.add(flow)
 const pose=new T.Object3D()
 function label(open){
  doorButton.textContent=open?'关闭移门':'打开移门'
  doorButton.setAttribute('aria-pressed',String(open))
  fanButton.textContent=fan?'关闭烟机':'开启烟机'
  fanButton.setAttribute('aria-pressed',String(fan))
 }
 function toggleDoor(){
  holdOpen=!(holdOpen||auto)
  auto=false
  label(holdOpen)
 }
 function toggleFan(){
  fan=!fan
  if(fan){holdOpen=false;auto=false}
  label(holdOpen)
  notice(fan?'烟机已开启 · 金色粒子示意吸排方向，通行时移门会自动避让':'烟机已关闭')
 }
 doorButton.onclick=toggleDoor
 fanButton.onclick=toggleFan
 return {
  toggleFan,toggleDoor,
  get active(){return fan},
  show(on){
   doorButton.hidden=fanButton.hidden=!on
   label(holdOpen||auto)
  },
  target(mode,camera,actor,tab,keys){
   if(mode==='lab'&&tab==='comfort')return 1
   const walk=mode==='walk',person=mode==='person'||(mode==='lab'&&tab==='smart')
   const {x,z}=walk?camera:actor
   const distance=Math.abs(z-shutter().closed.z)
   const crossing=(walk?camera.y<3:person&&actor.h<1)&&x> -2.17&&x<.11
   const moving=person||walk&&keys.size>0
   // Keep the moving panel clear of a visitor standing anywhere on its track.
   const inTrack=(walk?camera.y<3:person&&actor.h<1)&&x> -4.08&&x<.12&&distance<.25
   const nearby=crossing&&distance<(auto?1.28:1.12)&&(moving||auto)
   const next=inTrack||nearby
   if(next!==auto){auto=next;label(holdOpen||auto)}
   return Number(holdOpen||auto)
  },
  blocked(x,z){
   const dx=slideOffset('DOOR.11',shutter().open)[0]
   return Math.abs(z-shutter().closed.z)<.186&&x> -2.103+dx&&x<.043+dx
  },
  update(t,mode){
   flow.visible=fan&&mode!=='cut'&&mode!=='lab'&&mode!=='movie'
   if(!flow.visible)return
   for(let i=0;i<motes.count;i++){
    const f=(t*.00077+i*.357)%1,a=i*2.4+1.6*f
    const radius=.132*(1-.6*f)
    pose.position.set(-.82+(i%2?1:-1)*.244+radius*Math.cos(a),1.084+f*.638,-5.398+radius*Math.sin(a))
    const r=.008*Math.sin(f*Math.PI)
    pose.scale.set(r,3.8*r,r)
    pose.updateMatrix()
    motes.setMatrixAt(i,pose.matrix)
   }
   motes.instanceMatrix.needsUpdate=true
  }
 }
}
