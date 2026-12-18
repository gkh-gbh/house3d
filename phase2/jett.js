import * as T from 'three'
import {sitEnd} from './bed.js'
const V=(...p)=>new T.Vector3(...p),Q=()=>new T.Quaternion()
const point=o=>o.getWorldPosition(V()),rotation=o=>o.getWorldQuaternion(Q())
const {clamp,lerp,smoothstep,damp}=T.MathUtils
function aim(bone,child,direction,weight){
 const ray=point(child).sub(point(bone)).normalize()
 const change=Q().setFromUnitVectors(ray,direction.normalize())
 const target=rotation(bone.parent).invert().multiply(change).multiply(rotation(bone))
 bone.quaternion.slerp(target,weight)
}
function legPose(leg,ankle,forward,k){
 const {thigh,knee,foot}=leg
 const old=rotation(foot),hip=point(thigh),axis=ankle.clone().sub(hip)
 const a=point(knee).distanceTo(hip),b=point(foot).distanceTo(point(knee))
 const d=clamp(axis.length(),Math.abs(a-b)+.001,a+b-.001)
 axis.normalize()
 const bend=forward.clone().addScaledVector(axis,-axis.dot(forward)).normalize()
 const length=(a*a+d*d-b*b)/(2*d)
 const joint=hip.clone().addScaledVector(axis,length).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-length*length)))
 aim(thigh,knee,joint.sub(hip),k)
 aim(knee,foot,ankle.clone().sub(point(knee)),k)
 foot.quaternion.copy(rotation(foot.parent).invert().multiply(old.slerp(leg.flat,k)))
}
export function materials(model){
 model.traverse(o=>{
  if(!o.isMesh)return
  const m=o.material
  o.castShadow=false;o.receiveShadow=true;o.frustumCulled=false
  m.map.anisotropy=8
  if(m.transparent){o.renderOrder=4;m.depthWrite=false;m.opacity=.77}
  m.onBeforeCompile=shader=>{
   // Isolate the two eye joints, leaving the original painted brows and skin untouched.
   shader.vertexShader='varying vec3 eyePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float iris = float(abs(skinIndex.x-67.)<.25||abs(skinIndex.x-78.)<.25);
    eyePoint=vec3(position.x-sign(position.x)*.02953,position.y-1.57572,iris);
   `)
   shader.fragmentShader='varying vec3 eyePoint;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.8);
    outgoingLight=outgoingLight*.79+.31*diffuseColor.rgb+vec3(.035,.09,.134)*edge*max(0.,dot(normal,vec3(.78,.6,.0)));
    if(eyePoint.z>.96){
     vec2 p=eyePoint.xy*1000.;
     float speck=1.-smoothstep(.68,1.12,length(p-vec2(-2.3,1.16)));
     float small=1.-smoothstep(.32,.67,length(p-vec2(2.2,-2.38)));
     float iris=(1.-smoothstep(4.5,6.35,length(p)))*smoothstep(2.1,3.4,length(p));
     outgoingLight+=diffuseColor.rgb*vec3(.28,.47,.62)+vec3(.025,.087,.13)*iris*clamp(.4-.16*p.y,0.,1.);
     outgoingLight+=vec3(.8,1.,1.05)*(speck*2.8+.55*small);
    }
    #include <opaque_fragment>`)
  }
 })
}

