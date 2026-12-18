import {page,snap,close,errors} from './open.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const stats={}
try {
 assert.equal(await page.evaluate(()=>tour.items.length),JSON.parse(fs.readFileSync('public/index.json','utf8')).parts)
 assert.equal(await page.evaluate(()=>Object.keys(tour.meta.devices).length),61)
 assert.equal(await page.evaluate(()=>tour.doors.size),17)
 assert(await page.evaluate(()=>tour.doors.has('CHILD.VENT')))
 await snap('01-courtyard')
 await page.click('#day')
 await snap('02-sun')
 await page.click('#day')
 const count=await page.locator('.shot').count()
 assert.equal(count,25)
 for(let i=1;i<count;i++){
  await page.locator('.shot').nth(i).click()
  if([1,7,14].includes(i))await page.waitForTimeout(900)
  // Every walk view needs a clear starting point, including low furniture.
  assert(await page.evaluate(()=>{
   if(tour.mode!=='walk')return true
   const {x,z}=tour.camera.position
   tour.move(x+.01,z)
   const free=tour.camera.position.x>x
   tour.move(x,z)
   return free
  }),'Obstructed walk view '+i)
  await snap('view'+i)
 }
 await page.locator('.shot').nth(16).click()
 await page.click('#cut')
 assert.equal(await page.evaluate(()=>tour.floor),2)
 await page.click('#orbit')
 await page.click('#cut')
 await page.click('#f1');await snap('03-ground')
 await page.click('#f2');await snap('04-upper')
 const map=page.locator('#roomMap')
 assert(!await map.isVisible())
 for(const key of ['temp','rh','pm','activity']){
  const before=await map.getAttribute('aria-label')
  await page.selectOption('#metric',key)
  await page.waitForFunction(old=>document.getElementById('roomMap').getAttribute('aria-label')!==old,before)
  assert.match(await map.getAttribute('aria-label'),/家庭书房/)
 }
 await page.click('#f1')
 await page.locator('#mapTime').fill('19')
 await page.waitForFunction(()=>document.getElementById('roomMap').getAttribute('aria-label').includes('餐厅  9 人时'))
 await snap('activity')
 await page.selectOption('#metric','temp')
 await page.locator('#mapTime').fill('12')
 await snap('thermal')
 await page.click('#f2')
 await page.locator('#height').fill('2.5')
 assert.match(await page.locator('#meters').innerText(),/2.50/)
 await page.click('#walk')
 assert(!await map.isVisible())
 await page.click('#home')
 await page.keyboard.press('3')
 await snap('05-salon')
 await page.mouse.click(954,480)
 await snap('06-inspect')
 assert.equal(await page.locator('#info').isVisible(),true)
 await page.keyboard.press('Escape')
 await page.keyboard.down('w');await page.waitForTimeout(500);await page.keyboard.up('w')
 stats.moved=await page.evaluate(()=>tour.camera.position.distanceTo({x:-5.26,y:1.63,z:4.38}))
 assert.ok(stats.moved>.1)
 await page.click('#up');await page.keyboard.down('w')
 await page.waitForFunction(()=>tour.camera.position.z< -3.8,null,{timeout:12000})
 await page.keyboard.up('w');assert.ok(await page.evaluate(()=>tour.foot>3.7))
 await page.click('#down');await page.keyboard.down('w')
 await page.waitForFunction(()=>tour.camera.position.z>3.6,null,{timeout:12000})
 await page.keyboard.up('w');assert.ok(await page.evaluate(()=>tour.foot<.1))
 stats.keyboardStairs=true
 stats.path=await page.evaluate(()=>{
  tour.teleport(4.95,0,4.15)
  const path=[]
  function segment(x,z){
   const p=tour.camera.position.clone()
   const count=Math.ceil(Math.hypot(x-p.x,z-p.z)/.05)
   for(let i=1;i<=count;i++){
    tour.move(p.x+(x-p.x)*i/count,p.z+(z-p.z)*i/count)
    if(Math.abs(tour.camera.position.x-(p.x+(x-p.x)*i/count))>.06||Math.abs(tour.camera.position.z-(p.z+(z-p.z)*i/count))>.06)break
   }
   path.push(tour.camera.position.toArray())
  }
  segment(4.95,-4.24);segment(4.95,-5.08);segment(6.62,-5.08)
  return path
 })
 console.log('route',stats.path)
 await page.waitForTimeout(780)
 stats.pathBack=await page.evaluate(()=>{
  const result=[]
  for(let x=6.62;x>4.95;x-=.04)tour.move(x,-5.08)
  for(let z=-5.08;z<4.11;z+=.04)tour.move(4.95,z)
  return tour.camera.position.toArray()
 })
 console.log('back',stats.pathBack)
 await page.evaluate(()=>tour.teleport(2.76,0,-4.91));await page.waitForTimeout(1050)
 stats.entry=await page.evaluate(()=>tour.doors.get('DOOR.05').userData.open)
 console.log('entry',stats.entry)
 await page.click('#orbit')
 await page.waitForTimeout(1050)
 stats.fps=await page.evaluate(async()=>{
  const start=performance.now(),count=100
  for(let i=0;i<count;i++){
   await new Promise(r=>requestAnimationFrame(r))
   const t=performance.now()
   tour.camera.position.x=-10.15+Math.sin(i*.055)*4
   tour.camera.lookAt(0,2.21,6.8);tour.draw(t)
  }
  return count*1000/(performance.now()-start)
 })
 console.log('orbit',stats.fps)
 await page.click('#help');await page.keyboard.press('Escape')
 await page.setViewportSize({width:390,height:844})
 await page.click('#home');await snap('mobile')
 assert.ok(stats.path.at(-1)[0]>6.5&&stats.path.at(-1)[1]>5.4)
 assert.ok(stats.pathBack[1]<1.7&&stats.pathBack[2]>4)
 assert.equal(stats.entry,1)
 assert.deepEqual(errors,[])
 console.log('PASS')
}finally{fs.writeFileSync('qa/result.json',JSON.stringify(stats,null,2));await close()}
