import * as T from 'three'

// Surface finish ids are independent of the mesh batches used for picking.
export function tagSurfaces(mesh){
 const g=mesh.geometry,id=new Float32Array(g.attributes.position.count),idx=g.index.array
 for(const {name,mat,start,end} of mesh.userData.parts){
  let finish=/^(Marble|Quartz|Stone top|Counter|Vein cut slab|Basin)/.test(name)?1:
    mat==='onyx'?2:mat==='stone'?3:name.startsWith('Limestone')?4:
    /^(Pillow|Cushion|Throw|Duvet|Sofa base|Arm|Upholstery|Backrest|Carpet|Mattress|Cotton)/.test(name)||mat==='linen'?5:
    /^(Wall|Lintel|Ivory cornice)/.test(name)?6:
    /^(gold|brass)$/.test(mat)?7:mat==='screen'?8:
    /^(teak|nut|oak|grain)$/.test(mat)?(/^(Door|Pivot|Sun blade|Headboard|Cabinet|Closet|West column|Veneer|Fluted base|Panel)/.test(name)?9:10):
    /^(Estate|Setting)/.test(name)?11:0
  for(let i=start*3;i<end*3;i++)id[idx[i]]=finish
 }
 g.setAttribute('finish',new T.BufferAttribute(id,1))
}

// Two height bands per storey. Cache the broad glow from actual lamps in plan,
// interpolating vertically in the shader to avoid dozens of moving point lights.
export function lightAtlas(items){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1024
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='#000';ctx.fillRect(0,0,1024,1024)
 ctx.globalCompositeOperation='lighter'
 for(let f=0;f<2;f++)for(let i=0;i<2;i++){
  ctx.save();ctx.translate(i*512,f*512);ctx.beginPath();ctx.rect(0,0,512,512);ctx.clip()
  for(const {lo:a,hi:b,mat,name} of items){
   if(mat!=='light'||/^(Arrow|Button|Exit|Stem)/.test(name))continue
   const h=(a.y+b.y)*.5-f*3.8
   if(h<-.05||h>3.8)continue
   const dx=b.x-a.x,dz=b.z-a.z,length=Math.max(dx,dz),n=Math.max(1,Math.ceil(length*2))
   const d=Math.abs(h-i*2.95-.31)
   const scale=/Downlight|lamp|Opal/.test(name)?1.6:/Step light/.test(name)?.42:1
   const radius=(.8+d*.62)*16*scale
   const strength=Math.min(.93,(.91/(1+d*.75))*scale/(n>1?1.25+radius/18:1))
   for(let j=0;j<n;j++){
    const x=(a.x+dx*(dx>dz?(j+.5)/n:.5)+16)*16
    const y=(a.z+dz*(dz>dx?(j+.5)/n:.5)+12)*16
    const grad=ctx.createRadialGradient(x,y,0,x,y,radius)
    for(const [pos,w] of [[0,1],[.26,.52],[.62,.13],[1,0]])grad.addColorStop(pos,'rgba(255,255,255,'+strength*w+')')
    ctx.fillStyle=grad;ctx.fillRect(x-radius,y-radius,radius*2,radius*2)
   }
  }
  ctx.restore()
 }
 const texture=new T.CanvasTexture(canvas);texture.flipY=false;return texture
}
export const horizon=`
float mountain(vec2 v){
 return grain(v)*.64+grain(v*2.68)*.21+grain(v*6.1)*.09+grain(v*19.)*.046+grain(v*62.)*.014;
}
vec3 atmosphere(vec3 d,float dusk){
 float h=d.y;
 vec3 sun=normalize(vec3(.025,.123,-1.));
 float r=length(d-sun);
 float az=atan(d.x,-d.z);
 vec3 rose=mix(vec3(1.61,.642,.282),vec3(.325,.205,.355),smoothstep(.025,.214,h));
 rose=mix(rose,vec3(.034,.099,.22),smoothstep(.11,.42,h));
 vec3 day=mix(vec3(.99,1.20,1.47),vec3(.080,.36,.75),smoothstep(.01,.57,h));
 vec3 c=mix(day,rose,dusk);
 vec2 sky=d.xz/max(.035,h+.043)*vec2(.73,2.23);
 float cirrus=mountain(sky+vec2(10.,7.));
 c=mix(c,mix(vec3(2.2),vec3(2.1,.85,.39),dusk),smoothstep(.44,.79,cirrus)*.46*smoothstep(.008,.16,h));
 c+=dusk*vec3(1.,.435,.15)*(.32*exp(-r*4.9)+1.7*exp(-r*18.)+6.8*(1.-smoothstep(.0125,.0135,r)));
 if(h<.21){
  for(int i=0;i<4;i++){
   float k=float(i);
   float ridge=.02-.025*k+.115*mountain(d.xz*(4.15+k*1.7)+vec2(11.33,85.1*k));
   vec3 rock=mix(vec3(.37,.56,.71),vec3(.21,.166,.24),dusk)*exp(-.59*k);
   rock+=mix(vec3(.16,.22,.24),vec3(.48,.198,.092),dusk)*exp(-k*1.31)*(.55+exp(-r*3.5));
   c=mix(c,rock,1.-smoothstep(ridge-.002,ridge+.002,h));
  }
 }
 return c;
}`
export const finishes=`
 float id=floor(vFinish+.5);
 vec3 R=reflect(-V,N);
 float reflection=smoothstep(-.15,.36,R.y);
 float pane=pow(max(0.,dot(R,normalize(vec3(-.27,.3,1.)))),6.);
 vec3 env=mix(vec3(.04,.068,.067),mix(vec3(.58,.8,1.),vec3(.68,.39,.24),dusk),reflection);
 env+=vec3(1.,.79,.51)*smoothstep(.66,.85,R.y)*.31*inner;
 env+=pane*vec3(.49,.57,.71);
 vec2 l=abs(N.y)>.68?wp.xz:vec2(abs(N.x)>.65?wp.z:wp.x,wp.y);
 float coarse=grain(l*2.41), fine=grain(l*172.);
 float atten=1.-smoothstep(.006,.042,length(fwidth(l)));
 if(id==1.||id==2.||id==4.){
   // Branching calcite veins in polished stone with a honed variant for tile floors.
   vec2 t=l*vec2(.77,1.14);
   float bend=grain(t*1.83)+.39*grain(t*4.4)+.118*grain(t*17.)+.055*grain(t*53.);
   float field=t.x+.38*t.y+.69*bend;
   float v=abs(fract(field*.73)-.5);
   float w=fwidth(field)*.39;
   float vein=.34*(1.-smoothstep(.0,.008+w,v))+.26*exp(-v*19.)+.13*exp(-abs(v-.085-.06*coarse)*145.);
   float mottled=.84+.19*grain(t*1.43+vec2(bend*.48))+.10*coarse;
   vec3 calacatta=mix(vec3(1.),vec3(.90,.86,.83),coarse);
   if(id==2.)outgoingLight=outgoingLight*.64+vec3(.21,.163,.115)*vein;
   else outgoingLight*=mottled*calacatta*(1.-vein*(id==4.?.26:.95));
   if(id==4.){
    vec2 tile=abs(fract(l/vec2(1.55,1.15)+.5)-.5);
    outgoingLight*=1.-.13*(1.-smoothstep(.0,.0025,min(tile.x,tile.y)))*atten;
   }
   outgoingLight+=env*(.048+.29*fres)*(id==4.?.6:1.);
 }else if(id==3.){
   float band=grain(l*vec2(.81,36.)+coarse*.64);
   float pore=grain(l*vec2(53.,190.)+.3*band);
   outgoingLight*=.801+.22*band+.10*coarse+.08*pore-.28*atten*smoothstep(.68,.85,pore);
 }else if(id==5.){
   vec2 weave=l*525.;
   outgoingLight*=.89+.17*fine+.042*atten*(sin(weave.x)*sin(weave.y));
   outgoingLight+=diffuseColor.rgb*fres*.16;
 }else if(id==6.)outgoingLight*=(.912+.083*coarse+.055*fine);
 else if(id==11.){
   float field=grain(wp.xz*3.)*.49+grain(wp.xz*.59)*.23+grain(wp.xz*71.)*.28;
   outgoingLight=mix(vec3(.014,.042,.029),vec3(.071,.159,.075),field)*mix(1.,.49,dusk);
 }else if(id==9.||id==10.){
   vec2 s=id==9.?l.yx:l;
   float a=s.y+.012*grain(s*.9)+.031*grain(s*vec2(.75,5.));
   float ring=grain(vec2(s.x*.97,a*29.))*.44+grain(vec2(s.x*2.1,a*94.))*.33+grain(vec2(s.x*6.,a*215.))*.23;
   outgoingLight*=vec3(.66,.82,.95)*(.566+.76*ring+.126*coarse);
   outgoingLight+=env*(.026+.08*fres);
 }
`


