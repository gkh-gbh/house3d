import {page,snap,errors,close} from './open.mjs'
import assert from 'node:assert/strict'
import {contact} from './sole.mjs'
async function seated(){
 assert.equal(await page.evaluate(()=>tour.actor.state.sit),1)
 const {sole}=await page.evaluate(contact)
 const actorFloor=await page.evaluate(()=>tour.actor.state.dest.name==='客厅沙发'?.032:0)
 console.log('seated soles (m)',sole)
 assert.ok(sole.every(y=>Math.abs(y-actorFloor)<.012))
}
const check=async name=>{
 console.log(name,await page.evaluate(()=>{
  const {actor:{state:s,man,legs,hips}}=tour
  return [s.status,s.x,s.z,s.h,s.sit,s.route.length,...[hips,...legs.flatMap(l=>[l.foot,l.toe])].map(b=>b.matrixWorld.elements.slice(12,15).map(v=>+v.toFixed(3)))]
 }))
 await snap(name)
}
const go=async i=>page.locator('#destinations button').nth(i).click()
const wait=async()=>page.waitForFunction(()=>!tour.actor.state.route.length,null,{timeout:42000})
async function swapInPlace(){
 const checked=await page.evaluate(()=>{
  const actor=tour.actor,s=actor.state,toggle=document.querySelector('#jettToggle')
  const original=actor.body
  const pose=()=>JSON.stringify([s.dest,s.route,s.x,s.z,s.h,s.status,s.sit,s.rest,actor.man.position,actor.head.matrixWorld])
  const before=pose()
  toggle.click()
  const costume=actor.body
  const on=toggle.getAttribute('aria-checked')==='true'&&costume.visible&&!original.visible&&pose()===before
  toggle.click()
  return on&&actor.body===original&&original.visible&&!costume.visible&&toggle.getAttribute('aria-checked')==='false'&&pose()===before
 })
 assert.ok(checked,'switching costume must preserve the active pose and route')
}
try{
 if(!process.env.SHORT){
  for(const i of [8,9,10]){await page.evaluate(i=>tour.view(i),i);await snap('room'+i)}
  await page.click('#cut');await page.click('#f2');await snap('floor2')
 }
 await page.click('#person');await check('idle')
 assert.equal(await page.evaluate(()=>tour.actor.body.name),'Resident')
 assert.equal(await page.getAttribute('#jettToggle','aria-checked'),'false')
 await page.click('#dress')
 assert.equal(await page.getAttribute('#dress','aria-pressed'),'true')
 await snap('colored')
 await page.click('#portrait');await snap('human');await page.click('#portrait')
 await go(2);await wait();await page.waitForFunction(()=>tour.actor.state.sit===1);await check('sit')
 await seated()
 await page.click('#jettToggle');await seated()
 await page.click('#jettToggle');await seated()
 await go(6);await page.waitForFunction(()=>tour.actor.state.status==='上楼');await swapInPlace()
 await page.waitForFunction(()=>tour.actor.state.h>1.1);await check('up')
 await wait();await page.waitForTimeout(700);await check('bath');assert.equal(await page.evaluate(()=>tour.actor.state.h),3.8)
 await go(5);await wait();await page.waitForTimeout(500);await check('dress')
 await page.click('#pace');await go(3);await page.waitForFunction(()=>tour.actor.state.status==='跑步');await check('run')
 await page.waitForFunction(()=>tour.actor.state.status==='下楼');await page.waitForFunction(()=>tour.actor.state.h<2.6);await check('down')
 await wait();await page.waitForFunction(()=>tour.actor.state.sit===1);await check('cinema');await seated()
 await page.click('#break');await page.waitForFunction(()=>tour.actor.state.status==='起身');await page.waitForFunction(()=>tour.actor.state.sit===0);await check('stand')
 assert.deepEqual(errors,[]);console.log('PASS')
}finally{await close()}
