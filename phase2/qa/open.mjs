import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import fs from 'node:fs'
export const serve=spawn(process.execPath,['scripts/serve.mjs'])
const url=(await once(serve.stdout,'data'))[0].toString().match(/http:\/\/[^\s]+/)[0]
export const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
export const page=await browser.newPage({viewport:{width:1440,height:900}})
export const errors=[]
page.on('pageerror',e=>{console.log(e);errors.push(e.message)})
page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404')){errors.push(m.text());console.log(m.text().slice(-1300))}})
await page.goto(url+'?qa',{waitUntil:'domcontentloaded',timeout:65000}).catch(async e=>{await browser.close();serve.kill();throw e})
await page.waitForFunction(()=>window.tour,{},{timeout:45000}).catch(async e=>{console.log(await page.locator('body').innerText());await browser.close();serve.kill();throw e})
export const snap=async name=>{await page.waitForTimeout(380);await page.screenshot({path:'qa/'+name+'.jpg',quality:92,timeout:30000})}
export const close=async()=>{await browser.close();serve.kill();if(errors.length)process.exitCode=1}
console.log(await page.evaluate(()=>{const gl=tour.renderer.getContext();return [gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),tour.renderer.info.render]}))
