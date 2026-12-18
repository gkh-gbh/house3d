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
   await p.waitForSelector(['#scene','#phase','#ach','#solar','#brightness','#metric','#dress'][i])
   assert.equal(await p.locator('.shot').count(),25)
   if(i===5){
    assert(await p.locator('#metric').isVisible())
    await p.click('#f1')
    await p.selectOption('#metric','activity')
    await p.locator('#mapTime').fill('19')
    await p.waitForFunction(()=>document.getElementById('roomMap').getAttribute('aria-label')?.includes('餐厅  9 人时'))
    await p.click('#f2')
    await p.waitForFunction(()=>document.getElementById('roomMap').getAttribute('aria-label').includes('家庭书房'))
   }
   if(i===6)assert.equal(await p.getAttribute('#dress','aria-pressed'),'true')
   const action=k=>p.click('[data-do="'+k+'"]')
   const set=(id,n)=>p.locator('#'+id).fill(String(n))
   const shows=(id,value)=>p.waitForFunction(([k,v])=>document.getElementById(k)?.textContent.includes(v),[id,value])
   if(i===0){
    assert.equal(await p.textContent('h1'),'空中花园')
    // At the fixed 1440 × 900 demo viewpoint this exposed corner is on the table.
    await p.mouse.click(587,583)
    await shows('info','1.31')
   }
   if(i===1){
    await p.click('[data-do="site1"]')
    await p.click('[data-do="call"]')
    await shows('phase','等待接收')
    await action('map')
    for(const state of ['已响应','已完成','可呼叫']){
     await action('call');await shows('phase',state)
    }
   }
   if(i===2){
    await set('opening',0);await shows('ach','3.0')
    await set('opening',100);await shows('ach','6.7')
    await set('opening',0);await action('glass1');await action('glass0')
   }
   if(i===3){
    await action('sky0');await set('hour',12);await set('load',1)
    await shows('balance','余电上网 2.50')
    await set('hour',20);await set('load',6);await shows('balance','电网补电 3.50')
   }
   if(i===4){
    await action('routine3');await shows('brightnessV','29%');await shows('movement','已入座')
    await action('device2');await action('routine1');await shows('shadeStatus','全屋')
    await action('routine0');await shows('shadeStatus','恢复')
   }
  }
  console.log('Offline',i+1,p.url().split('/').pop())
  await p.goBack()
  await p.waitForSelector('nav a')
 }
 assert.deepEqual(issues,[])
 console.log('PASS offline')
}finally{await browser.close()}