// Depth-tested warm halos for the visible lamps. One billboard batch, no full-screen blur.
export function haloes(items,dusk,interior){
 const vertices=[],sizes=[]
 for(const {lo:a,hi:b,mat,name} of items){
  if(mat!=='light'||!/^(Opal|Downlight|Hall lamp|Lamp|Closet lamp|Column|Halo)/.test(name))continue
  const middle=a.clone().lerp(b,.5),s=Math.max(b.x-a.x,b.z-a.z)
  if(s>2){
   for(let i=0;i<30;i++){
    const phase=i*Math.PI/15
    vertices.push(middle.x+s*.47*Math.cos(phase),middle.y,middle.z+s*.47*Math.sin(phase))
    sizes.push(.65)
   }
  }else{
   vertices.push(middle.x,middle.y,middle.z)
   sizes.push(name.startsWith('Opal')?1.45:name.startsWith('Column')?1.18:.78)
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 geo.setAttribute('radius',new T.Float32BufferAttribute(sizes,1))
 const shader=new T.ShaderMaterial({
  uniforms:{dusk,interior},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`attribute float radius; varying float intensity;
   void main(){
    vec4 v=modelViewMatrix*vec4(position,1.);
    intensity=smoothstep(.45,1.75,-v.z);
    v.z+=radius*.16;
    gl_Position=projectionMatrix*v;
    gl_PointSize=clamp(500.*projectionMatrix[1][1]*radius/max(.2,-v.z),1.,300.);
   }`,
  fragmentShader:`uniform float dusk;uniform vec3 interior;varying float intensity;
   void main(){
    float d=length(gl_PointCoord-.5)*2.;
    float a=pow(max(0.,1.-d),3.)*.18*intensity;
    gl_FragColor=vec4(vec3(1.,.54,.19),a*interior.r*(.36+.64*dusk));
   }`
 })
 return new T.Points(geo,shader)
}
