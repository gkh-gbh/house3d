import * as T from 'three'
import {artworkCentre} from './motion.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Original prints: warm mist over a mountain lake, and a two-panel collage.
// Draw once so details are stable while the camera moves.
function print(w,h,paint) {
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d')
 paint(ctx)
 const tex=new T.CanvasTexture(canvas)
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 return tex
}
function horizon(c) {
 const g=c.createLinearGradient(0,0,0,576)
 g.addColorStop(0,'#565b64');g.addColorStop(.45,'#d99c66');g.addColorStop(.63,'#fce1a9')
 g.addColorStop(1,'#745146')
 c.fillStyle=g;c.fillRect(0,0,1024,576)
 c.fillStyle='#fff0bd';c.beginPath();c.arc(383,202,73,0,Math.PI*2);c.fill()
 for(let i=0;i<7;i++){
  const y=215+i*44
  const mist=c.createLinearGradient(0,y-50,0,y+90)
  mist.addColorStop(0,['#c8804f','#9f5944','#7c4740','#493d3a','#263637','#14292a','#0c2023'][i])
  mist.addColorStop(1,i<3?'#ffdaa7':'#6e7368')
  c.fillStyle=mist;c.beginPath();c.moveTo(0,576)
  for(let x=0;x<=1024;x++){
   const t=.007*x+4.9*i
   c.lineTo(x,y+47*Math.sin(t)+12*Math.cos(4.3*t)+6*Math.sin(7.3*t)+3*Math.sin(29.5*t)+1.3*Math.sin(85*t))
  }
  c.lineTo(1024,576);c.fill()
 }
 c.strokeStyle='#47332c';c.lineWidth=2
 for(const [x,y] of [[695,148],[723,156],[651,173]]){
  c.beginPath();c.moveTo(x-11,y-5);c.quadraticCurveTo(x-3,y-5,x,y)
  c.quadraticCurveTo(x+6,y-7,x+13,y-4);c.stroke()
 }
}
function collage(c){
 c.fillStyle='#eee3ce';c.fillRect(0,0,1024,768)
 c.fillStyle='#b45e40';c.beginPath();c.arc(338,300,201,0,Math.PI*2);c.fill()
 c.fillStyle='#20332f';c.beginPath();c.moveTo(0,266)
 c.bezierCurveTo(363,709,559,189,1024,648);c.lineTo(1024,768);c.lineTo(0,768);c.fill()
 c.fillStyle='#ba915a';c.beginPath();c.arc(763,151,91,0,Math.PI*2);c.fill()
 for(let j=0;j<20;j++){
  c.strokeStyle=j%4===0?'#bd9769':'#e4c48b';c.lineWidth=2.6
  c.beginPath();c.moveTo(117+j*12,768)
  c.bezierCurveTo(79+j*12,221,947,585+j*14,930+j*12,0);c.stroke()
 }
 let seed=732
 const r=()=>{seed=(seed*48271)%2147483647;return seed/2147483647}
 for(let i=0;i<23000;i++){
  c.fillStyle=i%2?'#ffffff20':'#2d1b181c'
  c.fillRect(r()*1024,r()*768,1.5,1+r()*10)
 }
}

