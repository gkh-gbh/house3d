import {page,close,snap,errors} from './open.mjs'
try{
 for(const i of [0,2,5,7,1,3,6,9]){
  await page.evaluate(i=>tour.view(i,null,false),i)
  await snap('new'+i)
 }
 await page.evaluate(()=>tour.view(0,null,false))
 await page.click('#day');await snap('sun')
 await page.setViewportSize({width:390,height:844})
 await snap('compact')
 console.log('errors',errors.length)
}finally{await close()}
