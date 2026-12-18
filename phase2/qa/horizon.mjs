import {page,close,errors} from './open.mjs'
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'

try {
 // Reproduce the pool-side view where the square ground used to cut the sky.
 const photo=await page.evaluate(()=>{
  const {camera,renderer,draw}=tour
  camera.position.set(15.7,12.7,32.4)
  camera.lookAt(-2,3.35,4)
  camera.fov=32
  camera.updateProjectionMatrix()
  draw(108)
  return renderer.domElement.toDataURL('image/jpeg',.95)
 })
 await writeFile('qa/mountains.jpg',Buffer.from(photo.split(',')[1],'base64'))
 await page.setViewportSize({width:640,height:360})
 for(const day of [false,true]){
  if(day)await page.click('#day')
  const results=await page.evaluate(()=>{
   const {camera,renderer,draw,items}=tour
   const flat=items.find(p=>p.name==='Setting')
   const indices=flat.mesh.geometry.index.array.subarray(3*flat.start,3*flat.end)
   if(new Set(indices).size!==1)throw Error('旧场地平面还在渲染')
   const hills=flat.mesh.parent.getObjectByName('Foothills')
   const gl=renderer.getContext(),pixels=new Uint8Array(4*4*4)
   // Aim above nearby treetops at the terrain itself. Compare the same
   // pixels with and without terrain, not with a constant reference colour.
   camera.position.set(0,85,0)
   camera.fov=16
   camera.updateProjectionMatrix()
   const rgb=visible=>{
    hills.visible=visible
    draw(100)
    gl.readPixels(gl.drawingBufferWidth/2-2,gl.drawingBufferHeight/2-2,4,4,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    return [0,1,2].map(k=>{
     let sum=0
     for(let i=k;i<pixels.length;i+=4)sum+=pixels[i]
     return sum/16
    })
   }
   const difference=(radius,angle)=>{
    camera.lookAt(radius*Math.cos(angle),5,radius*Math.sin(angle))
    const sky=rgb(false),land=rgb(true)
    return Math.max(...sky.map((v,i)=>Math.abs(v-land[i])))
   }
   return {
    rim:Array.from({length:8},(_,i)=>difference(224,i*Math.PI/4)),
    foreground:difference(76,0)
   }
  })
  console.log(day?'日景':'暮色',results)
  assert(results.foreground>8,'对照点未渲染出近处山坡')
  assert(Math.max(...results.rim)<4,'远端山坡与天空存在明显色差')
 }
 assert.deepEqual(errors,[])
}finally{await close()}
