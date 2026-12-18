// Run independently of the main preview and production build.
import {createServer} from 'vite'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
await server.listen()
const errors=[]
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:1320,height:820}})
 page.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
 page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404')){errors.push(m.text());console.log(m.text().slice(-350))}})
 await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/?qa#smart',{timeout:60000})
 await page.waitForFunction(()=>window.tour?.lab.tab==='smart',{},{timeout:60000})
 await page.evaluate(()=>window.requestAnimationFrame=()=>0)
 await page.waitForTimeout(200)
 const advance=async(mode,mark,name)=>{
  const sample=await page.evaluate(({mode,mark})=>{
   const {actor,lab,draw,updateDoors}=tour,s=actor.state
   if(mode>=0)document.querySelector('[data-do=routine'+mode+']').click()
   const statuses=new Set(),p=o=>o.getWorldPosition(actor.man.position.clone())
   let prev=p(actor.head),jump=0
   for(let i=0;i<2400;i++){
    lab.update(1/30);updateDoors(1/30);statuses.add(s.status)
    if(s.rest)jump=Math.max(jump,p(actor.head).distanceTo(prev))
    prev=p(actor.head)
    if(mark==='return'?s.sit===1&&!s.rest&&s.status==='已入座':mark==='up'?s.rest<=.45:s.rest>=mark)break
   }
   // Allow the 120 ms panel refresh to catch the terminal posture.
   if(mark===1||mark==='return')for(let i=0;i<6;i++)lab.update(1/30)
   draw(lab.data.time*1000)
   const summary=b=>p(b).toArray().map(v=>+v.toFixed(3)).join(',')
   return {at:s.rest,status:[...statuses],jump,hip:summary(actor.hips),head:summary(actor.head),legs:actor.legs.map(l=>[l.knee,l.foot,l.hand].map(summary))}
  },{mode,mark})
  console.log(name,sample)
  if(name)await page.screenshot({path:'qa/rest-'+name+'.jpg',quality:91,timeout:45000})
  return sample
 }
 const edge=await advance(2,.297,'edge')
 assert(edge.status.includes('上楼')&&edge.status.includes('床边落座'))
 await advance(-1,.53,'lift')
 await advance(-1,.76,'turn')
 const settled=await advance(-1,1,'asleep')
 assert(settled.status.includes('已躺下'))
 assert.ok(await page.evaluate(()=>{
  const {actor}=tour,figure=actor.body
  const rest=()=>actor.state.rest===1&&actor.state.status==='已躺下'
  actor.setJett(true)
  const on=rest()&&actor.body.visible&&!figure.visible
  actor.setJett(false)
  return on&&rest()&&actor.body===figure&&figure.visible&&figure.name==='Resident'
 }),'smart routines must preserve the sleeping posture when changing models')
 const [x,y,z]=settled.head.split(',').map(Number)
 assert(x>11.77&&x<12.28&&y>4.76&&y<4.89&&z>1.72&&z<2.62,'head must rest on the near pillow')
 assert(settled.legs.every(([,foot])=>Math.abs(+foot.split(',')[1]-4.70)<.03),'heel height')
 assert(settled.jump<.06,'recline continuity')
 const up=await advance(3,'up','wake')
 assert(up.status.includes('起床')&&up.jump<.06)
 const back=await advance(-1,'return','return')
 assert(back.status.includes('下楼')&&back.status.includes('已入座'))
 assert.deepEqual(errors,[])
}finally{await browser.close();await server.close()}
