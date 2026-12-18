import {page,snap,close,errors} from './open.mjs'
import assert from 'node:assert/strict'

const shot = async (hash,name)=>{
 await page.evaluate(k=>location.hash=k,hash)
 await page.waitForFunction(n=>document.querySelector('h1').textContent===n,name,{timeout:4000})
}
const waitDoor = (key,value)=>page.waitForFunction(
 ([k,v])=>tour.doors.get(k).userData.open===v,[key,value],{timeout:4000})
try {
 await shot('pantry','中岛备餐')
 await waitDoor('DOOR.11',0)
 await page.click('#kitchenDoor')
 await waitDoor('DOOR.11',1)
 await snap('kitchen-open')
 await page.click('#hood')
 await waitDoor('DOOR.11',0)
 assert.equal(await page.getAttribute('#hood','aria-pressed'),'true')
 await snap('kitchen-closed')
 await page.click('[data-visit="13"]')
 await snap('kitchen-cooking')
 await page.click('#hood')
 assert.equal(await page.getAttribute('#hood','aria-pressed'),'false')
 // A closed kitchen panel blocks a step. Reopening clears the central line of travel.
 await page.evaluate(()=>{tour.teleport(-1.03,0,-3.04);tour.move(-1.03,-3.58)})
 assert((await page.evaluate(()=>tour.camera.position.z))> -3.3)
 await page.click('#kitchenDoor')
 await waitDoor('DOOR.11',1)
 await page.evaluate(()=>tour.move(-1.03,-3.58))
 assert((await page.evaluate(()=>tour.camera.position.z))< -3.5)
 await shot('children','儿童卧室')
 await snap('children')
 await page.click('[data-visit="17"]')
 await snap('child-study')
 await shot('lobby','共用前室')
 await waitDoor('DOOR.12',1)
 await page.waitForSelector('#notice',{state:'hidden'})
 await snap('lobby')
 // From the night door preset, a continuous forward walk should reach
 // the bathroom without hitting a jamb or opening either other bedroom door.
 await page.keyboard.down('w')
 try {
  await page.waitForFunction(()=>tour.camera.position.z< -3.15,null,{timeout:5000})
 } finally {await page.keyboard.up('w')}
 assert.deepEqual(await page.evaluate(()=>['DOOR.01','DOOR.10'].map(k=>tour.doors.get(k).userData.open)),[0,0])
 assert.equal(await page.evaluate(()=>tour.doors.get('DOOR.02').userData.open),1)
 await page.click('[data-visit="12"]')
 assert.equal(await page.textContent('h1'),'共用客卫')
 await shot('aisle','影院通道')
 await snap('media-aisle')
 await page.evaluate(()=>tour.teleport(7.66,0,1.32))
 await waitDoor('DOOR.08',1)
 const z=await page.evaluate(()=>{
  for(let k=0;k<70;k++)tour.move(7.66,tour.camera.position.z-.04)
  return tour.camera.position.z
 })
 assert(z< -1.3,'影院到健身房通道受阻')
 await page.setViewportSize({width:390,height:844})
 await shot('lobby','共用前室')
 assert(await page.evaluate(()=>document.querySelector('#stairs').scrollWidth<=innerWidth))
 await shot('kitchen','中式热厨')
 assert(await page.evaluate(()=>document.querySelector('#stairs').getBoundingClientRect().right<=innerWidth+1))
 await snap('kitchen-mobile')
 assert.deepEqual(errors,[])
 console.log('PASS family controls, door travel, shared bath and gym')
}finally{await close()}
