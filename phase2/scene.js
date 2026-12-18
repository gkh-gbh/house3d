import * as T from 'three'
import {horizon,finishes,lightAtlas,tagSurfaces,haloes} from './atelier.js'
import {landscape} from './landscape.js'
import {decor} from './decor.js'
import {suiteCentre,curtainStretch} from './motion.js'
import {installPrivacy} from './privacy.js'
export {privacyBlocks} from './privacy.js'
export let privacy
let garden,styling
const lights={value:null}
import {Reflector} from 'three/addons/objects/Reflector.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const V=(...p)=>new T.Vector3(...p)
const noise=`
float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float grain(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
`
export const scene=new T.Scene(),camera=new T.PerspectiveCamera(44,1,.055,390)
const canvas=document.querySelector('#scene')
export const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:true})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate=false
renderer.info.autoReset=false
renderer.toneMapping=T.ACESFilmicToneMapping
let fullScale=1,pressure=0,samples=0,windowMs=0,headroom=0
// Only the 3D drawing buffer scales. UI layout, picking and physics stay in CSS pixels/metres.
export function adaptFrame(ms){
 if(ms<=0||ms>900){samples=windowMs=headroom=0;return}
 windowMs+=ms;samples++
 if(windowMs<1250)return
 const fps=samples*1000/windowMs
 samples=windowMs=0
 const from=pressure
 if(fps<25){pressure=Math.min(2,pressure+1);headroom=0}
 else if(fps>47){
  if(++headroom>=3){pressure=Math.max(0,pressure-1);headroom=0}
 }else headroom=0
 if(pressure===from)return
 renderer.setPixelRatio(fullScale*[1,.82,.65][pressure])
}
export function resize(){
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
 fullScale=Math.min(devicePixelRatio,1.6,Math.sqrt(2700000/(innerWidth*innerHeight)))
 renderer.setPixelRatio(fullScale*[1,.82,.65][pressure])
 renderer.setSize(innerWidth,innerHeight,false)
}
resize()
const sun=new T.DirectionalLight(),ambient=new T.HemisphereLight()
Object.assign(sun.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:1,far:94})
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
sun.shadow.normalBias=.021;sun.shadow.bias=-.00012
sun.target.position.z=3
scene.add(sun,sun.target,ambient)
const interior={value:new T.Vector3(1,.89,.73)},focusLight={value:new T.Vector4(0,0,0,0)},dusk={value:1},cut={value:50},time={value:0}
const sky=new T.Mesh(new T.SphereGeometry(315,38,23),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,uniforms:{dusk,cut},
 // An infinite sky. Use the same world-space sightline as the outer hills,
 // including when rendering from the pool's virtual reflection camera.
 vertexShader:`varying vec3 ray;void main(){
  ray=position;
  gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
 }`,
 fragmentShader:noise+horizon+`
 varying vec3 ray;uniform float dusk,cut;
 void main(){
 vec3 d=normalize(ray);vec3 col=atmosphere(d,dusk);
 if(cut<10.) col=mix(vec3(.032,.051,.069),vec3(.112,.167,.192),max(.0,1.-1.85*length(d.xz+vec2(0.,.32))));
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`
}))
sky.frustumCulled=false;scene.add(sky)
const mirror=new Reflector(new T.PlaneGeometry(16.46,6.075),{textureWidth:1024,textureHeight:640,clipBias:.001,multisample:0})
mirror.rotation.x=-Math.PI/2;mirror.position.set(0,-.146,14.074)
const water=mirror.material
water.uniforms.tick=time;water.uniforms.dusk=dusk
water.vertexShader='varying vec2 st;\n'+water.vertexShader.replace('vUv = textureMatrix','st=uv;vUv = textureMatrix')
water.fragmentShader=noise+'varying vec2 st; uniform float tick,dusk;\n'+water.fragmentShader.replace(/vec4 base = texture2DProj[\s\S]*?1\.0 \);/,`
 vec2 p=st*vec2(39.,19.);
 float a=grain(p+vec2(tick*.31,tick*.42)),b=grain(3.1*p+vec2(tick*.52,-tick*.4));
 float rip=.54*a+.29*b+.17*grain(p*vec2(6.,13.)-.44*tick);
 vec2 uv=vUv.xy/vUv.w+vec2(.009*(a-.5),.028*(rip-.5));
 vec3 reflection=texture2D(tDiffuse,clamp(uv,.002,.998)).rgb;
 float band=exp(-min(st.y,1.-st.y)*32.);
 vec3 deep=mix(vec3(.006,.302,.36),vec3(.004,.166,.20),dusk);
 float caustics=pow(max(0.,1.-abs(rip-.51)*3.9),7.);
 float spots=exp(-20.*pow(abs(fract(st.x*6.)-.5),2.))*exp(-st.y*4.);
 vec3 pool=deep*(.53+rip*.91+.48*caustics)+vec3(.042,.58,.55)*(band*.66+spots*1.1);
 gl_FragColor=vec4(mix(pool,reflection,.32+.23*st.y)+vec3(.48,.69,.81)*smoothstep(.75,.89,rip),1.);`)
