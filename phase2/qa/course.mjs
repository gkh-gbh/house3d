// Independent entry points and main-camera throughput for the course demo.
// Run separately from the functional suite, on the machine used to present.
import {page,close,errors,snap} from './open.mjs'
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'

const root=new URL(page.url()).origin
const issues=[],runs=[]
page.on('response',r=>{if(r.status()>=400)issues.push([r.status(),r.url()])})
page.on('requestfailed',r=>issues.push([r.failure().errorText,r.url()]))
const click=id=>page.click('#instrument [data-do="'+id+'"]')
const fill=(id,n)=>page.locator('#'+id).fill(String(n))
const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:15000})
async function open(hash){
 await page.goto(root+'/?qa&demo#'+hash,{waitUntil:'domcontentloaded'})
 await wait(()=>window.tour)
 assert.equal(await page.getAttribute('#dress','aria-pressed'),'true')
 if(['safe','comfort','green','smart'].includes(hash))
  await wait(k=>tour.mode==='lab'&&tour.lab.tab===k,hash)
}
async function measure(name){
 await page.waitForTimeout(1100)
 const data=await page.evaluate(()=>new Promise(resolve=>{
  const {renderer,camera}=tour,render=renderer.render
  const t0=performance.now(),gaps=[]
  let last=t0,frames=0
  renderer.render=function(scene,eye){
   const result=render.call(this,scene,eye)
   if(eye===camera){
    const now=performance.now()
    gaps.push(now-last);last=now;frames++
   }
   return result
  }
  setTimeout(()=>{
   renderer.render=render
   const seconds=(performance.now()-t0)/1000
   gaps.sort((a,b)=>a-b)
   resolve({frames,seconds,fps:frames/seconds,p95:gaps[Math.floor(frames*.95)],over100:gaps.filter(n=>n>100).length,scale:renderer.getPixelRatio()})
  },5000)
 }),null)
 runs.push({name,...data})
 console.log(name,data.frames,data.fps.toFixed(1),'fps',data.over100,'frames >100ms')
}
try{
 await page.setViewportSize({width:1920,height:1080})
 await open('tour')
 await wait(()=>tour.reel.active)
 await measure('tour')
 await open('human')
 await wait(()=>tour.mode==='person')
 await page.locator('#destinations button',{hasText:'家庭书房'}).click()
 await wait(()=>tour.actor.state.route.length>0)
 await measure('resident')
 await open('safe')
 await click('site1');await click('call')
 await wait(()=>tour.lab.data.stage===1)
 await click('map');await measure('safe')
 await snap('defense-safe')
 for(const n of [2,3,0]){
  await click('call');await wait(v=>tour.lab.data.stage===v,n)
 }
 await open('comfort')
 await fill('opening',0)
 await wait(()=>tour.lab.data.window===0)
 await wait(()=>document.querySelector('#wind').textContent==='机械通风')
 const low=await page.textContent('#ach')
 await fill('opening',100)
 await wait(v=>document.querySelector('#ach').textContent!==v,low)
 await measure('comfort');await snap('defense-comfort')
 await open('green')
 await click('sky0');await fill('hour',12);await fill('load',1)
 await wait(()=>tour.lab.power.solar>tour.lab.data.load)
 await measure('green');await snap('defense-green')
 await fill('hour',20);await fill('load',6)
 await wait(()=>tour.lab.power.utility===3.5&&tour.lab.power.solar===0)
 await open('smart')
 await click('routine3')
 await wait(()=>tour.lab.data.brightness===29&&tour.actor.state.dest?.name==='家庭影院')
 await measure('smart')
 await wait(()=>tour.actor.state.sit>.999)
 await page.waitForTimeout(850)
 await snap('defense-smart')
 await open('garden')
 await wait(()=>tour.mode==='walk')
 // Project an exposed corner of the tabletop. The centre ray looks over
 // the book and between the chairs to the tree canopy beyond the site.
 const [x,y]=await page.evaluate(()=>{
  const {camera,items}=tour
  const top=items.find(p=>p.name==='Garden table')
  const q=top.hi.clone().addScalar(-.105)
  q.y=top.hi.y
  camera.updateMatrixWorld()
  q.project(camera)
  return [(1+q.x)*innerWidth/2,(1-q.y)*innerHeight/2]
 })
 await page.mouse.click(x,y)
 assert.equal(await page.evaluate(()=>tour.selected?.name),'Garden table')
 console.log('picked',await page.evaluate(()=>tour.selected.name))
 await page.keyboard.press('Escape')
 await open('safe')
 assert.equal(await page.evaluate(()=>tour.lab.data.stage),0)
 const fps=runs.reduce((s,r)=>s+r.frames,0)/runs.reduce((s,r)=>s+r.seconds,0)
 const gpu=await page.evaluate(()=>{
  const gl=tour.renderer.getContext()
  return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
 })
 console.log(gpu,'mean',fps)
 const record={browser:page.context().browser().version(),gpu,viewport:page.viewportSize(),runs,fps,errors,issues}
 await writeFile('qa/course.json',JSON.stringify(record,null,2))
 assert.deepEqual(errors,[]);assert.deepEqual(issues,[])
 assert(fps>=25,'低于课程平均帧率目标')
}finally{await close()}
