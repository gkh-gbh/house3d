import {page,close} from './open.mjs'
import assert from 'node:assert/strict'
try{
 await page.click('#person')
 const result=await page.evaluate(()=>{
  const a=tour.actor,s=a.state,m=a.man
  let body
  m.traverse(o=>{if(o.material?.name.includes('TattooMI'))body=o})
  const shoes=[[],[]],v=m.position.clone(),pos=body.geometry.attributes.position
  for(let i=0;i<pos.count;i++){
   v.fromBufferAttribute(pos,i)
   if(v.y<.047)shoes[v.x>0?0:1].push(i)
  }
  const data={}
  for(const test of ['walk','run','up','down']){
   const stair=['up','down'].includes(test),up=test==='up'
   const start=stair?[4.95,up?3.94:-3.51]:[-3.7,8.2],end=stair?[4.95,up?-3.52:3.98]:[3.7,8.2]
   a.reset()
   Object.assign(s,{x:start[0],z:start[1],angle:stair?(up?Math.PI:0):Math.PI/2,h:test==='down'?3.8:0,fast:test==='run',dest:null,route:[end],sit:0})
   let lo=1,hi=-1,offGround=0,steps=new Set(),frames=0,halt=null,jump=0,last
   for(let k=0;k<740&&s.route.length;k++){
    a.tick(1/60)
    if(k<20||stair&&(s.h<.16||s.h>3.64))continue
    if(stair&&s.h>1.82&&s.h<1.9&&!halt){
     a.stop()
     for(let j=0;j<55;j++)a.tick(1/60)
     halt=a.legs.map(l=>l.ankle.y-l.bind.y)
     s.route=[end];last=undefined
    }
    if(last!=null)jump=Math.max(jump,Math.abs(m.position.y-last))
    last=m.position.y
    body.skeleton.update()
    let gaps=shoes.map((ids,n)=>{
     let min=9
     for(const i of ids){
      v.fromBufferAttribute(pos,i);body.applyBoneTransform(i,v).applyMatrix4(body.matrixWorld)
      const level=stair?Math.min(22,Math.max(0,Math.ceil((3.5-v.z)/.3))):0
      const delta=v.y-(stair?level*3.8/22:-.02)
      if(Math.abs(delta)<.002)steps.add(level)
      min=Math.min(min,delta)
     }
     return min
    })
    const low=Math.min(...gaps)
    lo=Math.min(lo,low);hi=Math.max(hi,low)
    if(Math.abs(low)>.012)offGround++
    frames++
   }
   data[test]={frames,lo,hi,steps:steps.size,offGround,halt,jump}
  }
  return data
 })
 console.log(result)
 for(const [test,info] of Object.entries(result)){
  assert.ok(info.frames>60&&info.jump<.03&&info.lo>-.003,test)
  if(test!=='run')assert.equal(info.offGround,0)
  else assert.ok(info.hi>.018&&info.hi<.09)
  if(info.halt){
   assert.ok(info.steps===22&&info.halt.every(h=>Math.abs(h*22/3.8-Math.round(h*22/3.8))<.01))
  }
 }
}finally{await close()}
