// Measure the skinned outsole rather than the toe joint, which sits inside the shoe.
export function contact(){
 const {actor}=window.tour,{man,legs}=actor
 let shoes
 man.traverse(o=>{if(o.material?.name.includes('TattooMI'))shoes=o})
 const geom=shoes.geometry,p=man.position.clone(),sole=[Infinity,Infinity]
 for(const i of new Set(geom.index.array)){
  p.fromBufferAttribute(geom.attributes.position,i)
  if(p.y>.06)continue
  const side=p.x>0?0:1
  shoes.applyBoneTransform(i,p).applyMatrix4(shoes.matrixWorld)
  sole[side]=Math.min(sole[side],p.y-actor.state.h)
 }
 const v=b=>b.getWorldPosition(p).toArray().map(x=>+x.toFixed(3))
 return {sole,angles:legs.map(l=>[l.thigh,l.knee,l.hand,l.foot,l.toe].map(v))}
}
