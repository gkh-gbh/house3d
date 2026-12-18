import {page,snap,close,errors} from './open.mjs'
try{
 await snap('first')
 if(!errors.length){
  for(let i of [2,5,1]){await page.evaluate(i=>tour.view(i,null,false),i);await snap('v'+i)}
  await page.click('#cut');await snap('cut')
 }
}finally{await close()}