scene.add(mirror)
const reflect=mirror.onBeforeRender
let last=''
mirror.onBeforeRender=function(...args){
 const key=args[2].matrixWorld.elements.join(',')+camera.aspect+dusk.value+cut.value+camera.fov+Array.from(doors.values(),d=>d.userData.open).join(':')
 if(key!==last){last=key;reflect.apply(this,args)}
}
// Render only mirrors in the camera's current room, once per coplanar pair.
const roomMirrors=[]
for(const [x,y,z,wide] of [[7.685,5.365,-3.525,true],[9.796,5.523,-.957,false],[9.796,5.523,-1.947,false]]){
 const face=new Reflector(wide?new T.PlaneGeometry(1.49,2.704):new T.CircleGeometry(.356,48),{color:0x777677,textureWidth:1024,textureHeight:640,multisample:0})
 face.rotation.y=Math.PI/2;face.position.set(x,y,z)
 const update=face.onBeforeRender
 face.onBeforeRender=function(...args){
  if(args[2]!==camera)return
  const pool=mirror.visible
  mirror.visible=false
  const enabled=roomMirrors.map(r=>r.visible)
  roomMirrors.forEach(r=>r.visible=false)
  try{update.apply(this,args)}finally{
   roomMirrors.forEach((r,i)=>r.visible=enabled[i])
   mirror.visible=pool
  }
 }
 roomMirrors.push(face);scene.add(face)
}
const contact={value:null}
function groundMap(items){
 // Bake soft contact around furniture feet and skirting on two floors.
 const c=document.createElement('canvas');c.width=1024;c.height=2048
 const ctx=c.getContext('2d')
 ctx.fillStyle='white';ctx.fillRect(0,0,1024,2048)
 for(const item of items){
  let {lo,hi}=item
  if(hi.y-lo.y<.055||hi.x-lo.x>9||hi.z-lo.z>12||item.col.startsWith('E '))continue
  for(const h of [0,3.8]){
   if(lo.y>h+.22||hi.y<h+.05||lo.y<h-.7)continue
   let x=(lo.x+16)*32,y=(lo.z+12)*32+(h?1024:0)
   ctx.fillStyle='rgba(0,0,0,.48)';ctx.fillRect(x,y,Math.max(3,(hi.x-lo.x)*32),Math.max(3,(hi.z-lo.z)*32))
  }
 }
 const blur=c.cloneNode();let b=blur.getContext('2d');b.fillStyle='white';b.fillRect(0,0,1024,2048)
 b.filter='blur(4px)';b.drawImage(c,0,0);b.filter='blur(1px)';b.globalAlpha=.38;b.drawImage(c,0,0)
 const t=new T.CanvasTexture(blur);t.flipY=false;return t
}
function surface(type,land){
 const transparent=type==='glass'
 const m=new T.MeshLambertMaterial({vertexColors:true,transparent,opacity:.14,depthWrite:!transparent})
 m.customProgramCacheKey=()=>type+land
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{dusk,cut,lights,contact,interior,focusLight})
  s.vertexShader='attribute float finish; varying float vFinish;varying vec3 wp;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vFinish=finish;wp=(modelMatrix*vec4(position,1.)).xyz;')
  s.fragmentShader='varying float vFinish;uniform sampler2D lights;varying vec3 wp;uniform float cut,dusk;uniform sampler2D contact;uniform vec3 interior;uniform vec4 focusLight;\n'+noise+s.fragmentShader
  s.fragmentShader=s.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n if(wp.y>cut || (cut<10. && wp.z< -6.01)) discard;')
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
  vec3 N=inverseTransformDirection(normal,viewMatrix);
  vec3 V=normalize(cameraPosition-wp);
  float fres=pow(1.-abs(dot(N,V)),3.);
  vec2 uv=abs(N.y)>.68?wp.xz:vec2(abs(N.x)>.65?wp.z:wp.x,wp.y);
  float inner=(1.-smoothstep(5.9,6.6,abs(wp.x)-7.))*(1.-smoothstep(6.,7.,-wp.z))*(1.-smoothstep(5.,9.,wp.z));
  float ceiling=step(3.6,wp.y);
  vec2 grid=fract(wp.xz/4.+.5)-.5;
  float fill=.28+.12*N.y;
  vec3 base=diffuseColor.rgb;
  vec2 tc=(wp.xz+vec2(16.,12.))/64.;
  tc.y+=ceiling*.5;
  float litMap=0.;
  if(abs(wp.x)<15.9&&wp.z>-11.9&&wp.z<19.9)
    litMap=mix(texture2D(lights,tc).r,texture2D(lights,tc+vec2(.5,0.)).r,smoothstep(.11,3.13,wp.y-ceiling*3.8));
  float autoLight=focusLight.w*exp(-.23*dot(wp-focusLight.xyz,wp-focusLight.xyz));
  outgoingLight+=base*interior*(inner*fill+litMap*1.22*vec3(1.,.85,.66))+base*autoLight*vec3(1.,.74,.42);
  outgoingLight*=1.-inner*(.23*dusk+.082)*(1.-min(1.,litMap));
  float edge=1.-smoothstep(.0,.43,abs(wp.y-3.6));
  outgoingLight+=vec3(1.,.49,.17)*edge*.18*base;
  if(abs(N.y)>.65 && abs(wp.x)<15.9 && abs(wp.z)<11.95){
   vec2 cuv=(wp.xz+vec2(16.,12.))/32.;cuv.y=(cuv.y+ceiling)*.5;
   float ground=1.-smoothstep(.035,.19,abs(wp.y-ceiling*3.8));
   outgoingLight*=mix(1.,texture2D(contact,cuv).r,ground);
  }
  ${finishes}
  ${type==='lit'?'outgoingLight=base*(mix(1.8,5.7,dusk)*interior/vec3(1.,.89,.73)+autoLight*2.);':''}
  ${type==='metal'?`
    vec3 tint=id==7.?vec3(1.,.682,.283):vec3(.68,.75,.84);
    float glint=pow(abs(sin(R.y*8.2+.7)),14.)*.56+pow(max(0.,dot(R,normalize(vec3(-1.,.55,.38)))),23.);
    outgoingLight=outgoingLight*vec3(.63,.67,.71)+tint*(env*(.21+.36*fres)+glint)*((id==7.)?1.:(id==8.?.094:.18));
   `:''}
  ${transparent?'outgoingLight=env*.77+vec3(.043,.097,.114);diffuseColor.a=.105+.55*fres+.11*reflection;':''}
  ${land?'outgoingLight=mix(outgoingLight, mix(vec3(.54,.74,.89),vec3(.252,.256,.347),dusk),smoothstep(27.,132.,length(wp.xz))*.88);':''}
  #include <opaque_fragment>`)
 }
 return m
}
export const items=[],batches=[],doors=new Map(),actuators=new Map()
export let meta

