// Three.js world axes, metres. The two upper sliders clear their jambs
// perpendicular to the wall before travelling along the bypass rail.
export const suiteCentre = 9.44
export const artworkCentre = 8.16
export const maxWindowAngle = .94
export const doorSign = key => key==='DOOR.04'||key==='DOOR.06'||key==='DOOR.12'?-1:1
export const ventAngle = -.19
export const lobbyDoors = new Set(['DOOR.01','DOOR.02','DOOR.10','DOOR.12'])

// Project an indexed part at full opening into the horizontal X/Z plane.
export function swungBounds(key,[x,north],{a,b,c,d}){
 const angle=doorSign(key)*Math.PI*.495
 const cos=Math.cos(angle),sin=Math.sin(angle)
 const u=(a+c)/2-x,v=(b+d)/2+north
 const X=x+cos*u+sin*v,Z=-north-sin*u+cos*v
 const w=(Math.abs(cos)*(c-a)+Math.abs(sin)*(d-b))/2
 const l=(Math.abs(cos)*(d-b)+Math.abs(sin)*(c-a))/2
 return {a:X-w,c:X+w,b:Z-l,d:Z+l}
}
export const ease = t => t*t*(3-2*t)
const clamp = t => Math.min(1,Math.max(0,t))

export function slideOffset(key,t){
 if(key==='DOOR.13')return [-1.62*ease(t),0]
 if(key==='DOOR.11')return [-1.945*ease(t),0]
 if(key==='DOOR.09'||key==='SUITE.SLIDE'){
  const bathroom=key==='DOOR.09'
  const out=ease(clamp(t/.2))
  const along=ease(clamp((t-.2)/.8))
  return [(bathroom?-1.195:1.79)*along,(bathroom?.174:.096)*out]
 }
 return [(key==='COMFORT.PATIO.W'?-1:1)*1.43*ease(t),0]
}

// The last fold reaches the centre seam. The hooks follow the fold centres
// as rigid bodies; applying the same scale to their radii would stretch metal.
export function curtainStretch(anchor,reach,t){
 return 1+t*((Math.abs(suiteCentre-anchor)-.001)/reach-1)
}

// Quantize the *actual* openings to avoid regenerating tubes every frame.
// The smallest apertures cannot fit a complete arrow. In that case illustrate
// only the indoor path and keep both ends inside the room.
export function breezeStage(angle,patio){
 const window=clamp(angle/maxWindowAngle)
 return window<.2||patio<.25 ? 0 : Math.floor(window*5+.00001)
}
export function breezePath(i,stage){
 const x=[-4.25,-3.41,-2.63,-1.79][i]
 const h=1.75+.25*(i%2)
 // Route the four streamlines through the open hot-kitchen doorway.
 const u=-1.57+i*.346
 const p=[[x,h,-5.52],[x,1.57+i*.18,-4.79],[u-.19,1.56+i*.19,-4.17],
  [u,1.5+i*.19,-2.82],[u+.09,1.48+i*.19,-2.16],[u+.25,1.58+i*.19,-.4],[x*.17,1.44+i*.27,2.3],[(i-1.5)*.09,1.48+i*.21,4.28]]
 if(stage){
  // Air turns underneath the lower edge of the outward-opening top-hung sash.
  const a=stage*maxWindowAngle/5
  const tipY=3.16-1.96*Math.cos(a)-.062*Math.sin(a)
  const tipZ=-5.935-1.96*Math.sin(a)+.062*Math.cos(a)
  p.unshift([x,tipY-.22,tipZ-.5],[x,tipY-.17,tipZ+.025],
   [x,1.43+(tipY-1.2)*.5,(tipZ-5.94)/2],[x,h-.15,-5.92])
  p.push([(i-1.5)*.09,1.42+i*.23,5.68])
 }
 return p
}
