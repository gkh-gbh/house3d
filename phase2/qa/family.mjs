import {page,snap,close,errors} from './open.mjs'
import assert from 'node:assert/strict'

const shot = async (hash,name)=>{
 await page.evaluate(k=>location.hash=k,hash)
 await page.waitForFunction(n=>document.querySelector('h1').textContent===n,name,{timeout:4000})
}
const waitDoor = (key,value)=>page.waitForFunction(
 ([k,v])=>tour.doors.get(k).userData.open===v,[key,value],{timeout:4000})
const toggleVent=async open=>{
 await page.click('#childVent')
 await waitDoor('CHILD.VENT',Number(open))
 assert.equal(await page.getAttribute('#childVent','aria-pressed'),String(open))
 const tilt=await page.evaluate(()=>tour.doors.get('CHILD.VENT').rotation.z)
 assert(Math.abs(tilt-(open?-.19:0))<1e-5,'Unexpected vent angle '+tilt)
}
try {
 await shot('ground','一层平面')
 assert.equal(await page.evaluate(()=>tour.floor),1)
 await shot('dining','餐厨衔接')
 await snap('dining')
 await shot('pantry','C形操作台')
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
 await page.evaluate(()=>{tour.teleport(-1.03,0,-1.68);tour.move(-1.03,-2.22)})
 assert.equal(await page.evaluate(()=>tour.camera.position.z),-1.68)
 await page.click('#kitchenDoor')
 await waitDoor('DOOR.11',1)
 await page.evaluate(()=>tour.move(-1.03,-2.22))
 assert.equal(await page.evaluate(()=>tour.camera.position.z),-2.22)
 await shot('children','儿童卧室')
 await page.waitForSelector('#notice',{state:'hidden'})
 await snap('children')
 await page.click('[data-visit="17"]')
 await snap('child-study')
 await shot('library','窗边书架')
 await toggleVent(true)
 await snap('library')
 await toggleVent(false)
 await shot('lobby','开敞餐厅')
 await page.waitForSelector('#notice',{state:'hidden'})
 await snap('lobby')
 // Walk the full length of the opened dining area into the bathroom.
 await page.keyboard.down('w')
 try {
  await page.waitForFunction(()=>tour.camera.position.z< -3.15,null,{timeout:5000})
 } finally {await page.keyboard.up('w')}
 assert.deepEqual(await page.evaluate(()=>['DOOR.01','DOOR.10','DOOR.12'].map(k=>tour.doors.get(k).userData.open)),[0,0,0])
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
 // Approach from the existing upstairs gallery with the garden shut.
 await page.evaluate(()=>tour.teleport(-3.1,3.8,-4.355))
 const entry=await page.evaluate(()=>{
  for(let k=0;k<150;k++){
   tour.updateDoors(1/60)
   tour.move(tour.camera.position.x-.03,-4.355)
  }
  return {x:tour.camera.position.x,doors:['03','04','13'].map(id=>tour.doors.get('DOOR.'+id).userData.open)}
 })
 assert(entry.x< -7.5,'连廊到家庭书房通道受阻')
 assert.deepEqual(entry.doors,[1,1,0])
 await shot('studyDoor','花园入口')
 await waitDoor('DOOR.13',0)
 await page.keyboard.down('w')
 try {
  await page.waitForFunction(()=>tour.camera.position.z>2.55,null,{timeout:6500})
 } finally {await page.keyboard.up('w')}
 await waitDoor('DOOR.13',1)
 await page.click('[data-visit="16"]')
 await snap('reading')
 await page.setViewportSize({width:390,height:844})
 await shot('lobby','开敞餐厅')
 assert(await page.evaluate(()=>document.querySelector('#stairs').scrollWidth<=innerWidth))
 await shot('library','窗边书架')
 assert(await page.evaluate(()=>{
  const {left,right}=document.querySelector('#childVent').getBoundingClientRect()
  return left>=-1&&right<=innerWidth+1
 }))
 await toggleVent(true)
 await snap('library-mobile')
 await toggleVent(false)
 await shot('kitchen','中式热厨')
 assert(await page.evaluate(()=>document.querySelector('#stairs').getBoundingClientRect().right<=innerWidth+1))
 await snap('kitchen-mobile')
 assert.deepEqual(errors,[])
 console.log('PASS family controls, kitchen door, west vent, dining aisle, shared bath and gym')
}finally{await close()}
