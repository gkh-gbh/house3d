import * as T from 'three'

function elevation(x,z){
 const r=Math.hypot(x,z)
 const {smoothstep}=T.MathUtils
 const fold=(scale,phase)=>Math.sin(x*scale+phase)*Math.cos(z*scale*.79-phase)
 const relief=fold(.064,2.4)*.51+fold(.112,1)*.29+fold(.24,4)*.14+fold(.51,2)*.06
 const rise=smoothstep(r,37,110)
 return -.69-.42*smoothstep(r,21,33)+rise*(6.1+7.4*relief+1.9*Math.sin(.12*r+.048*x))
}

// The inner ring is buried in the estate lawn, outside the excavated pool.
// Build relief in world space so a high or off-centre camera sees parallax.
function foothills(dusk,sky){
 const geometry=new T.RingGeometry(19.6,236,256,64).rotateX(-Math.PI/2)
 const points=geometry.attributes.position
 for(let i=0;i<points.count;i++){
  points.setY(i,elevation(points.getX(i),points.getZ(i)))
 }
 geometry.computeVertexNormals()
 const material=new T.ShaderMaterial({
  uniforms:{dusk},
  vertexShader:`varying vec3 wp,n;
   void main(){
    wp=position;n=normal;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:sky+`
   uniform float dusk;
   varying vec3 wp,n;
   void main(){
    float radius=length(wp.xz);
    float field=.49*grain(wp.xz*3.)+.23*grain(wp.xz*.59)+.28*grain(wp.xz*71.);
    vec3 lawn=mix(vec3(.014,.042,.029),vec3(.071,.159,.075),field)*mix(1.,.49,dusk);
    float groves=mountain(wp.xz*.087)+.16*(field-.5);
    float slope=dot(normalize(n),normalize(vec3(-.73,.75,.42)));
    vec3 wood=mix(vec3(.017,.060,.058),vec3(.101,.19,.092),groves);
    wood*=(.54+.72*slope)*mix(1.,.4,dusk);
    vec3 land=mix(lawn,wood,smoothstep(26.,56.,radius));
    vec3 mist=mix(vec3(.13,.225,.283),vec3(.061,.043,.067),dusk);
    land=mix(land,mist,smoothstep(32.,155.,radius)*.75);
    // Use the sky shader itself at the rim, not a fixed fog colour.
    if(radius>113.){
     vec3 viewRay=normalize(wp-cameraPosition);
     land=mix(land,atmosphere(viewRay,dusk),smoothstep(113.,212.,radius));
    }
    gl_FragColor=vec4(land,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 })
 const mesh=new T.Mesh(geometry,material)
 mesh.name='Foothills'
 return mesh
}

// Deterministic landscape. World units are metres, with Y up. No texture downloads.
export function landscape(scene,items,dusk,time,sky){
 const group=new T.Group()
 group.name='Botanical garden'
 group.add(foothills(dusk,sky))
 scene.add(group)
 const pots=items.filter(p=>p.name.split('.')[0]==='Planter')
 // Degenerate superseded proxy faces in place, keeping every picking index intact.
 for(const p of items){
  const n=p.name.split('.')[0]
  if(!['Setting','Crown','Ridge','Shrub','Cypress','Leaf'].includes(n)
    && !(p.col==='E Landscape'&&n==='Column')
    && !(n==='Stem'&&p.mat==='fern'&&pots.some(q=>p.lo.y>q.lo.y&&p.lo.y<q.hi.y+.03&&p.lo.x>q.lo.x-.3&&p.lo.x<q.hi.x+.3&&p.lo.z>q.lo.z-.3&&p.lo.z<q.hi.z+.3)))continue
  const ix=p.mesh.geometry.index
  ix.array.fill(ix.array[3*p.start],3*p.start,3*p.end);ix.needsUpdate=true
 }
 let seed=48107
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const R=(a,b)=>a+rand()*(b-a),pi=Math.PI,tau=2*pi,sin=Math.sin,cos=Math.cos
 const colour=(rgb,k=1)=>new T.Color(rgb).multiplyScalar(k)
 const mix=(a,b)=>colour(a).lerp(colour(b),rand())
 // Paint four botanical sprays at startup. Use alpha cutouts rather than blended planes.
 const page=document.createElement('canvas')
 page.width=1024;page.height=1024
 const c=page.getContext('2d')
 function tone(v){c.fillStyle=c.strokeStyle='rgb('+v+' '+v+' '+v+')'}
 function petal(x,y,a,w,h){
  c.beginPath();c.ellipse(x,y,w,h,a,0,tau);c.fill()
 }
 function stem(x,y,X,Y,w){
  c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.lineWidth=w;c.stroke()
 }
 for(let k=0;k<4;k++){
  c.save();c.translate((k%2)*512,Math.floor(k/2)*512)
  c.beginPath();c.rect(4,4,504,504);c.clip()
  if(k<=1){
   // Broad leaves or cypress fans. Each shoot ends in a distinct, ragged silhouette.
   const pine=k===1
   for(let j=0;j<66;j++){
    const u=R(-1,1),v=R(.07,.96),x=256+u*(pine?230*v:191*Math.sqrt(1-(2*v-1)**2)),y=40+v*386
    tone(R(76,145));stem(256,465,x,y,R(1,5))
    for(let m=0;m<36;m++){
     const a=R(-pi,pi),r=Math.sqrt(rand())*R(21,64)
     const X=x+r*cos(a),Y=y+r*sin(a)
     tone(R(153,226)+27*(1-v))
     petal(X,Y,pine?u*.64+R(-.4,.4):a,R(3,8),R(7,17))
    }
   }
  }else{
   for(let i=0;i<(k===2?156:41);i++){
    const a=R(-1,1),u=R(-1,1),x=256+u*102,X=256+a*232,Y=R(32,227)+a*a*101
    const bend=R(-97,77)
    tone(R(144,255))
    c.beginPath();c.moveTo(x,512);c.quadraticCurveTo(x+bend,Y+23,X,Y)
    c.quadraticCurveTo(x+bend+R(5,18),Y+30,x+R(4,18),512);c.fill()
    if(k===3){
     for(let j=0;j<43;j++){
      const p=rand(),d=(X-x-bend)*.33
      tone(R(167,255));petal(X+p*d+R(-8,8),Y-58*p+R(-4,4),d*.014,2.1,7.3)
     }
    }
   }
  }
  c.restore()
 }
 const tex=new T.CanvasTexture(page)
 tex.anisotropy=2;tex.colorSpace=T.SRGBColorSpace
 function batch(label,card){
  const pos=[],rgb=[],uv=[],idx=[],lights=[]
  function point(x,y,z,col,u=0,v=0,lit=0){
   pos.push(x,y,z);rgb.push(col.r,col.g,col.b);uv.push(u,v);lights.push(lit)
   return lights.length-1
  }
  function quad(a,b,c,d){idx.push(a,b,c,a,c,d)}
  function finish(){
   const g=new T.BufferGeometry()
   for(const [n,a,s] of [['position',pos,3],['color',rgb,3],['uv',uv,2],['glow',lights,1]])g.setAttribute(n,new T.Float32BufferAttribute(a,s))
   g.setIndex(idx)
   const mat=new T.MeshBasicMaterial({map:card?tex:null,vertexColors:true,side:T.DoubleSide,alphaTest:card ? .35 : 0})
   mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{dusk,clockTime:time})
    s.vertexShader='uniform float dusk,clockTime; attribute float glow;\n'+s.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     float fog=smoothstep(20.,83.,length(position.xz));
     vColor*=mix(vec3(1.12,1.11,1.14),vec3(.73,.64,.63),dusk);
     vColor+=vec3(1.,.52,.15)*glow*dusk;
     vColor=mix(vColor,mix(vec3(.19,.31,.37),vec3(.071,.057,.09),dusk),fog*.78);
     ${card?'transformed.x+=.029*fract(uv.y*2.)*sin(clockTime*1.27+position.z*.86+position.x*.68);':''}
    `)
   }
   const m=new T.Mesh(g,mat);m.name=label;group.add(m)
  }
  return {point,quad,finish}
 }
 const leaves=batch('Cypress, olive and fountain grass',true),solid=batch('Stems and folded leaves',false)
 function spray(x,y,z,a,w,h,lean,col,k=0,glow=0){
  const u=(k%2)*.5+.003,v=k<2?.503:.003
  const dx=w*cos(a)*.5,dz=w*sin(a)*.5
  const X=x-lean*sin(a),Z=z+lean*cos(a)
  const b=col.clone().multiplyScalar(.32)
  const p=leaves.point(x-dx,y,z-dz,b,u,v,glow)
  leaves.point(x+dx,y,z+dz,b,u+.494,v,glow)
  leaves.point(X+dx,y+h,Z+dz,col,u+.494,v+.494,glow*.028)
  leaves.point(X-dx,y+h,Z-dz,col,u,v+.494,glow*.08)
  leaves.quad(p,p+1,p+2,p+3)
 }
 function rod(x,y,z,X,Y,Z,w,r,col,glow=0){
  let p
  for(let i=0;i<6;i++){
   const a=i*tau/5,dx=cos(a),dz=sin(a),c=col.clone().multiplyScalar(.71-.32*dx)
   p=solid.point(x+w*dx,y,z+w*dz,c,0,0,glow)
   solid.point(X+r*dx,Y,Z+r*dz,c,0,0,glow*.4)
   if(i)solid.quad(p-2,p-1,p+1,p)
  }
 }
 function tree(x,z,h,w,far){
  const y=far?elevation(x,z):-.66
  const X=x+R(-.27,.27),Z=z+R(-.3,.3)
  const bark=colour(0x675544)
  rod(x,y-.65,z,X,y+h*.45,Z,.032*h,.016*h,bark,far?0:.36)
  const tone=mix(0x6a8046,0x2e5f4d)
  for(let i=0;i<(far?5:8);i++){
   const a=i*2.4+R(-.32,.32),t=i/(far?5:8)
   const l=w*(1-t*.8)*R(.47,.82)
   const xx=X+l*cos(a),zz=Z+l*sin(a),yy=y+h*(.49+.27*t)
   if(!far)rod(X,y+h*.41,Z,xx,yy+.04*h,zz,.083,.018,bark,.049)
   const col=tone.clone().multiplyScalar(.72+1.05*t)
   for(let j=0;j<(far?3:8);j++){
    const b=a+j*2.399
    const f=w*R(.13,.39)
    spray(xx+f*cos(b),yy-h*R(.035,.16),zz+f*sin(b),b+pi*.5,w*R(.97,1.39),h*R(.28,.458),R(-.4,.85),col,0,far?0:.082*(1-t))
   }
  }
 }
 for(const sign of [-1,1]){
  for(let j=0;j<13;j++){
   const x=sign*16.38,z=18.42-j*2.392
   const h=R(3.7,6.9),w=R(.68,.97)
   rod(x,-.66,z,x,h*.77,z,.114,.04,colour(0x574431),.14)
   const col=mix(0x306045,0x456337)
   for(let j=0;j<11;j++){
    const t=j/11,l=w*(1-.56*t),a=j*2.4
    for(let k=0;k<4;k++){
     const b=a+k*pi/2
     spray(x+.45*l*sin(b),-.19+h*t*.85,z-.45*l*cos(b),b,l*1.63,h*.28,l*.23,col.clone().multiplyScalar(R(.67,1.21)+.45*t),1,.36*(1-t)**3)
    }
   }
  }
  for(let j=0;j<6;j++)tree(sign*(12.95+2.05*j),-10.1+R(-1.2,.2),R(5.96,9.15),R(2.1,3.19),false)
  for(let j=0;j<11;j++)tree(sign*R(21,27),-15.94+3.85*j,R(6.2,11.62),R(3.2,5.2),true)
  for(let j=0;j<15;j++)tree(sign*R(30,44),-27+4.5*j,R(5,11),R(3.6,6.1),true)
 }
 for(let i=0;i<24;i++)tree(-37+i*3.2,R(-27,-18),R(5.7,9.8),R(3.51,5.15),true)
 for(let i=0;i<24;i++)tree(-47+i*4.2,R(-51,-31),R(6.7,8.94),R(4.8,6.8),true)
 // Fountain grass, evergreen banks and occasional spikes of white flowers.
 function border(x,y,z,h,t,glow){
  const col=t===0?mix(0x60823d,0x2c5543):t===1?mix(0x74934b,0x4f7d5b):mix(0xcaad68,0x9eae72)
  const start=R(0,tau)
  for(let j=0;j<4;j++){
   const a=start+j*2.4,l=h*R(.01,.26)
   spray(x+l*cos(a),y-.015,z+l*sin(a),a,h*R(.88,1.6),h*R(.8,1.24),R(-.19,.18)*h,col,t===0?0:t+1,glow)
  }
  if(t===0&&rand()<.3){
   for(let j=0;j<5;j++){
    const a=start+j*2.4,l=h*R(.12,.49)
    spray(x+l*cos(a),y+h*R(.63,.94),z+l*sin(a),a,h*.22,h*.38,h*.063,colour(0xfff1d4,1.57),1,.28)
   }
  }
 }
 for(const p of items.filter(p=>p.name.startsWith('Soil'))){
  const {lo,hi}=p,w=hi.x-lo.x,d=hi.z-lo.z
  for(let i=0;i<Math.ceil(w*d*8.1);i++){
   const x=R(lo.x+.04,hi.x-.04),z=R(lo.z+.04,hi.z-.04)
   const u=w>d?z-lo.z:Math.abs(x)-Math.min(Math.abs(lo.x),Math.abs(hi.x))
   const type=sin((w>d?x:z)*1.56)+sin(u*4.1)
   const h=(d>20 ? .81 : .53)*R(.43,1.13)*(u>.34?1.1:.73)
   // Keep even the longest blades and their wind sway outside the side windows.
   const origin=d>20?Math.sign(x)*Math.max(Math.abs(x),13+1.1*h):x
   border(origin,hi.y,z,h,type<.46?0:type<1.5?1:2,.054+.096*Math.pow(cos((w>d?x:z)*1.14),12))
  }
 }
 for(let i=0;i<360;i++){
  const x=R(-14.6,14.6),z=R(17.38,18.65+.21*sin(.59*x))
  const h=(.38+.23*(Math.abs(x)>8?1:0))*R(.68,1.35)
  border(x,-.65,z,h,cos(x*1.46)>.68?2:rand()<.52?0:1,.039+.42*Math.max(0,cos(1.68*x))**5)
 }
 // Sculpted Strelitzia. Leaves arch out of the existing ceramic planters.
 for(const p of pots){
  const x=(p.lo.x+p.hi.x)*.5,z=(p.lo.z+p.hi.z)*.5,y=p.hi.y-.034,h=(p.hi.y-p.lo.y)/.28
  for(let i=0;i<21;i++){
   const a=i*2.399+R(-.21,.21),dx=cos(a),dz=sin(a)
   const t=i/21,length=h*R(.46,.72)*(1-.51*t)
   const X=x+dx*h*.05,Z=z+dz*h*.05,Y=y+length*.48
   const col=mix(0x205339,0x75a14b)
   const reach=h*(.07+.22*t),w=R(.035,.072)*h,tilt=R(-.77,.77)
   const u=X+dx*reach*.39,v=Z+dz*reach*.39
   rod(X,y,Z,u,Y,v,.004*h,.002*h,col)
   let id
   for(let j=0;j<=8;j++){
    const f=j/8,l=reach*f
    const yy=Y+length*(f*.83-f*f*(.24+.68*t))
    const xx=u+dx*l,zz=v+dz*l
    const width=w*Math.pow(Math.max(0,sin(pi*f)),.54)
    id=solid.point(xx-dz*width,yy+width*(tilt-.31),zz+dx*width,col.clone().multiplyScalar(.66+f*.46))
    solid.point(xx,yy,zz,col.clone().multiplyScalar(.37+f*.52))
    solid.point(xx+dz*width,yy-width*(tilt+.31),zz-dx*width,col.clone().multiplyScalar(.97+f*.59))
    if(j){
     solid.quad(id-3,id-2,id+1,id);solid.quad(id-2,id-1,id+2,id+1)
    }
   }
  }
 }
 // Soft contact along the coping and small pools of amber light. One draw call.
 const verts=[],tints=[],intensity=[],tris=[]
 function disc(x,y,z,w,d,color,a,lamp=false){
  const i=verts.length/3
  verts.push(x,y,z);tints.push(...color,a);intensity.push(+lamp)
  for(let k=0;k<=16;k++){
   const u=k*tau/16
   verts.push(x+w*cos(u),y,z+d*sin(u));tints.push(...color,0);intensity.push(+lamp)
   if(k)tris.push(i,i+k,i+k+1)
  }
 }
 for(let n=-14;n<=14;n++){
  disc(n,-.64,18.05,1.96,1.29,[.003,.005,.008],.88)
 }
 for(let i=-3;i<=3;i++){
  const x=i*tau/1.68,z=18.82
  const bronze=colour(0x4f412e)
  rod(x,-.648,z,x,-.317,z,.046,.046,bronze)
  rod(x,-.317,z,x,-.24,z,.074,.074,colour(0xf4deb9),9)
  rod(x,-.24,z,x,-.198,z,.081,.083,bronze)
  disc(x,-.629,z,.76,.59,[1.2,.55,.17],.38,true)
 }
 for(const sign of [-1,1]){
  for(let j=0;j<13;j++){
   disc(sign*16.38,-.629,18.42-j*2.392,.82,1.48,[1.,.56,.11],.12,true)
  }
 }
 const overlay=new T.BufferGeometry()
 for(const [k,v,n] of [['position',verts,3],['color',tints,4],['lamp',intensity,1]])overlay.setAttribute(k,new T.Float32BufferAttribute(v,n))
 overlay.setIndex(tris)
 const overlayMat=new T.MeshBasicMaterial({transparent:true,depthWrite:false,vertexColors:true,side:T.BackSide})
 overlayMat.onBeforeCompile=s=>{
  s.uniforms.dusk=dusk
  s.vertexShader='uniform float dusk; attribute float lamp;\n'+s.vertexShader.replace('#include <color_vertex>','#include <color_vertex>\nvColor.a*=mix(1.,dusk,lamp);')
 }
 const aura=new T.Mesh(overlay,overlayMat);aura.name='Path lighting';group.add(aura)
 // Scattered stands break up the pale mid-distance. Keep the central
 // south sightline open and the original courtyard planting deterministic.
 for(let i=0;i<30;i++){
  const a=tau*(i+R(.1,.9))/30,r=R(53,94),n=Math.floor(R(4,11))
  for(let j=0;j<n;j++){
   const x=r*sin(a)+R(-9,9),z=r*cos(a)+R(-5,5)
   if(z>0&&Math.abs(x)<z*.23)continue
   tree(x,z,R(3.5,7.4),R(2.3,4.7),true)
  }
 }
 solid.finish();leaves.finish()
 return group
}
