import {page,errors,close} from './open.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const fps=24
let ff
try{
 await page.setViewportSize({width:1280,height:720})
 await page.evaluate(()=>{window.requestAnimationFrame=()=>0})
 await page.waitForTimeout(225)
 await page.evaluate(()=>{
  const {lab,actor,updateDoors}=tour
  const s=actor.state
  tour.renderer.setPixelRatio(1)
  document.querySelector('#lab').click()
  lab.enter('smart')
  document.querySelector('[data-do=routine2]').click()
  for(let i=0;i<2800&&s.rest===0;i++){lab.update(1/30);updateDoors(1/30)}
  if(!s.rest)throw Error('not at bedside')
 })
 ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-i','-','-c:v','libx264','-crf','17','-threads','4','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart','qa/Rest.mp4'],{stdio:['pipe','inherit','inherit']})
 for(let i=0;i<fps*10;i++){
  const data=await page.evaluate(([i,fps])=>{
   const {lab,actor,updateDoors,draw,renderer}=tour
   if(i===Math.round(fps*5.7))document.querySelector('[data-do=routine3]').click()
   for(let j=0;j<2;j++){lab.update(.5/fps);updateDoors(.5/fps)}
   if(i===5*fps&&actor.state.rest!==1)throw Error('rest not reached')
   draw(lab.data.time*1000)
   return renderer.domElement.toDataURL('image/jpeg',.94).split(',')[1]
  },[i,fps])
  if(!ff.stdin.write(Buffer.from(data,'base64')))await once(ff.stdin,'drain')
  if(i%48===0)console.log('frames',i)
 }
 ff.stdin.end();assert.equal((await once(ff,'exit'))[0],0)
 assert.equal(await page.evaluate(()=>tour.actor.state.rest),0)
 assert.deepEqual(errors,[])
 console.log('PASS')
}finally{if(ff&&ff.exitCode===null)ff.kill();await close()}
