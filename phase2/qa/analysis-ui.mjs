import { page, snap, close, errors } from './open.mjs'
import assert from 'node:assert/strict'

try {
  const link = page.locator('a.study')
  assert(await link.isVisible())
  await page.goto(new URL(await link.getAttribute('href'), page.url()).href)
  await page.waitForSelector('#height:enabled')
  const metrics = () => page.evaluate(() => ['flow','power','loss','impact','shade'].map(id => document.getElementById(id).textContent))
  const initial = await metrics()
  assert(initial.every(v => v && !v.includes('NaN')))
  await snap('screening')
  for(const [id,v] of [['height','40'],['kitchenOpen','0'],['delta','0'],['gap','400'],['gardenHour','0']]){
    await page.locator('#'+id).fill(v)
  }
  await page.waitForFunction(initial=>['flow','power','loss','impact','shade'].every((id,i)=>document.getElementById(id).textContent!==initial[i]),initial,{timeout:6500})
  const updated = await metrics()
  assert.match(updated[4],/地平线下/)
  assert.equal(await page.inputValue('#hour'),'0')
  const pending = page.waitForEvent('download')
  await page.click('#download')
  const download = await pending
  await page.click('#reset')
  await page.waitForFunction(()=>document.getElementById('height').value==='0')
  await page.setInputFiles('#file',await download.path())
  await page.waitForFunction(()=>document.getElementById('height').value==='40')
  assert.deepEqual(await metrics(),updated)
  await page.setViewportSize({width:390,height:844})
  await snap('screening-mobile')
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  assert.deepEqual(errors,[])
  console.log('analysis-ui PASS', initial, updated)
} finally { await close() }
