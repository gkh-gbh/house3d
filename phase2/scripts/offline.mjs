// Build a file:// edition for a classroom PC without a Node or Python runtime.
// All URLs are local. Classic scripts and CSS load from the same extracted folder.
import {build} from 'vite'
import {readFile,writeFile,mkdir,copyFile,cp} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const out=resolve('dist/offline')
await mkdir(out,{recursive:true})
await cp('dist/views',out+'/views',{recursive:true})
await copyFile('THREE-LICENSE.txt',out+'/THREE-LICENSE.txt')
for(const name of ['index.json','villa.glb','Jett.glb']){
 const data=await readFile('dist/'+name)
 const mime=name.endsWith('.json')?'application/json':'model/gltf-binary'
 // Decode in chunks to avoid building a second full-size JS string per byte.
 const chunks=[]
 for(let i=0;i<data.length;i+=131072)chunks.push(data.subarray(i,i+131072).toString('base64'))
 const body='window.atriumFiles??={};window.atriumFiles['+JSON.stringify(name)+']=URL.createObjectURL(new Blob('+JSON.stringify(chunks)+'.map(s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))),{type:"'+mime+'"}))'
 await writeFile(out+'/'+name+'.js',body)
}
for(const page of ['index','analysis']){
 const files=page==='index'?['index.json','villa.glb','Jett.glb']:['index.json']
 const html=await readFile('dist/'+page+'.html','utf8')
 const entry=html.match(/<script type="module"[^>]+src="([^"]+)"/)[1]
 const style=html.match(/<link rel="stylesheet"[^>]+href="([^"]+)"/)[1]
 const bundle=await build({configFile:false,publicDir:false,logLevel:'warn',
  build:{write:false,lib:{entry:resolve('dist',entry),name:'Atrium',formats:['iife']}}})
 const js=(Array.isArray(bundle)?bundle[0]:bundle).output.find(x=>x.type==='chunk').code
 await writeFile(out+'/'+page+'.js',js)
 await copyFile(resolve('dist',style),out+'/'+page+'.css')
 const scripts=[...files,page].map(f=>'<script defer src="./'+f+'.js"></script>').join('\n')
 await writeFile(out+'/'+page+'.html',html
  .replace(/<script type="module".*?<\/script>/,scripts)
  .replace(/<link rel="modulepreload".*?>/g,'')
  .replace(/<link rel="stylesheet".*?>/,'<link rel="stylesheet" href="./'+page+'.css">'))
}
await copyFile('public/demo.html',out+'/demo.html')
console.log('Offline demo:',out+'/demo.html')