// Keep one draw call per curtain material. Deindex just the hooks into a
// small, independent buffer so no unrelated mesh or picking index changes.
function prepareCurtain(group){
 const anchor=group.position.x
 const parts=group.children.flatMap(o=>o.userData.parts)
 const reach=Math.max(...parts.filter(p=>p.name.startsWith('Linen fold')).map(p=>
  Math.max(Math.abs(p.lo.x-anchor),Math.abs(p.hi.x-anchor))))
 const transforms=group.children.map(obj=>{
  if(!obj.userData.parts[0].name.startsWith('Hook'))return stretch=>{
   obj.scale.x=stretch
   obj.position.x=-anchor*stretch
  }
  const geometry=obj.geometry=obj.geometry.toNonIndexed()
  const pos=geometry.attributes.position,rest=pos.array.slice()
  pos.setUsage(T.DynamicDrawUsage)
  return stretch=>{
   for(const part of obj.userData.parts){
    const dx=((part.lo.x+part.hi.x)*.5-anchor)*(stretch-1)
    for(let i=part.start*3;i<part.end*3;i++)pos.setX(i,rest[i*3]+dx)
   }
   pos.needsUpdate=true
   geometry.computeBoundingSphere()
   geometry.computeBoundingBox()
  }
 })
 group.userData.setCurtain=t=>{
  group.userData.open=t
  const stretch=curtainStretch(anchor,reach,t)
  for(const apply of transforms)apply(stretch)
 }
}
export async function load(){
 const [glb,info]=await Promise.all([new GLTFLoader().loadAsync(window.atriumFiles?.['villa.glb']??'./villa.glb'),fetch(window.atriumFiles?.['index.json']??'./index.json').then(x=>x.json())])
 meta=info
 for(const mesh of [...glb.scene.children]){
  const [layer,type]=mesh.name.split('_'),geo=mesh.geometry
  const records=info.groups[mesh.name];let start=0
  mesh.material=surface(type,layer==='land');mesh.castShadow=!['glass','lit','pool'].includes(type)&&layer!=='land'
  mesh.receiveShadow=true;mesh.userData={layer,type,parts:[]}
  for(const [end,name,col,mat,id,a,b] of records){
   const part={start,end,name,col,mat,id,lo:V(...a),hi:V(...b),mesh,slider:name==='Glazing.038'}
   mesh.userData.parts.push(part);items.push(part);start=end
  }
  if(start*3!==geo.index.count)throw Error('三角面索引不匹配')
  tagSurfaces(mesh);batches.push(mesh);scene.add(mesh)
 }
 contact.value=groundMap(items);lights.value=lightAtlas(items)
 // Keep moving leaves as rigid batches. Rebase only their indices, preserving pick IDs.
 for(const mesh of batches.slice()){
  const parts=mesh.userData.parts
  const groups=new Map()
  for(const p of parts){
   const key=/^(COMFORT\.WINDOW|SMART\.CURTAIN)\.[LR]$/.test(p.id)?p.id:p.slider?'SUITE.SLIDE':(p.id.startsWith('DOOR.')||p.id==='CHILD.VENT'||/^COMFORT.PATIO.[EW]$/.test(p.id))?p.id:info.devices[p.id]?.parent||''
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(p)
  }
  if(groups.size===1&&groups.has(''))continue
  const src=mesh.geometry
  for(const [key,list] of groups){
   const g=new T.BufferGeometry();g.attributes={...src.attributes}
   let idx=[],count=0
   const obj=key?new T.Mesh(g,mesh.material):mesh
   for(const p of list){
    const data=src.index.array.subarray(p.start*3,p.end*3)
    for(const j of data)idx.push(j)
    p.start=count;p.end=count+=data.length/3;p.mesh=obj
   }
   g.setIndex(idx);obj.geometry=g;obj.userData={...mesh.userData,parts:list}
   if(key){
    const [x,y,z]=key==='SUITE.SLIDE'?[suiteCentre,-5.9,3.8]:info.devices[key].position
    const registry=/^(COMFORT\.WINDOW|SMART\.CURTAIN)/.test(key)?actuators:doors
    let d=registry.get(key)
    if(!d){d=new T.Group();d.position.set(x,z,-y);d.userData.closed=d.position.clone();d.userData.open=0;registry.set(key,d);scene.add(d)}
    obj.position.copy(d.position).negate();obj.castShadow=mesh.castShadow;obj.receiveShadow=true;d.add(obj);batches.push(obj)
   }
  }
 }
 for(const [id,g] of actuators)if(id.startsWith('SMART.CURTAIN.'))prepareCurtain(g)
 garden=landscape(scene,items,dusk,time,noise+horizon);styling=decor(scene,items,dusk,time);styling.add(haloes(items,dusk,interior))
 privacy=installPrivacy(batches,{cut,dusk,noise,horizon},()=>draw(performance.now()))
 setLayer(0);lighting(true)
}
export function lighting(eve){
 if(eve)interior.value.set(1.56,.90,.48)
 else interior.value.set(1,.89,.73)
 focusLight.value.w=0
 dusk.value=eve?1:0
 ambient.color.set(eve?0xb3c6f5:0xfffbf0);ambient.groundColor.set(eve?0x9e8c88:0xe5cbbb)
 ambient.intensity=eve?1.09:1.89
 sun.position.set(-27,eve?14:34,26);sun.color.set(eve?0xffbb82:0xffefda);sun.intensity=eve?2.08:2.59
 renderer.toneMappingExposure=eve?1.03:1.02
 renderer.shadowMap.needsUpdate=true
}
const caps=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({color:0x594938}),650)
caps.frustumCulled=false;scene.add(caps)
function capWalls(floor,level){
 caps.count=0;caps.visible=!!floor
 if(!floor)return
 const temp=new T.Object3D()
 for(const {name,lo,hi,mesh,mat} of items){
  if(!mesh.visible||lo.y>=level||hi.y<=level||hi.z<-6.01)continue
  if(!/^(Wall|Lintel|Stone core|Travertine pier|Travertine monolith|Mullion|Jamb|West column|Cabinet|Display wall|Fridge|Closet|Mirror support|Mirror wall|Soffit|Headboard|Cinema panel|Stile|Sill|Console|Vein cut slab|Panel|Vanity|Tank|Island|Door|Privacy return|Silver|Speaker|Brushed steel|Library (wall|frame|bookcase|cabinet|shelf))$/.test(name.split('.')[0]))continue
  temp.position.set((lo.x+hi.x)/2,level-.005,(lo.z+hi.z)/2)
  temp.scale.set(hi.x-lo.x,.011,hi.z-lo.z);temp.updateMatrix()
  caps.setMatrixAt(caps.count,temp.matrix)
  caps.setColorAt(caps.count++,new T.Color(/Wall|Library wall|Stone|pier|Lintel|monolith/.test(name)?0xffffff:0xd7c8b7))
 }
 caps.instanceMatrix.needsUpdate=true;if(caps.instanceColor)caps.instanceColor.needsUpdate=true
}
export function setLayer(floor,level=floor===1?1.55:5.35){
 cut.value=floor?level:180
 garden.visible=styling.visible=!floor
 mirror.visible=!floor
 for(const mesh of batches){
  const {layer,type}=mesh.userData
  mesh.visible=type!=='pool'&&(!floor||(['base','upper','yard'].includes(layer)&&!(floor===1&&layer==='upper')))
  if(floor&&layer==='yard')mesh.visible=false
  mesh.castShadow=!floor&&!['glass','lit','pool'].includes(type)&&layer!=='land'
 }
 capWalls(floor,level);renderer.shadowMap.needsUpdate=true;last=''
}
export function draw(t){
 if(privacy?.sync()){
  renderer.shadowMap.needsUpdate=true
  last='' // The cached pool reflection also contains the affected glazing.
 }
 const {x,y,z}=camera.position
 const upstairs=cut.value>10&&y>3.8&&y<7.2&&z<=.44&&z>=-5.8
 roomMirrors.forEach((m,i)=>m.visible=upstairs&&(i?x>9.73&&x<12.9:x>7.55&&x<9.53))
 mirror.visible=cut.value>10&&!upstairs
 time.value=t/1000;renderer.info.reset();renderer.render(scene,camera)
}

