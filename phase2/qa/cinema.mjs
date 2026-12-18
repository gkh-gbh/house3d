import {page,snap,close,errors} from './open.mjs'
import assert from 'node:assert/strict'
try{
 const scales=await page.evaluate(()=>{
  const {renderer,adaptFrame}=tour, sample=()=>renderer.getPixelRatio()
  const pump=(ms,n)=>{adaptFrame(1200);for(let i=0;i<n;i++)adaptFrame(ms);return sample()}
  return [pump(10,800),pump(100,30),pump(10,800)]
 })
 assert.ok(scales[1]<scales[0]);assert.equal(scales[2],scales[0])
 console.log('adaptive buffer',scales)
 await snap('home')
 await page.locator('.shot').nth(6).click()
 assert.ok(await page.evaluate(()=>tour.camera.matrixWorld.elements[5]>.2))
 await page.click('#playTour')
 await page.keyboard.press('Space')
 for(const [i,t] of [3,10,15,21,26,32,39,46].entries()){
  await page.evaluate(t=>tour.reel.seek(t),t)
  await snap('take'+i)
 }
 await page.keyboard.press('ArrowLeft')
 assert.equal(await page.locator('#cineName').innerText(),'空中花园')
 await page.click('#endFilm')
 assert.equal(await page.evaluate(()=>tour.mode),'walk')
 await page.evaluate(()=>location.hash='tour')
 await page.waitForFunction(()=>tour.reel.active)
 await page.evaluate(()=>tour.reel.seek(49.92))
 await page.waitForFunction(()=>!tour.reel.active)
 await page.click('#orbit');await page.waitForTimeout(880)
 await page.setViewportSize({width:390,height:844});await snap('portrait')
 await page.click('#playTour'); await page.keyboard.press('Escape')
 await page.evaluate(()=>location.hash='sleep')
 await page.waitForFunction(()=>tour.lab.tab==='smart'&&tour.lab.data.routine===2)
 assert.deepEqual(errors,[])
 console.log('cinema PASS')
}finally{await close()}
