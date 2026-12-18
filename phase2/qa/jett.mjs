import {page,snap,close,errors} from './open.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
async function photo(name,y,angle,r,fov){
 const url=await page.evaluate(({y,angle,r,fov})=>{
  const {actor,camera,renderer,draw}=tour
  const v=actor.man.position.clone(),a=actor.state.angle+angle
  v.y+=y
  camera.position.set(v.x+Math.sin(a)*r,v.y+.07,v.z+Math.cos(a)*r)
  camera.fov=fov;camera.updateProjectionMatrix();camera.lookAt(v)
  draw(performance.now())
  return renderer.domElement.toDataURL('image/jpeg',.963).split(',')[1]
 },{y,angle,r,fov})
 fs.writeFileSync('qa/'+name+'.jpg',Buffer.from(url,'base64'))
}
try{
 await page.click('#person');await page.click('#jettToggle');await page.waitForTimeout(650)
 console.log(await page.evaluate(()=>{
  const {man,legs}=tour.actor
  let out={}
  for(const n of ['Pelvis','L_Hip','L_Knee','L_Foot','L_Toe','Head','L_Hand','R_Hand']){
   const b=man.getObjectByName(n)
   out[n]=man.worldToLocal(b.getWorldPosition(man.position.clone())).toArray().map(v=>+v.toFixed(3))
  }
  return out
 }))
 await snap('jett-idle')
 await photo('jett-bust',1.408,.25,1.17,34)
 await photo('jett-front',.825,.22,2.44,47)
 await page.click('#portrait');await snap('jett-portrait')
 assert.equal(await page.evaluate(()=>tour.person.portrait),true)
 await page.click('#day');await snap('jett-day')
 await page.click('#day')
 await page.click('#portrait');await page.waitForTimeout(200)
 await photo('jett-side',.845,-1.48,2.19,47)
 await page.locator('#destinations button').nth(2).click()
 await page.waitForFunction(()=>tour.actor.state.sit===1,null,{timeout:22000})
 await snap('jett-sit')
 console.log(JSON.stringify(await page.evaluate((await import('./sole.mjs')).contact)))
 await photo('jett-chair',1.04,-.75,1.95,42)
 assert.deepEqual(errors,[])
}finally{await close()}
