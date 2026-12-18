import * as T from 'three'
// East-facing headboard. The landing mark and the seated pelvis are distinct.
export const bed={name:'主卧大床',p:[11.12,1.09],f:1,face:Math.PI,seat:[11.12,1.622,4.57]}
export const sitEnd=.30

// Leave the near pillow free for sleeping. Move its ornamental cushion onto
// the upholstered bench, keeping its batch, pick indices and bounds intact.
export function clearPillow(items){
 const part=items.find(o=>o.name==='Accent.003')
 if(!part)return
 const geo=part.mesh.geometry,p=geo.attributes.position
 const delta=new T.Vector3(-2.12,-.146,.21)
 const vertices=new Set(geo.index.array.subarray(3*part.start,3*part.end))
 for(const i of vertices)p.setXYZ(i,p.getX(i)+delta.x,p.getY(i)+delta.y,p.getZ(i)+delta.z)
 p.needsUpdate=true;part.lo.add(delta);part.hi.add(delta)
 geo.computeBoundingBox();geo.computeBoundingSphere()
}
