// Rehearse the actual presentation from the default camera, without deep links.
// The full model workflow must survive in one offline document.
import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const dir=resolve(process.argv[2]??'dist/offline')
const local=file=>pathToFileURL(resolve(dir,file)).href
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']})
try{
 const context=await browser.newContext({offline:true,viewport:{width:1440,height:900}})
 const p=await context.newPage(),issues=[],pages=[]
 context.on('page',page=>pages.push(page))
 function monitor(page){
  page.on('pageerror',e=>issues.push(e.message))
  page.on('requestfailed',r=>issues.push([r.url(),r.failure().errorText]))
  page.on('request',r=>{if(/^https?:/.test(r.url()))issues.push(r.url())})
 }
 monitor(p)
 const click=id=>p.click('#'+id)
 const action=k=>p.click('[data-do="'+k+'"]')
 const set=(id,n)=>p.locator('#'+id).fill(String(n))
 const shows=(id,value)=>p.waitForFunction(([k,v])=>document.getElementById(k)?.textContent.includes(v),[id,value])
 const mode=key=>p.waitForSelector('#'+key+'.active')
 const tab=k=>p.click('[data-tab="'+k+'"]')
 const drag=async(x,y)=>{
  await p.mouse.move(695,412);await p.mouse.down()
  await p.mouse.move(695+x,412+y,{steps:8});await p.mouse.up()
 }
 const mapShows=name=>p.waitForFunction(n=>document.getElementById('roomMap').getAttribute('aria-label')?.includes(n),name)
 let loads=0
 p.on('load',()=>loads++)
 await p.goto(local('index.html'))
 await p.waitForSelector('#loading',{state:'hidden',timeout:45000})
 await mode('orbit')
 assert.equal(await p.locator('.shot').count(),25)
 await drag(130,-36);await p.mouse.wheel(0,-250);await p.waitForTimeout(440)
 await click('home');await click('day');await shows('day','日景')
 await click('walk');await mode('walk');await shows('loc','挑空客厅')
 await p.keyboard.down('w');await p.waitForTimeout(380);await p.keyboard.up('w')
 await drag(-77,13)
 await p.locator('.shot',{hasText:'空中花园'}).click()
 await shows('loc','空中花园')
 // Exposed tabletop, immediately below the open book at 1440 × 900.
 await p.mouse.click(587,583)
 await shows('info','花园阅读桌');await shows('info','1.31')
 await p.keyboard.press('Escape')
 await click('cut');await mode('cut');await click('f1');await shows('loc','一层平面')
 await set('height',2.5);await shows('meters','2.50')
 await click('f2');await shows('loc','二层平面');await set('height',1.55)
 await click('person');await mode('person')
 assert.equal(await p.getAttribute('#dress','aria-pressed'),'false')
 await click('dress')
 assert.equal(await p.getAttribute('#dress','aria-pressed'),'true')
 console.log('1 PASS orbit, zoom, light, walk, pick, cut, resident')
 await click('lab');await mode('lab')
 await action('site1');await action('call');await shows('phase','等待接收')
 await action('map');await drag(50,0)
 for(const state of ['已响应','已完成','可呼叫']){
  await action('call');await shows('phase',state)
 }
 console.log('2 PASS call, map, reset')
 await tab('comfort')
 await set('opening',0);await shows('ach','3.0')
 await set('opening',100);await shows('ach','6.7')
 await set('opening',0);await action('glass1');await action('glass0')
 console.log('3 PASS ventilation and glazing')
 await tab('green')
 await action('sky0');await set('hour',12);await set('load',1)
 await shows('balance','余电上网 2.50')
 await set('hour',20);await set('load',6);await shows('balance','电网补电 3.50')
 await action('equipment')
 console.log('4 PASS energy balance and equipment')
 await tab('smart')
 await action('routine3');await shows('brightnessV','29%');await shows('movement','已入座')
 await action('follow');await action('device2')
 await action('routine1');await shows('shadeStatus','全屋')
 await action('routine0');await shows('shadeStatus','恢复')
 console.log('5 PASS movie, away, home')
 await click('cut');await click('f1')
 await p.selectOption('#metric','activity')
 await set('mapTime',19);await mapShows('餐厅  9 人时')
 await drag(40,5);await click('f2');await mapShows('家庭书房')
 await p.selectOption('#metric','temp');await mapShows('°C')
 await p.selectOption('#metric','');await click('orbit');await mode('orbit')
 await shows('loc','泳池庭院')
 assert.equal(loads,1)
 assert.equal(p.url(),local('index.html'))
 assert.equal(pages.length,0)
 assert.deepEqual(issues,[])
 console.log('6 PASS heatmap, restored courtyard, one document load')
 // Separate regression for the optional analysis tool, outside the live run.
 const audit=await context.newPage()
 monitor(audit)
 await audit.goto(local('analysis.html'))
 await audit.waitForSelector('#height:enabled')
 await audit.locator('#date').fill('2026-06-21')
 for(const [hour,value] of [[8,'0.0%'],[12,'100.0%']]){
  await audit.locator('#gardenHour').fill(String(hour))
  assert((await audit.textContent('#shade')).startsWith(value))
 }
 assert.deepEqual(issues,[])
 console.log('PASS offline, optional analysis verified separately')
}finally{await browser.close()}
