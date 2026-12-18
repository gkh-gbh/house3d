import {page,close,snap,errors} from './open.mjs'
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'

const panel = page.locator('#privacyPanel')
const state = (zone,mode) => panel.locator(`[data-zone="${zone}"] [data-mode="${mode}"]`)
const outside = [-9.50,1.5,8.6]
const inside = [-9.50,1.5,7.25]

// Read an actual patch of rendered pixels, once from each side of the
// children's room south window. Fixed time removes animation noise.
async function sample(eye,target=[eye[0],eye[1],7.9]) {
  return page.evaluate(([eye,target])=>{
    const {camera,renderer,draw}=tour
    camera.position.set(...eye)
    camera.lookAt(...target)
    draw(100)
    const gl=renderer.getContext()
    const pixels=new Uint8Array(32*32*4)
    gl.readPixels(gl.drawingBufferWidth/2-16,gl.drawingBufferHeight/2-16,32,32,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    const mean=[0,0,0]
    for(let i=0;i<pixels.length;i+=4) for(let k=0;k<3;k++)mean[k]+=pixels[i+k]/1024
    return mean
  },[eye,target])
}
const diff=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]))

// Export two views from the same camera without controls obscuring the floor.
async function windowView(name) {
  const image=await page.evaluate(()=>{
    const {camera,renderer,draw}=tour
    camera.position.set(-8.67,1.65,4.82)
    camera.lookAt(-10.52,.65,7.33)
    draw(100)
    return renderer.domElement.toDataURL('image/jpeg',.94)
  })
  await writeFile('qa/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
}
// A patch of direct sunlight on the children's room floor, away from the
// window itself. Test the shadow map independently of the visible film.
async function floorLight() {
  return page.evaluate(()=>{
    const {camera,renderer,draw}=tour
    camera.position.set(-9.22,1.9,6.5)
    camera.lookAt(-9.22,.02,6.49)
    draw(100)
    const gl=renderer.getContext(), pixels=new Uint8Array(32*32*4)
    gl.readPixels(gl.drawingBufferWidth*.62-16,gl.drawingBufferHeight*.22-16,32,32,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    let mean=0
    for(let i=1;i<pixels.length;i+=4) mean+=pixels[i]/1024
    return mean
  })
}

try {
  assert.equal(await state(10,1).getAttribute('aria-pressed'),'true')
  assert.equal(await panel.locator('[data-mode="0"][aria-pressed="true"]').count(),11)
  await page.click('#privacy')
  assert(await panel.isVisible())
  await state(1,1).click()
  await snap('privacy')
  await page.evaluate(()=>tour.view(5,null,false))
  const atrium=()=>sample([5.35,5.25,3.5],[6,5.25,3.5])
  const initial=await atrium()
  await state(-1,0).click()
  assert.equal(await state(10,0).getAttribute('aria-pressed'),'true')
  assert(diff(initial,await atrium())>12,'主卧中庭窗默认应遮蔽，可由用户切回透明')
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
  await state(-1,0).click()
  await windowView('light-weather')
  const sun=await floorLight()
  await state(10,1).click()
  assert(Math.abs(await floorLight()-sun)<2,'主卧遮蔽不应改变儿童房采光')
  await state(1,1).click()
  await windowView('light-indoor')
  const shade=await floorLight()
  assert(sun-shade>10,'遮蔽后地面直射光未消退 '+[sun,shade])
  await state(1,2).click()
  assert(Math.abs(await floorLight()-sun)<2,'单向窗应保留采光')
  await state(1,0).click()
  assert(Math.abs(await floorLight()-sun)<2,'透明窗未恢复采光')
  await state(-1,1).click()
  const covered=await page.evaluate(()=>{
    const {items}=tour
    const glass=items.filter(p=>p.mat==='glass')
    let active=0,moving=0,study=0,atrium=0
    for(const part of glass){
      const film=part.mesh.getObjectByName('Privacy film')
      const library=part.col==='B9 Library'&&/^Library glazing(\.|$)/.test(part.name)
      const expected=library||(['A1 Envelope','B1 Upper walls'].includes(part.col)&&/^(Glazing|Pane|Clerestory)(\.|$)/.test(part.name))
      const index=part.mesh.geometry.index.array[part.start*3]
      const coated=!!film?.visible&&film.geometry.index.array.includes(index)
      if(coated!==expected)throw Error('隐私分区范围错误 '+part.name)
      if(coated){
        const zone=film.geometry.attributes.pane.getZ(index)
        if(library&&zone!==11)throw Error('书房窗未独立分区')
        // The north panes enclose the study. South of its partition the
        // same wall belongs to the living room facing the outdoor terrace.
        if(part.col==='B1 Upper walls'&&Math.abs(part.lo.x+6)<.1&&part.hi.z-part.lo.z>.1){
          const room=part.hi.z<=1.39?11:0
          if(zone!==room)throw Error('中庭西侧玻璃分区错误 '+part.name)
        }
        if(zone===10)atrium++
        if(zone===11)study++
        active++
        if(part.id||part.slider)moving++
      }
    }
    return {active,moving,study,atrium}
  })
  assert.equal(covered.active,65)
  assert.equal(covered.moving,7)
  assert.equal(covered.study,11)
  assert.equal(covered.atrium,2)
  await page.keyboard.press('Escape')
  assert(await panel.isHidden())
  await page.evaluate(()=>tour.view(21,null,false))
  await page.click('#childVent')
  await page.waitForFunction(()=>tour.doors.get('CHILD.VENT').userData.open===1)
  await page.evaluate(()=>{for(const id of ['SUITE.SLIDE','DOOR.13'])tour.doors.get(id).userData.manual=true})
  await page.waitForFunction(()=>['SUITE.SLIDE','DOOR.13'].every(id=>tour.doors.get(id).userData.open===1))
  await page.click('#lab')
  await page.click('[data-tab="comfort"]')
  await page.locator('#opening').fill('100')
  await page.waitForFunction(()=>{
    const pane=tour.items.find(p=>p.mat==='glass' && p.id==='COMFORT.WINDOW.L')
    return pane.mesh.parent.rotation.x>.8 && tour.doors.get('COMFORT.PATIO.W').userData.open===1
  },null,{timeout:8000})
  assert(await page.evaluate(()=>{
    const moving=tour.items.filter(p=>p.mat==='glass' && (p.slider || p.id==='CHILD.VENT' || p.id==='DOOR.13' || /^COMFORT\.(PATIO|WINDOW)/.test(p.id)))
    return moving.length===7 && moving.every(({mesh})=>{
      const film=mesh.getObjectByName('Privacy film')
      return film.visible && film.castShadow && film.matrixWorld.equals(mesh.matrixWorld)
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
  await state(11,2).click()
  assert.equal(await state(10,0).getAttribute('aria-pressed'),'true')
  await page.keyboard.press('Escape')
  assert(await panel.isHidden())
  assert.deepEqual(errors,[])
  console.log('privacy PASS',covered,{sun,shade,clearInside,oneInside,clearOutside,oneOutside})
} finally {
  await close()
}
