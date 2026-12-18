import {createServer} from 'vite'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
const server=await createServer({server:{port:59832,host:'127.0.0.1',hmr:false}})
await server.listen()
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
try{
 const page=await browser.newPage({viewport:{width:1200,height:750}})
 page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(-1300))})
 page.on('pageerror',e=>{console.error(e.message)})
 await page.goto(server.resolvedUrls.local[0]+'?qa')
 await page.waitForFunction(()=>window.tour)
 for(const i of [0,6,1,7,2,4,11,12]){
   const [jpg,count]=await page.evaluate(i=>{
    if(i<11)tour.view(i,null,false);else if(i===11)tour.lab.enter('green');else {tour.view(0,null,false);document.querySelector('#day').click()}
    tour.draw(performance.now());return [tour.renderer.domElement.toDataURL('image/jpeg',.92).split(',')[1],tour.renderer.info.render]
   },i)
   fs.writeFileSync('qa/garden'+i+'.jpg',Buffer.from(jpg,'base64'))
   console.log(i,count)
 }
}finally{await browser.close();await server.close()}
