import * as T from 'three'
// Each take has its own short, clear dolly path. A dark cut avoids flying through walls.
const takes=[
 ['暮色庭院','THE RESIDENCE',7,[-13.1,8.3,39.3],[-6.3,5.28,35.4],[0,2.42,6.7],[0,2.75,6.7],39,40],
 ['池畔廊檐','THE LOGGIA',5,[6.83,2.24,19.64],[2.92,1.64,18.62],[.65,2.55,4.34],[-.75,2.49,3.95],54,52],
 ['挑空客厅','THE SALON',7,[-5.13,1.49,4.49],[-3.36,1.79,4.68],[.21,1.54,.3],[.41,2.85,.39],61,67],
 ['儿童卧室与书房','THE CHILDREN’S ROOM',5,[-11.92,1.55,7.2],[-10.78,1.42,7.02],[-10.35,1.41,2.45],[-8.46,1.15,3.42],69,67],
 ['主人套房','THE SUITE',6,[7.81,5.12,5.28],[8.66,5.34,5.36],[11.9,4.9,2.22],[11.75,4.94,2.55],66,70],
 ['家庭书房','THE FAMILY LIBRARY',6,[-7.22,5.44,-4.04],[-7.32,5.22,-1.3],[-10.27,4.96,-1.51],[-12.04,5.15,-1.96],76,71],
 ['空中花园','THE ROOF GARDEN',6,[-6.78,5.39,4.12],[-7.03,5.18,5.95],[-9.58,4.95,5.16],[-9.59,4.73,4.37],74,66],
 ['镜庭','ATRIUM RESIDENCE',8,[4.68,2.37,29.49],[-2.1,6.34,38.65],[.32,2.86,6.67],[0,2.4,6.5],44,40]
]
const $=id=>document.getElementById(id)
export function cinema(camera,finish){
 const length=takes.reduce((s,r)=>s+r[2],0),list=$('chapters')
 let at=0,playing=false,live=false,chapter=-1,starts=[]
 let sum=0
 for(const [i,t] of takes.entries()){
  starts.push(sum);sum+=t[2]
  const b=document.createElement('button')
  b.title=t[0];b.setAttribute('aria-label','跳转到'+t[0]);b.style.flex=t[2]
  b.append(document.createElement('i'))
  b.onclick=()=>seek(starts[i]+.46)
  list.append(b)
 }
 function toggle(active){
  playing=active
  $('transport').textContent=playing?'暂停':'播放'
  $('transport').classList.toggle('playing',playing)
 }
 const clock=t=>'0:'+String(Math.floor(t)).padStart(2,'0')
 function seek(sec){
  at=T.MathUtils.clamp(sec,0,length)
  const i=starts.findLastIndex(v=>v<=at)
  const [name,sub,dur,a,b,c,d,f,g]=takes[i]
  if(chapter!==i){
   chapter=i
   $('cineName').textContent=name
   $('cineSub').textContent='0'+(i+1)+'   /   '+sub
  }
  const x=at-starts[i],k=x/dur,u=k*.36+.64*k*k*(3-2*k)
  const blend=(p,q)=>new T.Vector3(...p).lerp(new T.Vector3(...q),u)
  camera.position.copy(blend(a,b));camera.lookAt(blend(c,d))
  camera.fov=Math.min(96,T.MathUtils.lerp(f,g,u)*Math.max(1,Math.pow(1.38/camera.aspect,.51)))
  camera.updateProjectionMatrix()
  $('timecode').textContent=clock(at)+' / '+clock(length)
  $('curtainFade').style.opacity=Math.max(0,1-Math.min(x,dur-x)/.39)
  for(const [j,btn] of [...list.children].entries())btn.firstChild.style.transform='scaleX('+(j<i?1:j===i?k:0)+')'
 }
 $('transport').onclick=()=>{if(at>=length)seek(0);toggle(!playing)}
 $('endFilm').onclick=finish
 const hide=()=>{live=false;toggle(false);document.body.classList.remove('cinematic');$('cinema').hidden=true}
 return {hide,seek,
  get active(){return live},
  start(){live=true;document.body.classList.remove('clean');document.body.classList.add('cinematic');$('cinema').hidden=false;toggle(true);seek(0)},
  key(code){
   if(code==='Escape')finish()
   if(code==='Space')$('transport').click()
   if(code==='ArrowLeft'||code==='ArrowRight')seek(starts[T.MathUtils.clamp(chapter+(code==='ArrowRight'?1:-1),0,takes.length-1)]+.5)
  },
  update(dt){if(!playing)return
   if(at+dt>=length){finish();return}
   seek(at+dt)
  }
 }
}