// The same sun, indoor lights and architectural meshes serve all four demonstrations.
export function daylight(hour,cloud=0){
 const a=(hour-6)*Math.PI/12,alt=Math.max(0,Math.sin(a))
 dusk.value=1-Math.min(1,alt*2.4)
 sun.position.set(36*Math.cos(a),5+38*alt,14)
 sun.color.set(0xffc486).lerp(new T.Color(0xfff4de),alt)
 sun.intensity=(.12+3.05*alt)*(1-cloud*.81)
 ambient.color.set(0x97acda).lerp(new T.Color(0xfffaff),alt)
 ambient.groundColor.set(0x9a8890).lerp(new T.Color(0xead3be),alt)
 ambient.intensity=.86+1.22*alt
 interior.value.setScalar(.68+.26*dusk.value)
 renderer.toneMappingExposure=1.03
 renderer.shadowMap.needsUpdate=true
}
export function roomLight(gain,warmth,person){
 interior.value.set(1.18+.42*warmth,.99-.19*warmth,.99-.61*warmth).multiplyScalar(gain)
 ambient.intensity=.44+.91*gain
 sun.intensity=.29+.45*gain
 renderer.toneMappingExposure=.77+.29*gain
 if(person)focusLight.value.set(person.x,person.y+.45,person.z,.85)
 else focusLight.value.w=0
}
