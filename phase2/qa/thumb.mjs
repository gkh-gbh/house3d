import {page,snap,close} from './open.mjs'
import fs from 'node:fs'
fs.mkdirSync('public/views',{recursive:true})
try{
 const count=await page.locator('.shot').count()
 for(let i=0;i<count;i++){
  const data=await page.evaluate(async i=>{
   tour.view(i,null,false)
   tour.updateDoors(.4)
   tour.draw(700)
   const source=document.querySelector('#scene'), c=document.createElement('canvas')
   c.width=324;c.height=232
   const ctx=c.getContext('2d')
   ctx.imageSmoothingQuality='high';ctx.drawImage(source,0,0,c.width,c.height)
   return c.toDataURL('image/jpeg',.94).split(',')[1]
  },i)
  fs.writeFileSync('public/views/'+i+'.jpg',Buffer.from(data,'base64'))
 }
}finally{await close()}
