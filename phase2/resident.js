import * as T from 'three'

// A matte architectural figure, drawn in millimetres in the rig's rest pose.
// One indexed mesh uses the same joints as the optional costume. No skin,
// clothes or textures are sampled from the costume.
export function resident(skeleton){
 const position=[],color=[],natural=[],joints=[],weights=[],faces=[]
 const V=(...p)=>new T.Vector3(...p)
 const ids=new Map(skeleton.bones.map((b,i)=>[b.name,i]))
 const joint=name=>V().setFromMatrixPosition(skeleton.boneInverses[ids.get(name)].clone().invert()).multiplyScalar(1000)
 const porcelain=0xf0eeea, cotton=0xffffff, stone=0xd3d8d9, edge=0xbcc6c8
 // Keep both palettes on the same vertices, so toggling does not reset a pose.
 const paint=new T.Color(),hair=new T.Color(),pigment=new T.Color()
 function dressed(p,c,joint){
  if(c===cotton)return p.y<200?0xfaf5ec:0x236d6a
  if(c===stone)return p.y>=995?0x164746:0x3a4455
  if(c===edge)return 0x756d61
  if(joint.includes('Foot'))return 0xe4dbc8
  if(c===porcelain)return 0xd99a77
  if(joint!=='Head')return c
  if(c===hair)return pigment.set(0x342622).multiplyScalar(.94+.09*Math.cos(p.x*.36))
  const x=Math.abs(p.x),y=p.y
  const brow=1571+4*bump(x-31,13)
  const dy=y-brow+3,dx=x-31
  const arch=Math.abs(y-brow-11+dx*dx*.012)
  const browWeight=bump(arch,2.05)*bump(dx,17)
  if(browWeight>.015)return pigment.set(0xd99a77).lerp(browTone,Math.min(1,browWeight*1.78))
  const rim=(dx/13)**2+(dy/4.6)**2
  if(rim<=1.35){
   if(rim>1)return 0x875338
   if((dx-1.6)**2+(dy-1.8)**2<1.7)return 0xfef7db
   return dx*dx+dy*dy<23?0x382921:0xe5cbb6
  }
  const lips=bump(x,21)*bump(y-1514-.003*x*x,5)
  return pigment.set(0xd99a77).lerp(lipTone,lips).multiplyScalar(c.r/.87)
 }
 const lipTone=new T.Color(0xb55c50),browTone=new T.Color(0x442f27)
 function vertex(p,c,[a,b=a,t=0]){
  position.push(p.x/1000,p.y/1000,p.z/1000)
  paint.set(c).toArray(color,color.length)
  pigment.set(dressed(p,c,a)).toArray(natural,natural.length)
  joints.push(ids.get(a),ids.get(b),0,0)
  weights.push(1-t,t,0,0)
 }
 // Rings run from bottom to top. Stitch each section with an outward winding.
 function loft(rows,c,makePoint,n=24){
  const first=position.length/3
  for(const row of rows){
   for(let i=0;i<n;i++){
    const angle=2*Math.PI*i/n
    const [p,bone,tint=c]=makePoint(row,Math.sin(angle),Math.cos(angle),angle)
    vertex(p,tint,bone)
   }
  }
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<n;i++){
   const a=first+j*n+i,b=a-i+(i+1)%n
   faces.push(a,b,a+n,b,b+n,a+n)
  }
  const last=first+(rows.length-1)*n
  for(let i=1;i<n-1;i++)faces.push(first,first+i+1,first+i,last,last+i,last+i+1)
 }
 // Sections give height, fore/aft offset, half breadth, half depth and skin.
 function form(rows,c,adjust=()=>{},n){
  loft(rows,c,([y,z,w,d,bone],u,v,a)=>{
   const p=V(u*w,y,z+v*d)
   const tint=adjust(p,u,v,a)
   return [p,bone,tint]
  },n)
 }
 function tube(rows,across,c,n=12){
  const frames=rows.map(([p,w,d,skin],i)=>{
   const along=rows[Math.min(i+1,rows.length-1)][0].clone().sub(rows[Math.max(0,i-1)][0]).normalize()
   const depth=across.clone().cross(along).normalize()
   return [p,along.cross(depth).multiplyScalar(w),depth.multiplyScalar(d),skin]
  })
  loft(frames,c,([p,x,z,skin],u,v)=>[p.clone().addScaledVector(x,u).addScaledVector(z,v),skin],n)
 }
 const pelvis=['Pelvis'],chest=['Spine4'],neck=['Neck'],head=['Head']
 // Knit tee. Short folds at the hem fade out towards the chest.
 const waist=['Spine1','Spine2',.66]
 form([[977,28,154,102,pelvis],[978,28,179,120,pelvis],[982,28,180,121,pelvis],
  [993,28,180,121,pelvis],[997,28,178,120,pelvis],[1002,28,177,120,pelvis],
  [1024,29,167,117,['Spine1']],[1064,31,157,111,waist],[1109,32,155,108,waist],
  [1165,26,157,106,['Spine2','Spine3',.6]],[1213,18,162,111,['Spine3']],
  [1270,12,169,121,['Spine3','Spine4',.54]],[1310,8,174,124,chest],
  [1350,2,177,116,chest],[1382,-6,179,96,chest],[1402,-9,163,81,chest],
  [1412,-7,140,73,chest],[1420,-7,109,64,chest],[1432,-6,64,57,chest]],cotton,(p,u,v,a)=>{
   const hem=p.y<985
   p.y-=49*(1-T.MathUtils.smoothstep(p.y,1000,1110))
   const f=T.MathUtils.smoothstep(p.y,1340,1432)
   p.y-=Math.max(0,v)*f*25
   p.z+=(Math.sin(9*a+p.y*.011)+.6*Math.sin(16*a-p.y*.013))*v*5*(1-T.MathUtils.smoothstep(p.y,1000,1240))
   if(hem)return stone
  },40)
 form([[1412,-5,72,62,chest],[1418,-5,74,64,chest],[1436,-5,65,60,chest],
  [1439,-5,62,57,chest],[1439,-5,45,42,chest]],stone,(p,u,v)=>{p.y-=Math.max(0,v)*25})
 form([[1350,-4,64,61,chest],[1410,-4,57,55,chest],[1432,-4,52,50,['Spine4','Neck',.55]],
  [1476,0,47,48,neck],[1522,8,48,49,['Neck','Head',.65]]],porcelain)

 // Keep the sculpted eyelids and mouth readable in either palette.
 const bump=(x,d)=>Math.exp(-(x*x)/(d*d))
 const profile=[
  [1470,68,20,22],[1475,60,33,39],[1486,42,49,60],[1499,26,60,77],
  [1512,17,66,87],[1529,12,70,90],[1548,12,74,93],[1557,12,75,93],
  [1567,12,76,93],[1575,11,76,94],[1583,11,75,96],[1593,10,76,99],
  [1603,9,77,99],[1620,8,77,96],[1643,6,73,91],[1664,4,61,78],
  [1681,4,46,55],[1693,3,16,22],[1695,3,3,5]
 ]
 const section=new T.CubicInterpolant(profile.map(row=>row[0]),profile.flatMap(row=>row.slice(1)),3)
 const face=[]
 for(let y=1470;y<=1695;y+=1.25)face.push([y,...section.evaluate(y),head])
 form(face,porcelain,(p,u,v)=>{
  if(v<=0)return
  const x=Math.abs(p.x),y=p.y
  const socket=bump(x-32,17)*bump(y-1572,11)
  const lips=bump(x,20),mouth=y-1514-.003*x*x
  const lid=y-1571-4*bump(x-31,13),eye=bump(x-32,14)
  p.z+=bump(x,11)*(16*bump(y-1540,9)+10*bump(y-1553,25))+3*bump(x-11,6)*bump(y-1537,6)
  p.z+=-11*socket+4*bump(x-38,25)*bump(y-1553,13)+5*bump(x-30,22)*bump(y-1590,7)
  p.z+=eye*(7*bump(y-1570,6)-3*bump(lid+1,1.7)-2*bump(y-1568,1.7))
  p.z+=lips*(3*bump(mouth+4,2.8)+4*bump(mouth-3,3.2)-2*bump(mouth,1.9))
  const shading=1-.22*socket-.58*eye*bump(lid+1,2.2)-.36*lips*bump(mouth,1.9)-.28*bump(x,13)*bump(y-1532,3)
  return paint.set(porcelain).multiplyScalar(shading)
 },192)
 for(const s of [-1,1]){
  form([[1534,-1,3,4,head],[1544,-3,8,12,head],[1565,-6,10,17,head],[1587,-6,8,15,head],[1593,-6,3,6,head]],
   porcelain,p=>{p.x+=s*(73+(p.y-1560)*.13)},14)
 }
 // Side-swept hair, cropped above the ears and tapering down the nape.
 loft([[0,.91],[.009,1.015],[.03,1.065],[.09,1.085],[.17,1.095],[.29,1.10],[.42,1.10],
  [.56,1.09],[.69,1.09],[.81,1.075],[.91,1.07],[.967,1.06],[.999,1]],
  stone,([t,r],u,v,a)=>{
   const bottom=1574+46*v-15*bump(v-.32,.14)+6*Math.sin(4*a)+6*u
   const y=bottom+(1695-bottom)*Math.sin(t*Math.PI/2)
   const [z,w,d]=section.evaluate(y)
   const ripple=Math.sin(16*a+5*t)
   const shape=r*(1+.018*ripple)
   return [V(u*w*shape+9*t,y+20*t*(1-t*t*.32),z+v*d*shape-5*t),head,
    hair.set(stone).multiplyScalar(.91+.05*ripple)]
  },80)

 for(const side of ['L_','R_']){
  const s=side==='L_'?1:-1
  const hip=side+'Hip',knee=side+'Knee',foot=side+'Foot'
  const upper=side+'Shoulder',elbow=side+'Elbow',hand=side+'Hand'
  // Trouser legs use blended joints so the knees and seat bend continuously.
  form([[122,-20,47,50,[knee,foot,.22]],[125,-20,53,56,[knee,foot,.19]],
   [146,-19,53,55,[knee]],[154,-19,51,55,[knee]],[171,-18,54,56,[knee]],
   [215,-14,51,53,[knee]],[294,-11,58,62,[knee]],[378,-5,65,70,[knee]],
   [440,5,63,68,[knee]],[488,16,63,66,[knee,hip,.04]],
   [518,23,63,67,[knee,hip,.25]],[540,25,64,68,[knee,hip,.5]],[558,25,64,69,[knee,hip,.73]],
   [601,25,68,73,[hip]],[705,24,76,86,[hip]],[788,23,84,98,[hip]],
   [850,24,92,109,[hip,'Pelvis',.12]],[876,25,92,109,[hip,'Pelvis',.34]],
   [899,25,90,109,[hip,'Pelvis',.77]],[922,25,87,106,pelvis],
   [956,25,79,97,pelvis],[991,28,61,84,pelvis]],stone,(p,u,v)=>{
    p.x+=s*(172-(p.y-111)*.094-Math.max(0,p.y-770)*.083)
    // Merge each round thigh into half of one continuous trouser waist.
    const merge=T.MathUtils.smoothstep(p.y,830,904)
    if(merge){
     const t=Math.max(0,(s*u+.96)/1.96),tuck=T.MathUtils.smoothstep(p.y,918,992)
     p.x=T.MathUtils.lerp(p.x,s*((169-24*tuck)*t-1.5),merge)
     const depth=Math.abs(v)<1e-6?0:Math.sign(v)*Math.sqrt(1-t*t)
     p.z=T.MathUtils.lerp(p.z,25+(110-16*tuck)*depth,merge)
    }
    if(p.y<130)return edge
   })
  // Shoes. Keep the entire outsole on one joint to support heel strike.
  const shoe=(p,u,v)=>{
   p.x+=s*172
   p.y+=Math.max(0,v-.69)**2*115
  }
  form([[0,43,48,117,[foot]],[3,43,53,121,[foot]],[17,43,55,121,[foot]],[21,43,54,119,[foot]]],
   cotton,(p,u,v)=>{shoe(p,u,v);if(p.y<5)return edge},32)
  form([[19,43,51,116,[foot]],[37,42,52,115,[foot]],[53,33,51,106,[foot]],
   [62,9,47,83,[foot]],[93,-14,43,58,[foot]],[110,-22,42,50,[foot]],
   [114,-22,42,48,[foot]],[115,-22,34,42,[foot]]],porcelain,shoe)
  form([[90,-21,38,42,[foot]],[127,-20,38,40,[foot,knee,.5]],[170,-19,37,39,[knee]]],
   edge,p=>{p.x+=s*172})

  // Sleeves follow both the clavicle and the arm. Cuffs sit over the biceps.
  const arm=(p,u,v)=>{
   p.x+=s*(136+(1376-p.y)*.44)
   p.y+=s*u*22*(1-T.MathUtils.smoothstep(p.y,1280,1380))
  }
  form([[1201,-40,62,70,[upper]],[1205,-40,67,74,[upper]],[1218,-40,67,74,[upper]],
   [1221,-40,66,73,[upper]],[1285,-38,69,76,[upper]],
   [1340,-32,74,82,[upper,side+'Clavicle',.18]],[1375,-24,66,72,[upper,side+'Clavicle',.60]],
   [1390,-18,54,61,[upper,side+'Clavicle',.77]],[1401,-12,37,47,[side+'Clavicle']],
   [1408,-12,17,29,[side+'Clavicle']]],
   cotton,(p,u,v)=>{const hem=p.y<1220;arm(p,u,v);if(hem)return stone})
  form([[916,72,24,30,[hand]],[934,62,26,32,[hand,elbow,.45]],
   [962,46,27,34,[elbow]],[1000,24,31,38,[elbow]],[1060,-10,41,46,[elbow]],
   [1090,-30,41,44,[elbow,upper,.15]],[1119,-43,37,42,[elbow,upper,.5]],
   [1156,-41,41,43,[upper]],[1208,-40,47,50,[upper]],[1280,-40,51,53,[upper]]],
   porcelain,p=>{p.x+=s*(249+(1119-p.y)*(p.y<1119?.284:.44))})
  const wrist=joint(hand)
  const index=joint(side+'Index1'),pinky=joint(side+'Pinky1')
  const knuckles=index.clone().lerp(pinky,.5)
  const across=index.clone().sub(pinky).normalize()
  tube([[wrist,31,22,[hand]],[wrist.clone().lerp(knuckles,.45),42,23,[hand]],
   [knuckles,47,17,[hand]],[knuckles.clone().lerp(wrist,-.15),42,11,[hand]]],across,porcelain)
  // Relax the spread of the rest-pose fingers towards the palm axis.
  const axis=i=>joint(side+'Middle'+i).lerp(joint(side+'Ring'+i),.5)
  const middle=axis(2),distal=axis(3)
  for(const finger of ['Thumb','Index','Middle','Ring','Pinky']){
   const root=side+finger,a=root+'1',b=root+'2',c=root+'3'
   const start=joint(a),mid=joint(b),last=joint(c)
   if(finger==='Thumb'){
    mid.lerp(index,.22);last.lerp(joint(side+'Index2'),.29)
   }else{
    start.lerp(knuckles,.15);mid.lerp(middle,.32);last.lerp(distal,.44)
   }
   const tip=last.clone().lerp(mid,-.59)
   const r=finger==='Thumb'?12:finger==='Pinky'?8:10
   tube([[start,r*1.24,r*1.22,[a,hand,.36]],[mid,r,r,[a,b,.5]],[last,r*.86,r*.8,[b,c,.5]],
    [tip,r*.69,r*.68,[c]],[tip.clone().lerp(last,-.28),r*.23,r*.23,[c]]],across,porcelain,10)
  }
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
 const plain=new T.Float32BufferAttribute(color,3),dressedColors=new T.Float32BufferAttribute(natural,3)
 geometry.setAttribute('color',plain)
 geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
 geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
 geometry.setIndex(faces)
 geometry.computeVertexNormals()
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.89})
 const mesh=new T.SkinnedMesh(geometry,material)
 mesh.name='Resident'
 mesh.userData.dress=on=>geometry.setAttribute('color',on?dressedColors:plain)
 mesh.receiveShadow=true
 mesh.frustumCulled=false
 mesh.bind(skeleton,new T.Matrix4())
 return mesh
}
