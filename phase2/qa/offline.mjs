import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']})
try{
 const context=await browser.newContext({offline:true,viewport:{width:1440,height:900}})
 const p=await context.newPage(),issues=[]
 p.on('pageerror',e=>{issues.push(e.message);console.error(e.message)})
 p.on('requestfailed',r=>issues.push([r.url(),r.failure().errorText]))
 p.on('request',r=>{if(/^https?:/.test(r.url()))issues.push(r.url())})
 const url=pathToFileURL(resolve(process.argv[2]??'dist/offline','demo.html')).href
 await p.goto(url)
 await p.screenshot({path:'qa/presenter.jpg',quality:90})
 const links=p.locator('nav a')
 assert.equal(await links.count(),8)
 for(let i=0;i<8;i++){
  await links.nth(i).click()
  if(i===7){
   await p.waitForSelector('#height:enabled')
   await p.locator('#date').fill('2026-06-21')
   for(const [hour,value] of [[8,'0.0%'],[12,'100.0%']]){
    await p.locator('#gardenHour').fill(String(hour))
    assert((await p.textContent('#shade')).startsWith(value))
   }
  }else{
   await p.waitForSelector('#loading',{state:'hidden',timeout:40000})
   await p.waitForSelector(['#orbit','#dress','#scene','#phase','#ach','#solar','#brightness'][i])
   assert.equal(await p.locator('.shot').count(),25)
   if(i===0){
    await p.click('#cut')
    await p.click('#f1')
    await p.selectOption('#metric','activity')
    await p.locator('#mapTime').fill('19')
    await p.waitForFunction(()=>document.getElementById('roomMap').getAttribute('aria-label')?.includes('餐厅  9 人时'))
    await p.click('#f2')
    await p.waitForFunction(()=>document.getElementById('roomMap').getAttribute('aria-label').includes('家庭书房'))
   }
   if(i===1)assert.equal(await p.getAttribute('#dress','aria-pressed'),'true')
   if(i===2)assert.equal(await p.textContent('h1'),'空中花园')
   if(i===3){
    await p.click('[data-do="call"]')
    await p.waitForFunction(()=>document.getElementById('phase').textContent==='等待接收')
   }
  }
  console.log('Offline',i+1,p.url().split('/').pop())
  await p.goBack()
  await p.waitForSelector('nav a')
 }
 assert.deepEqual(issues,[])
 console.log('PASS offline')
}finally{await browser.close()}
