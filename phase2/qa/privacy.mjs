import {page,close,snap,errors} from './open.mjs'
import assert from 'node:assert/strict'

const panel = page.locator('#privacyPanel')
const state = (zone,mode) => panel.locator(`[data-zone="${zone}"] [data-mode="${mode}"]`)
const outside = [-9.50,1.5,8.6]
const inside = [-9.50,1.5,7.25]

// Read an actual patch of rendered pixels, once from each side of the
// children's room south window. Fixed time removes animation noise.
async function sample(eye) {
  return page.evaluate(eye=>{
    const {camera,renderer,draw}=tour
    camera.position.set(...eye)
    camera.lookAt(eye[0],eye[1],7.9)
    draw(100)
    const gl=renderer.getContext()
    const pixels=new Uint8Array(32*32*4)
    gl.readPixels(gl.drawingBufferWidth/2-16,gl.drawingBufferHeight/2-16,32,32,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    const mean=[0,0,0]
    for(let i=0;i<pixels.length;i+=4) for(let k=0;k<3;k++)mean[k]+=pixels[i+k]/1024
    return mean
  },eye)
}
const diff=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]))

try {
  await page.click('#privacy')
  assert(await panel.isVisible())
  await state(1,1).click()
  await snap('privacy')
  await state(-1,0).click()
  await page.evaluate(()=>tour.view(3,null,false))
  const clearOutside=await sample(outside),clearInside=await sample(inside)
  await state(1,2).click()
  const oneOutside=await sample(outside),oneInside=await sample(inside)
  assert(diff(clearOutside,oneOutside)>12,'单向模式未遮挡室外视线')
  assert(diff(clearInside,oneInside)<3,'单向模式阻挡了室内视线')
  await sample(outside)
  await page.mouse.click(720,450)
  assert.equal(await page.evaluate(()=>tour.selected?.mat),'glass','不能穿透镜面点击室内陈设')
  await page.keyboard.press('Escape')
  await page.click('#privacy')
  await state(1,1).click()
  assert(diff(clearInside,await sample(inside))>12)
  assert(diff(clearOutside,await sample(outside))>12)
  assert.equal(await state(0,0).getAttribute('aria-pressed'),'true')

  await panel.locator('input').check()
  assert(await state(1,2).isDisabled())
  assert.equal(await state(-1,1).getAttribute('aria-pressed'),'true')
  await page.click('#day')
  await page.click('#privacy')
  assert(await state(1,1).isEnabled())
  assert.equal(await state(1,1).getAttribute('aria-pressed'),'true')
  assert.equal(await state(0,0).getAttribute('aria-pressed'),'true')
  await state(-1,1).click()
  const covered=await page.evaluate(()=>{
    const {items}=tour
    const glass=items.filter(p=>p.mat==='glass')
    let active=0,moving=0
    for(const part of glass){
      const film=part.mesh.getObjectByName('Privacy film')
      const expected=['A1 Envelope','B1 Upper walls'].includes(part.col)&&/^(Glazing|Pane|Clerestory)(\.|$)/.test(part.name)
      const index=part.mesh.geometry.index.array[part.start*3]
      const coated=!!film?.visible&&film.geometry.index.array.includes(index)
      if(coated!==expected)throw Error('隐私分区范围错误 '+part.name)
      if(coated){
        active++
        if(part.id||part.slider)moving++
      }
    }
    return [active,moving]
  })
  assert(covered[0]>=56 && covered[1]===6)
  await page.keyboard.press('Escape')
  assert(await panel.isHidden())
  await page.evaluate(()=>tour.view(21,null,false))
  await page.click('#childVent')
  await page.waitForFunction(()=>tour.doors.get('CHILD.VENT').userData.open===1)
  await page.evaluate(()=>{tour.doors.get('SUITE.SLIDE').userData.manual=true})
  await page.waitForFunction(()=>tour.doors.get('SUITE.SLIDE').userData.open===1)
  await page.click('#lab')
  await page.click('[data-tab="comfort"]')
  await page.locator('#opening').fill('100')
  await page.waitForFunction(()=>{
    const pane=tour.items.find(p=>p.mat==='glass' && p.id==='COMFORT.WINDOW.L')
    return pane.mesh.parent.rotation.x>.8 && tour.doors.get('COMFORT.PATIO.W').userData.open===1
  },null,{timeout:8000})
  assert(await page.evaluate(()=>{
    const moving=tour.items.filter(p=>p.mat==='glass' && (p.slider || p.id==='CHILD.VENT' || /^COMFORT\.(PATIO|WINDOW)/.test(p.id)))
    return moving.length===6 && moving.every(({mesh})=>{
      const film=mesh.getObjectByName('Privacy film')
      return film.visible && film.matrixWorld.equals(mesh.matrixWorld)
    })
  }))
  await page.click('#orbit')
  await page.click('#cut')
  await page.click('#f1')
  assert(await page.evaluate(()=>tour.batches.filter(m=>m.userData.layer==='upper').every(m=>!m.visible)))

  for(const [width,height] of [[1366,768],[1200,920],[1055,800],[841,840],[844,390],[390,844],[320,568]]){
    await page.setViewportSize({width,height})
    const layout=await page.evaluate(()=>{
      const button=document.querySelector('#privacy').getBoundingClientRect()
      const toolbar=document.querySelector('header .tools').getBoundingClientRect()
      const modes=document.querySelector('#modes').getBoundingClientRect()
      return {visible:button.x>0 && toolbar.right<=innerWidth,clear:modes.right<=toolbar.x || modes.y>=toolbar.bottom}
    })
    assert(layout.visible && layout.clear,'顶部隐私按钮冲突 '+width)
  }
  await page.click('#privacy')
  await state(-1,0).click()
  await snap('privacy-mobile')
  assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await state(9,2).click()
  await page.keyboard.press('Escape')
  assert(await panel.isHidden())
  assert.deepEqual(errors,[])
  console.log('privacy PASS',covered,{clearInside,oneInside,clearOutside,oneOutside})
} finally {
  await close()
}
