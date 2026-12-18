import * as T from 'three'
import {scene,actuators,doors,renderer} from './scene.js'
import {breezePath,breezeStage,maxWindowAngle} from './motion.js'
const V=(...p)=>new T.Vector3(...p)
const material=color=>new T.MeshBasicMaterial({color,toneMapped:false})
function line(group,pts,color,r,overlay){
 const path=new T.CatmullRomCurve3(pts.map(p=>V(...p)),false,'catmullrom',.22)
 const uniforms={at:{value:0},speed:{value:1},tint:{value:new T.Color(color)},size:{value:path.getLength()}}
 const m=new T.ShaderMaterial({transparent:true,depthTest:!overlay,depthWrite:false,uniforms,
 vertexShader:'varying float u;void main(){u=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying float u;uniform float at,speed,size;uniform vec3 tint;
 void main(){
  float f=fract((u*size-at*speed)*.79);
  float a=smoothstep(.45,.98,f);
  gl_FragColor=vec4(mix(tint,vec3(1.),.9*a*a),.44+.55*a);
  #include <colorspace_fragment>
 }`})
 const obj=new T.Mesh(new T.TubeGeometry(path,130,r,8,false),m)
 obj.renderOrder=7;group.add(obj)
 const marker=new T.InstancedMesh(new T.ConeGeometry(r*2.7,r*7,8),material(color),Math.max(2,Math.floor(path.getLength()/1.76)))
 marker.material.depthTest=!overlay;marker.material.transparent=true;marker.renderOrder=8;marker.frustumCulled=false;group.add(marker)
 const dummy=new T.Object3D(),up=V(0,1,0)
 let progress=0
 return (dt,speed,newPoints)=>{
  if(newPoints){
   path.points=newPoints.map(p=>V(...p))
   path.updateArcLengths()
   uniforms.size.value=path.getLength()
   obj.geometry.dispose()
   obj.geometry=new T.TubeGeometry(path,130,r,8,false)
  }
  obj.visible=marker.visible=Math.abs(speed)>.001
  if(!obj.visible)return
  progress+=dt*speed/path.getLength()
  uniforms.at.value=progress*path.getLength()
  for(let i=0;i<marker.count;i++){
   const u=T.MathUtils.euclideanModulo(progress+i/marker.count,1)
   dummy.position.copy(path.getPointAt(u))
   dummy.quaternion.setFromUnitVectors(up,path.getTangentAt(u).multiplyScalar(Math.sign(speed)))
   dummy.updateMatrix();marker.setMatrixAt(i,dummy.matrix)
  }
  marker.instanceMatrix.needsUpdate=true
 }
}
export function effects(){
 const groups=['safe','comfort','green','smart'].map(name=>{const g=new T.Group();g.name=name;g.visible=false;scene.add(g);return g})
 const [safety,comfort,green,smart]=groups
 const rings=[0,1,2].map(()=>{
  const m=material(0xff5747);m.transparent=true;m.depthWrite=false
  const o=new T.Mesh(new T.RingGeometry(.968,1,96),m)
  o.rotation.x=-Math.PI/2;safety.add(o);return o
 })
 const locator=new T.Mesh(new T.OctahedronGeometry(.083),material(0xff7157))
 locator.scale.y=1.65;safety.add(locator)
 const beacon=new T.PointLight(0xff3726,0,3.2,1.5)
 scene.add(beacon)
 let stage=0
 const breeze=Array.from({length:4},(_,i)=>line(comfort,breezePath(i,stage),0x42ffe1,.014,false))
 const vents=[-1,0,1].map(i=>line(comfort,[[-1.45+i*.65,3.31,-3.284],[-1.32+i*.58,2.7,-3.14],[-1.12+i*.52,2.11,-2.88],[-.97+i*.54,1.85,-1.65],[.53+i*.8,1.5,-.13]],0x75cfff,.015,false))
 const hub=[6.1,1.7,-6.55]
 const solar=line(green,[[9.52,7.89,-1],[9.52,7.9,-5.88],[9.47,7.58,-6.54],[9.47,2.3,-6.62],[9,1.7,-6.63],hub],0xffc052,.044,true)
 const storage=line(green,[hub,[4.84,1.7,-6.68],[4.84,.51,-6.8]],0x70ffe2,.049,true)
 const utility=line(green,[[1.2,.12,-10.1],[1.2,.14,-7.2],[1.2,1.73,-6.66],hub],0xbabaff,.041,true)
 const load=line(green,[hub,[6.15,1.8,-4.1],[4.85,2.4,-3.4],[1.82,2.41,-3.39],[.5,2.3,-4.5]],0xfffbdd,.039,true)
 for(const [p,c] of [[hub,0xffdf82],[[9.52,7.89,-1],0xffc052],[[4.84,.51,-6.8],0x70ffe2],[[1.2,.12,-10.1],0xbabaff],[[.5,2.3,-4.5],0xfffbdd]]){
  const m=material(c);m.depthTest=false;m.transparent=true
  const ball=new T.Mesh(new T.SphereGeometry(.135,16,12),m);ball.position.set(...p);ball.renderOrder=9;green.add(ball)
 }
 // Project a procedural night landscape on the cinema's actual screen.
 const screen=new T.Mesh(new T.PlaneGeometry(3.394,1.906),new T.ShaderMaterial({
 uniforms:{time:{value:0}},
 vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec2 p;uniform float time;
 void main(){
  float t=time*.18,x=p.x*5.;
  vec3 col=mix(vec3(.94,.43,.24),vec3(.021,.067,.22),p.y);
  float dist=length((p-vec2(.68,.62))*vec2(1.78,1.));
  col+=vec3(1.,.84,.54)*(1.-smoothstep(.113,.116,dist));
  for(int i=0;i<4;i++){
   float n=float(i),u=x+t*(1.+n*.38)+n*19.;
   float ridge=.48-.087*n+.089*sin(2.4*u)+.026*cos(7.*u)+.014*sin(17.*u);
   if(p.y<ridge)col=mix(vec3(.15,.18,.38),vec3(.012,.024,.067),n/3.);
  }
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
 }`}))
 screen.position.set(10.469,1.73,.059);smart.add(screen)
 function select(k){
  beacon.intensity=0
  for(const g of groups)g.visible=g.name===k
  for(const o of actuators.values()){o.rotation.x=0;o.userData.setCurtain?.(0)}
  renderer.shadowMap.needsUpdate=true
 }
 function actuate(target,dt){
  let update=false
  for(const [id,g] of actuators){
   const window=id.startsWith('COMFORT')
   const current=window?g.rotation.x:g.userData.open
   const end=window?target.window*maxWindowAngle:Number(target.curtain)
   if(current===end)continue
   const next=Math.abs(current-end)<.0001?end:T.MathUtils.damp(current,end,5,dt)
   if(window)g.rotation.x=next
   else g.userData.setCurtain(next)
   update=true
  }
  if(update)renderer.shadowMap.needsUpdate=true
 }
 return {select,actuate,
  safe(s,person){
   const col=s.stage===1?0xff524c:s.stage===2?0xffcc78:0x89f0cd
   const p=person.position
   rings.forEach((ring,i)=>{
    const phase=(s.time*.64+i/3)%1
    ring.position.set(p.x,p.y+.024,p.z);ring.material.color.setHex(col)
    ring.scale.setScalar(s.stage===1?.42+1.28*phase:.48)
    ring.material.opacity=s.stage===1?1-phase:i===0?.96:0
   })
   locator.material.color.setHex(col);locator.rotation.y=s.time*1.7
   locator.position.set(p.x,p.y+1.95+.042*Math.sin(s.time*3),p.z)
   beacon.position.set(p.x+.46,p.y+1.1,p.z+.6)
   beacon.intensity=s.stage===1?3+2.8*Math.sin(s.time*6):0
  },
  air(s,dt){
   const angle=Math.min(...['L','R'].map(k=>actuators.get('COMFORT.WINDOW.'+k).rotation.x))
   // The doors move after the lab update. On closing use the smaller requested
   // aperture immediately so the current arrows can never cross the next leaf.
   const patio=Math.min(s.window,...['W','E'].map(k=>doors.get('COMFORT.PATIO.'+k).userData.open))
   const next=breezeStage(angle,patio)
   breeze.forEach((f,i)=>f(dt,s.window&&doors.get('DOOR.11').userData.open>.97?angle/maxWindowAngle*1.9:0,next===stage?null:breezePath(i,next)))
   stage=next
   vents.forEach(f=>f(dt,s.fan?1.4:0))
  },
  energy(dt,p){
   const rate=n=>Math.abs(n)<.002?0:Math.sign(n)*(.67+.34*Math.abs(n))
   solar(dt,rate(p.solar));storage(dt,rate(p.battery));utility(dt,rate(p.utility));load(dt,rate(p.solar+p.utility-p.battery))
  },
  smart(s,dt){
   comfort.visible=true
   breeze.forEach(f=>f(dt,0));vents.forEach(f=>f(dt,s.fan?1.4:0))
   screen.visible=s.cinema;screen.material.uniforms.time.value=s.time}
 }
}