const up=V(0,1,0),tau=2*Math.PI,rise=3.8/22
const smooth=t=>smoothstep(t,0,1)
function turnBone(o,axis,radians){
 const parent=rotation(o.parent)
 const q=Q().setFromAxisAngle(axis,radians)
 o.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent)).normalize()
}
// Phase is measured in metres travelled. The foot moves at minus the ground speed
// during stance. Swing tangents match at toe-off and heel strike.
function stride(phase,run){
 const p=phase%1,duty=lerp(.55,.31,run),span=lerp(1.29,1.94,run)
 const t=clamp((p-duty)/(1-duty),0,1),wave=Math.sin(Math.PI*t)
 const reach=span*(duty/2-p+smooth(t))-.066*run
 const pitch=lerp(-.17,.04,run)*(1-smoothstep(p,0,.11))+
  lerp(.42,.91,run)*smoothstep(p,duty-.13,duty)*(1-smoothstep(t,.24,.86))-
  .17*(1-run)*smoothstep(t,.74,1)
 const lift=wave*wave*lerp(.113,.32,run)*(1+.45*Math.cos(Math.PI*t))
 return {reach,pitch,lift}
}
// Tread 1 begins at Z=3.5. The same trajectory played in reverse descends the stairs.
function tread(v,i,travel){
 const n=i+2*Math.floor((v-i+.5)/2),raw=clamp(v-n-.5,0,1)
 const t=lerp(Math.round(raw),raw,travel)
 const level=k=>clamp(k,0,22)*rise
 const a=level(n),b=level(n+1),c=level(n+2)
 const h=a+(b-a)*smoothstep(t,0,.23)+(c-b)*smoothstep(t,.29,.69)
 const z=3.65-.3*(n+2*smoothstep(t,.14,.94))
 return {z,h:h+.066*Math.sin(t*Math.PI),ground:t===0||t===1}
}
export function motion(glb,items){
 const man=glb.scene,byName=name=>man.getObjectByName(name)
 const mixer=new T.AnimationMixer(man)
 // Hold the source clip's most closed blink at rest, retaining breathing.
 const lids=glb.animations.find(c=>c.name==='StudioIdle').tracks
  .filter(t=>/Eyelid_.*_Base\.quaternion$/.test(t.name))
  .map(t=>{
   const start=Q().fromArray(t.values),target=start.clone()
   for(let i=0;i<t.values.length;i+=4){
    const q=Q().fromArray(t.values,i)
    if(start.angleTo(q)>start.angleTo(target))target.copy(q)
   }
   return [byName(t.name.split('.')[0]),target]
  })
 mixer.clipAction(glb.animations.find(c=>c.name==='StudioIdle')).play()
 mixer.update(0);man.updateMatrixWorld(true)
 const hips=byName('Pelvis'),head=byName('Head')
 const legs=['L_','R_'].map((prefix,i)=>{
  const b=n=>byName(prefix+n)
  const thigh=b('Hip'),knee=b('Knee'),foot=b('Foot'),toe=b('Toe')
  const a=point(thigh),k=point(knee),f=point(foot)
  return {thigh,knee,foot,toe,arm:b('Shoulder'),elbow:b('Elbow'),hand:b('Hand'),middle:b('Middle1'),
   neutral:rotation(foot),flat:Q(),ankle:V(),bind:f,length:a.distanceTo(k)+k.distanceTo(f),sign:i?-1:1}
 })
 const spine=byName('Spine2'),chest=byName('Spine4'),neck=byName('Neck')
 // Project the actual sole contour onto the ground for heel strike and toe-off.
 function clearance(vertices,leg){
  const outline=[]
  for(let i=0;i<vertices.count;i++){
   if(vertices.getY(i)<.096&&vertices.getX(i)*leg.sign>0)
    outline.push([leg.bind.y-vertices.getY(i),vertices.getZ(i)-leg.bind.z])
  }
  return Array.from({length:129},(_,i)=>{
   const a=(i-24)/100
   return Math.max(...outline.map(([y,z])=>y*Math.cos(a)+z*Math.sin(a)))
  })
 }
 const profiles=new Map()
 function shoes(mesh){
  if(!profiles.has(mesh)){
   profiles.set(mesh,legs.map(l=>clearance(mesh.geometry.attributes.position,l)))
  }
  legs.forEach((leg,i)=>{leg.clearance=profiles.get(mesh)[i]})
 }
 const overlays=[hips.parent,...lids.map(([bone])=>bone),spine,chest,neck,head,...legs.flatMap(l=>[l.thigh,l.knee,l.foot,l.arm,l.elbow,l.hand]),
   byName('R_Sash_Base'),byName('L_BeltCloth_01'),byName('Ponytail1')].map(o=>[o,o.quaternion.clone()])
 const rugs=items.filter(o=>/^(Woven rug|Carpet)(\.|$)/.test(o.name))
 function surface(x,z,h){
  for(const o of rugs)if(Math.abs(h-o.lo.y)<.05&&x>=o.lo.x&&x<=o.hi.x&&z>=o.lo.z&&z<=o.hi.z)return o.hi.y
  if(h===0&&z>=6&&Math.abs(x)<13)return -.02
  return h+(h>3.79&&x>9.7&&z<-.36?.026:0)
 }
 let phase=0,travel=0,sprint=0
 function reset(){phase=travel=sprint=0}
 function animate(s,dt,distance,running,seat){
  // Restore the unmodified animated pose before sampling the next idle frame.
  for(const [o,q] of overlays)o.quaternion.copy(q)
  mixer.update(dt)
  for(const [o,q] of overlays)q.copy(o.quaternion)
  const {x,z,h,angle}=s
  const sin=Math.sin(angle),cos=Math.cos(angle),forward=V(sin,0,cos),right=V(cos,0,-sin)
  const stair=x>4.02&&x<5.9&&(z>=-3.1||h>1.9)?smoothstep(z,-3.51,-3.09)*(1-smoothstep(z,3.5,3.96)):0
  const v=(3.5-z)/.3+.5
  const u=s.sit,lower=smoothstep(u,.23,.89),back=smoothstep(u,.04,.87)
  const lean=Math.sin(Math.PI*smoothstep(u,.12,1))
  const seated=seat&&u>0
  travel=damp(travel,distance>0?1:0,distance?18:14,dt)
  if(travel<.001)travel=0
  sprint=damp(sprint,running?1:0,9,dt)
  const run=sprint*(1-stair)
  phase=(phase+distance/lerp(1.29,1.94,run))%1
  const wave=lerp(Math.cos((phase-.275+.12*run)*tau),Math.cos(v*Math.PI),stair)
  const swing=lerp(Math.sin((phase-.275+.12*run)*tau),-cos*Math.sin(v*Math.PI),stair)*travel
  const bob=lerp(Math.cos((phase-.275+.12*run)*tau*2),Math.cos(v*tau),stair)
  const sway=wave*travel
  const pitch=travel*(.07+.23*run+.1*stair)+lean*.48+lower*.046
  const pos=V(x,0,z).addScaledVector(right,.029*sway)
  if(seated){
   pos.lerp(V(seat.seat[0],0,seat.seat[1]),back)
   pos.addScaledVector(forward,-.024*back)
  }
  const floor=surface(x,z,h)
  const dy=travel*lerp(-.046+.027*bob,-.054-.044*bob,run)
  pos.y=lerp(floor+dy,clamp(v,0,22)*rise-.094+.018*bob,stair)
  if(seated)pos.y=lerp(pos.y,seat.seat[2]+.096-.957,lower)
  man.position.copy(pos);man.rotation.y=angle
  turnBone(spine,right,pitch*.62)
  turnBone(chest,right,pitch*.38)
  turnBone(chest,up,-swing*(.16+.16*run))
  turnBone(chest,forward,-.043*sway)
  turnBone(neck,up,.14*swing)
  turnBone(head,right,-pitch*.69)
  turnBone(byName('Ponytail1'),right,-.09*bob*travel)
  turnBone(byName('R_Sash_Base'),right,.32*travel+.13*swing+lower*.62)
  turnBone(byName('L_BeltCloth_01'),right,-.24*travel-.09*swing)
  man.updateMatrixWorld(true)
  let maxY=Infinity
  for(const [i,l] of legs.entries()){
   const {sign,ankle,bind}=l
   const gait=stride(phase+i*.5,run)
   let roll=travel*gait.pitch*(1-stair)
   const side=lerp(Math.abs(bind.x),.093-.021*run,travel)
   ankle.set(x,0,z).addScaledVector(right,side*sign).addScaledVector(forward,bind.z+travel*gait.reach)
   const index=clamp(roll*100+24,0,127),k=Math.floor(index)
   const offset=lerp(l.clearance[k],l.clearance[k+1],index-k)
   l.ground=surface(ankle.x,ankle.z,h)
   ankle.y=l.ground+offset+travel*gait.lift
   if(stair){
    const step=tread(v,i,travel)
    const target=V(x+sign*.106*cos,step.h+bind.y,step.z-.071*cos)
    ankle.lerp(target,stair)
    l.ground=lerp(l.ground,step.h,stair)
    if(!step.ground)l.ground-=.1
   }
   if(seated){
    const t=smoothstep(u,i?.17:0,i?.4:.23)
    const planted=V(seat.seat[0],0,seat.seat[1]).addScaledVector(forward,i?.425:.387).addScaledVector(right,.124*sign)
    l.ground=surface(planted.x,planted.z,h)
    planted.y=l.ground+bind.y
    ankle.lerp(planted,t)
    ankle.y+=.052*Math.sin(t*Math.PI)
    roll*=1-t
   }
   l.flat.setFromAxisAngle(up,angle+sign*(.064*travel*(1-stair)+.08*lower))
    .premultiply(Q().setFromAxisAngle(right,roll)).multiply(l.neutral)
   const hip=point(l.thigh)
   const span=(ankle.x-hip.x)**2+(ankle.z-hip.z)**2
   maxY=Math.min(maxY,ankle.y+Math.sqrt(Math.max(0,(l.length-.001)**2-span))-(hip.y-pos.y))
  }
  // Keep the pelvis in reach of both IK chains, including the lower supporting leg.
  man.position.y=Math.min(pos.y,maxY)
  man.updateMatrixWorld(true)
  for(const l of legs){
   const sign=l.sign
   legPose(l,l.ankle,forward.clone().addScaledVector(right,sign*.065),1)
   const a=swing*sign
   const upper=(.49+.22*run)*a-.16-.22*run
   const bend=.48+.82*run+.08*a
   const vector=(theta,out)=>forward.clone().multiplyScalar(Math.sin(theta)).addScaledVector(right,out*sign).addScaledVector(up,-Math.cos(theta))
   aim(l.arm,l.elbow,vector(upper,.19),travel)
   aim(l.elbow,l.hand,vector(upper+bend,-.045-.21*run),travel)
   aim(l.hand,l.middle,vector(upper+bend-.14,-.09),travel)
   if(u){
    const weight=smoothstep(u,.09,.81)
    aim(l.arm,l.elbow,vector(.21+.45*lean,.18),weight)
    aim(l.elbow,l.hand,vector(1.085+.23*lean,-.22),weight)
    aim(l.hand,l.middle,vector(1.25,-.12),weight)
   }
  }
  if(s.rest>sitEnd)recline(s.rest)
  man.updateMatrixWorld(true)
  return {floor,stair,forward,lower}
 }
 // Pivot on the seated pelvis while lifting the legs one by one onto the
 // duvet. Use the same curve backwards when leaving, even mid-transition.
 function recline(t){
  const pivot=smoothstep(t,.32,.78),settle=smoothstep(t,.5,.96)
  const yaw=Math.PI+pivot*Math.PI/2,roll=settle*1.177
  const side=V(Math.cos(yaw),0,-Math.sin(yaw)),ahead=V(Math.sin(yaw),0,Math.cos(yaw))
  const axis=up.clone().multiplyScalar(Math.cos(roll)).addScaledVector(ahead,-Math.sin(roll))
  const facing=side.clone().cross(axis).normalize()
  const pelvis=point(hips),footStart=legs.map(l=>point(l.foot))
  const goal=pelvis.clone().lerp(V(11.305,4.679,2.158),pivot)
  goal.y+=.053*Math.sin(pivot*Math.PI)
  turnBone(hips.parent,up,yaw-Math.PI)
  turnBone(hips.parent,side,-roll)
  man.position.add(goal.sub(point(hips)))
  turnBone(spine,side,-.15*settle)
  turnBone(neck,side,.19*settle)
  turnBone(head,axis,.21*settle)
  for(const [eye,blink] of lids)eye.quaternion.slerp(blink,smoothstep(t,.87,.968))
  for(const [i,l] of legs.entries()){
   const {sign}=l,lift=smoothstep(t,.33+.045*i,.71+.045*i)
   const relax=smoothstep(t,.72+.02*i,.996)
   const reach=lerp(.536,.842+.004*sign,relax)
   const target=V(11.305,4.699,2.158).addScaledVector(side,sign*.124).addScaledVector(ahead,reach)
   const p=footStart[i].lerp(target,lift)
   p.y+=.254*Math.sin(lift*Math.PI)
   p.z-=.178*Math.sin(lift*Math.PI)
   const orient=Q().setFromAxisAngle(up,yaw+sign*.075)
    .multiply(Q().setFromAxisAngle(V(1,0,0),-lift*(1.36-.27*relax))).multiply(l.neutral)
   l.flat.copy(orient)
   legPose(l,p,ahead.clone().lerp(up,lift).addScaledVector(side,.12*sign),smoothstep(t,.30,.365))
   // Elbows settle onto the bed and forearms fold across the waist.
   const weight=smoothstep(t,.32,.59),fold=smoothstep(t,.55,.91)
   const vector=(out,y,z)=>side.clone().multiplyScalar(out*sign).addScaledVector(axis,y).addScaledVector(facing,z)
   aim(l.arm,l.elbow,vector(.47-.17*fold,-1,.08+.194*fold),weight)
   aim(l.elbow,l.hand,vector(.1-.81*fold,-.42+.32*i,.68+.134*fold),weight)
   aim(l.hand,l.middle,vector(-1,-.077+.19*i,.08),weight)
  }
 }
 return {animate,legs,hips,head,reset,shoes}
}
