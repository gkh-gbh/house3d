// Reproducible WebGL takes. Route, gait, skinning and pose all use the production actor.
import {page,close,errors} from './open.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const film=process.argv.includes('--film'),fps=30
const tests=[
 ['portrait',1.8,1.79,2.91,-1.079],
 ['walk',3.5,-2.7,8.2,Math.PI/2],
 ['run',2.6,4,8.2,-Math.PI/2],
 ['up',4.3,4.95,3.67,Math.PI],
 ['down',4.3,4.95,-2.82,0],
 ['sit',3.55,.24,1.49,-Math.PI/2],
 ['stand',3.2,8.18,2.00,Math.PI]
]
let ff
try{
 await page.setViewportSize(film?{width:1280,height:720}:{width:800,height:450})
 await page.click('#person')
 await page.evaluate(()=>{window.requestAnimationFrame=()=>0})
 await page.waitForTimeout(150)
 await page.evaluate(()=>{
  const {actor,camera:c,draw,renderer:r}=tour,s=actor.state
  let elapsed=0,time=0,clip='',last='',d=0
  window.take=([name,len,x,z,angle])=>{
   elapsed=0;clip=name;d=len;last=''
   actor.set(false);actor.reset();actor.set(true)
   Object.assign(s,{x,z,h:name==='down'?(3.5-z)*3.8/6.6:0,angle,sit:0,fast:name==='run',dest:null,route:[]})
   if(name==='sit'||name==='stand'){
    actor.go(name==='sit'?2:3)
    if(name==='stand')for(let i=0;i<100;i++)actor.tick(1/60)
   }else if(name==='walk'||name==='run')s.route=[[name==='walk'?4.2:-5,z]]
   else if(name==='up'||name==='down')s.route=[[x,name==='up'?-4.18:4.11]]
   actor.tick(.001)
  }
  window.frame=(seconds,capture)=>{
   const steps=Math.max(1,Math.ceil(seconds*60-1e-6)),dt=seconds/steps
   for(let i=0;i<steps;i++){
    elapsed+=dt;time+=dt
    if(clip==='stand'&&elapsed>.55&&s.dest)actor.stop()
    actor.tick(dt)
   }
   const pos=actor.man.position,v=pos.clone(),t=elapsed/d
   v.y=s.h+.87;c.fov=41
   switch(clip){
    case 'portrait':
     actor.head.getWorldPosition(v);v.y-=.128
     c.position.set(v.x-.97,v.y+.07,v.z+.17+.3*t);c.fov=36;break
    case 'walk':
     c.position.set(v.x+1.82-t*1.32,1.08,v.z+2.7);break
    case 'run':
     c.position.set(v.x-1.35+t*1.46,1.03,v.z+2.8);break
    case 'up':
     c.position.set(5.27,s.h+.96,v.z+2.45);c.fov=49;break
    case 'down':
     c.position.set(5.6,s.h+.66,v.z+2.45);c.fov=49;break
    case 'sit':
     v.y+=.09-s.sit*.255;c.position.set(v.x+1.05+.32*t,1.12,v.z+2.37);c.fov=45;break
    case 'stand':
     v.y-=s.sit*.18;c.position.set(v.x+1.9,1.24,v.z-1.94);c.fov=44;break
   }
   c.lookAt(v);c.updateProjectionMatrix()
   const info=[s.status,+s.sit.toFixed(2),+pos.y.toFixed(3)]
   if(!capture)return {info}
   draw(time*1000)
   const paper=window.paper??=document.createElement('canvas')
   paper.width=r.domElement.width;paper.height=r.domElement.height
   const ctx=paper.getContext('2d')
   ctx.drawImage(r.domElement,0,0)
   const unit=paper.width/1280
   ctx.scale(unit,unit)
   const label={portrait:'待机',walk:'行走',run:'跑步',up:'上楼',down:'下楼',sit:'落座',stand:'起身'}[clip]
   ctx.fillStyle='rgba(10,21,30,.77)';ctx.beginPath();ctx.roundRect(33,32,170,45,9);ctx.fill()
   ctx.font='italic 900 20px Arial';ctx.fillStyle='#9bf8e6';ctx.fillText('JETT',49,61)
   ctx.fillStyle='#8097a5';ctx.fillRect(117,46,1,18)
   ctx.fillStyle='#ffffff';ctx.font='600 18px "Microsoft YaHei"';ctx.fillText(label,139,61)
   return {info,data:paper.toDataURL('image/jpeg',.954).split(',')[1]}
  }
 })
 if(film){
  ff=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-i','-','-vcodec','libx264','-crf','17','-preset','fast','-pix_fmt','yuv420p','-movflags','+faststart','qa/Jett-villa.mp4'],{stdio:['pipe','inherit','inherit']})
 }
 for(const test of tests){
  const [name,len]=test
  await page.evaluate(test=>take(test),test)
  const shots={portrait:[.7],walk:[.36,.52,.67,.81,1.04],run:[.46,.57,.69,.78,.89],up:[.44,1.31,2.43,3.76],down:[.72,1.05,2.1,3.36],sit:[.3,1.14,1.41,1.76,2.55],stand:[.45,.83,1.2,1.9]}[name]
  let t=0,index=0
  const times=film?Array.from({length:Math.round(len*fps)},(_,i)=>(i+1)/fps):shots
  const details=[]
  for(const at of times){
   const {info,data}=await page.evaluate(dt=>frame(dt,true),at-t)
   t=at
   const bytes=Buffer.from(data,'base64')
   if(ff&&!ff.stdin.write(bytes))await once(ff.stdin,'drain')
   if(t>=shots[index]){
    fs.writeFileSync('qa/j-'+name+index+'.jpg',bytes);index++
    details.push(info)
   }
  }
  console.log(name,details)
 }
 if(ff){ff.stdin.end();assert.equal((await once(ff,'exit'))[0],0)}
 assert.deepEqual(errors,[])
}finally{if(ff&&ff.exitCode===null)ff.kill();await close()}