export function decor(scene,items,dusk,time) {
 const group=new T.Group();group.name='Atelier';scene.add(group)
 const tau=Math.PI*2,brass=0xe1ac62,paper=0xf8ecd5,ink=0x17201f,forest=0x21433c
 const pieces=[],clear=[]
 function put(geo,c,x,y,z,tilt=0,yaw=0,roll=0){
  geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt,yaw,roll,'YXZ')))
  geo.translate(x,y,z)
  const count=geo.attributes.position.count
  const rgb=new T.Color(c),a=new Float32Array(count*3)
  for(let i=0;i<count;i++)rgb.toArray(a,i*3)
  geo.setAttribute('color',new T.BufferAttribute(a,3))
  ;(c===null?clear:pieces).push(geo)
 }
 const box=(c,x,y,z,w,h,d,yaw=0)=>put(new T.BoxGeometry(w,h,d),c,x,y,z,0,yaw)
 const lathe=(c,x,y,z,profile,sides=20)=>put(new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),sides),c,x,y,z)
 const disk=(c,x,y,z,r,h)=>put(new T.CylinderGeometry(r,r,h,24),c,x,y+h/2,z)
 const ring=(c,x,y,z,r,t)=>put(new T.TorusGeometry(r,t,5,32),c,x,y,z,Math.PI/2)
 function stem(c,a,b,r){
  const diff=b.clone().sub(a)
  const geo=new T.CylinderGeometry(r*.8,r,diff.length(),6)
  geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),diff.normalize()))
  const mid=b.clone().lerp(a,.5);put(geo,c,mid.x,mid.y,mid.z)
 }
 function panel(x,y,z,w,h,rotation,material){
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),material)
  mesh.position.set(x,y,z);mesh.rotation.y=rotation;mesh.receiveShadow=true
  group.add(mesh)
 }
 // The TV's decorative mode and the print in the primary suite.
 panel(2.931,1.904,.491,2.72,1.508,-Math.PI/2,new T.MeshBasicMaterial({map:print(1024,576,horizon),toneMapped:false}))
 for(const d of [-1,1]){
  // West of the bathroom door pocket, leaving the smart panel accessible.
  const x=artworkCentre+.345*d
  box(ink,x,5.44,-.135,.646,1.028,.05)
  box(brass,x,5.44,-.106,.636,1.018,.009)
  box(paper,x,5.44,-.100,.618,1,.004)
  const map=print(512,768,c=>{if(d>0)c.translate(-512,0);collage(c)})
  panel(x,5.44,-.096,.552,.89,0,new T.MeshLambertMaterial({map,emissiveMap:map,emissive:0xe1cbb1,emissiveIntensity:.49}))
 }
 // Firelight is restricted to the built-in linear hearth.
 panel(2.944,.68,.491,2.73,.38,-Math.PI/2,new T.ShaderMaterial({
  uniforms:{t:time,dusk},
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 v; uniform float t,dusk;
  float hash(vec2 a){vec3 p=fract(a.xyx*.1031);p+=dot(p,p.yzx+33.3);return fract((p.x+p.y)*p.z);}
  float noise(vec2 p){
   vec2 a=floor(p),k=fract(p);k=k*k*(3.-2.*k);
   return mix(mix(hash(a),hash(a+vec2(1.,0.)),k.x),mix(hash(a+vec2(0.,1.)),hash(a+1.),k.x),k.y);
  }
  void main(){
   vec2 p=vec2(32.*v.x,2.4*v.y-2.15*t);
   p.x+=1.8*v.y*(noise(.62*p)-.5);
   float u=.72*noise(p)+.28*noise(p*3.5);
   float a=smoothstep(0.,.07,min(v.x,1.-v.x))*smoothstep(.03,.16,v.y);
   float f=a*max(0.,1.33*u+.13-1.3*v.y);
   vec3 col=vec3(.017,.013,.012)+vec3(.45,.08,.005)*a*exp(-5.*v.y);
   col+=(.4+.8*dusk)*vec3(4.*f,3.5*f*f,1.2*f*f*f);
   gl_FragColor=vec4(col,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
 }))
 function books(x,y,z){
  for(const [i,w,h,d,c,angle] of [[0,.296,.031,.214,forest,-.08],[1,.263,.024,.191,0xd2a573,.07]]){
   const cy=y+i*.031+h/2
   box(paper,x,cy,z,w-.009,h-.003,d-.007,angle)
   for(const s of [-1,1])box(c,x,cy+s*(h-.002)*.5,z,w,.002,d,angle)
   box(c,x-Math.cos(angle)*w*.495,cy,z+Math.sin(angle)*w*.495,.006,h,d,angle)
  }
 }
 function reed(x,y,z){
  lathe(0x7a4930,x,y,z,[[0,0],[.057,0],[.057,.078],[.051,.09],[.024,.098],[.024,.12],[.011,.12]])
  disk(brass,x,y+.107,z,.026,.018)
  disk(ink,x,y+.125,z,.015,.002)
  for(let i=-3;i<=3;i++){
   const a=new T.Vector3(x+.002*i,y+.123,z)
   stem(0xd2a768,a,new T.Vector3(x+.028*i,y+.329-.005*i*i,z+.043*Math.sin(i*4)),.0027)
  }
 }
 function coffee(x,y,z){
  disk(paper,x,y,z,.087,.009);ring(brass,x,y+.01,z,.081,.002)
  lathe(paper,x,y+.009,z,[[0,0],[.027,0],[.031,.009],[.046,.048],[.046,.064],[.042,.064],[.04,.05]])
  put(new T.TorusGeometry(.021,.004,5,14),paper,x+.046,y+.048,z)
  disk(0x542512,x,y+.059,z,.041,.001)
 }
 books(.909,.525,1.19);coffee(.877,.525,1.445)
 books(8.507,4.243,1.926);coffee(8.769,4.243,1.926)
 reed(11.94,4.395,4.234)
 books(11.94,4.395,1.251)
 for(const z of [4.1965,1.2635]){
  for(const h of [3.858,4.18,4.349])ring(brass,11.963,h,z,.253,.004)
 }
 // Extend the original flower buds with petals, sepals and tapered leaves.
 const vases=items.filter(p=>p.name.split('.')[0]==='Ceramic').map(p=>p.lo.clone().lerp(p.hi,.5))
 for(const p of items.filter(p=>p.name.split('.')[0]==='Bud' && p.hi.y-p.lo.y>.1)){
  const {x,y,z}=p.lo.clone().lerp(p.hi,.5)
  const vase=vases.find(v=>Math.hypot(v.x-x,v.z-z)<.22 && y>v.y && y-v.y<.75)
  if(!vase)continue
  for(let i=0;i<6;i++){
   const a=tau*i/6
   put(new T.SphereGeometry(1,7,5).scale(.034,.053,.011),[0xf4c8ad,0xeeb692,0xfcdbbe][i%3],x+.044*Math.sin(a),y-.003+i*.001,z+.044*Math.cos(a),.42,a)
  }
  const a=Math.atan2(x-vase.x,z-vase.z)
  const base=vase.y+.127
  const dx=(x-vase.x)*.55,dz=(z-vase.z)*.55
  const blade=new T.SphereGeometry(1,7,5).scale(.026,.084,.006).translate(0,.079,0)
  put(blade,0x648548,vase.x+dx,(y+base)*.5,vase.z+dz,1.19,a)
 }
 function goblet(x,y,z){
  disk(0xd9c9af,x,y,z,.038,.003)
  disk(brass,x,y+.003,z,.0035,.096)
  lathe(null,x,y+.095,z,[[.003,0],[.028,.009],[.043,.027],[.046,.049],[.038,.106]],16)
  ring(0xffe7c1,x,y+.201,z,.038,.0014)
 }
 for(const sign of [-1,1])for(const z of [-.513,.404,1.321,2.238]){
  const x=-3.813+.354*sign
  ring(brass,x,.876,z,.164,.0028)
  box(forest,x,.891,z,.19,.011,.081)
  box(brass,x,.898,z,.019,.003,.082)
  goblet(x-.159*sign,.853,z-.246*sign)
  for(const side of [-1,1]){
   const cz=z+.221*side
   box(brass,x+.038*sign,.855,cz,.135,.005,.014)
   if(side===sign){
    box(brass,x-.053*sign,.855,cz,.052,.004,.023)
    for(let k=0;k<4;k++)box(brass,x-.093*sign,.855,cz+(k-1.5)*.0064,.035,.004,.0035)
   }else box(brass,x-.071*sign,.855,cz,.089,.005,.021)
  }
 }
 // Piano room, fluted counter with a small glass service.
 for(let i=0;i<53;i++)box(0x403027,-11.79+i*.073,.57,3.494,.026,1.041,.021)
 for(const h of [.06,1.08])box(brass,-9.89,h,3.503,3.892,.017,.013)
 for(const x of [-11.42,-8.41]){
  disk(ink,x,1.226,3.06,.255,.011)
  ring(brass,x,1.24,3.06,.247,.005)
  goblet(x-.093,1.238,3.137)
  goblet(x+.093,1.238,3.137)
  lathe(0x233632,x,1.238,2.971,[[0,0],[.051,0],[.051,.197],[.02,.234],[.018,.31],[0,.31]])
  disk(brass,x,1.506,2.971,.0195,.043)
  disk(paper,x,1.303,2.971,.0518,.087)
 }
 box(ink,-9.4,.16,5.83,.275,.071,.096)
 for(const s of [-1,1])box(ink,-9.4+.11*s,.41,5.83,.034,.458,.06)
 for(const i of [-1,0,1])box(brass,-9.4+i*.078,.144,5.934,.045,.019,.177)
 // One draw call per surface class for all the small objects.
 function batch(parts,material){
  const m=new T.Mesh(mergeGeometries(parts),material)
  m.receiveShadow=true;group.add(m)
 }
 const satin=new T.MeshPhongMaterial({vertexColors:true,specular:0x594632,shininess:47})
 satin.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
   outgoingLight+=diffuseColor.rgb*vec3(.35,.29,.21);
   #include <opaque_fragment>`)
 }
 batch(pieces,satin)
 batch(clear,new T.MeshPhongMaterial({transparent:true,opacity:.18,emissive:0x534435,side:T.DoubleSide,depthWrite:false,shininess:120,specular:0xffffff}))
 return group
}
