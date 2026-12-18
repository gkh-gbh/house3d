import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'msedge'})
try{
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const url=process.argv[2]
 for(const v of ['plan','closet','bath','shower','jett','resident']){
  await p.goto(url+'#'+v);await p.waitForSelector('#loading',{state:'hidden'})
  await p.waitForTimeout(580)
  assert.ok(await p.isVisible(v==='plan'?'#f2.active':v==='jett'?'#portrait.active':v==='resident'?'#destinations':'#suiteNav'))
  await p.screenshot({path:'qa/live-'+v+'.jpg',quality:93})
 }
 await p.click('#destinations button:nth-child(3)')
 await p.waitForFunction(()=>document.querySelector('#motion').textContent==='已入座')
 await p.waitForTimeout(350)
 await p.screenshot({path:'qa/live-seat.jpg',quality:93})
 await p.click('#break')
 await p.waitForFunction(()=>document.querySelector('#motion').textContent==='待机')
 await p.click('#recenter');await p.keyboard.down('w');await p.waitForFunction(()=>document.querySelector('#motion').textContent==='行走',null,{timeout:3500})
 console.log('manual',await p.locator('#motion').textContent())
 await p.keyboard.up('w')
 assert.deepEqual(errors,[])
 console.log('PASS')
}finally{await browser.close()}
