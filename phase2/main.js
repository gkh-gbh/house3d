import {floorMap} from './floor-map.js'
import './floor-map.css'
import {cinema} from './cinema.js'
import {doorSign,ease,lobbyDoors,slideOffset,ventAngle} from './motion.js'
import './edition.css'
import {systems} from './systems.js'
import './systems.css'
import {actorSystem} from './actor.js'
import {follow} from './follow.js'
import {lobbyObstacles,solid,places} from './routes.js'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {kitchenControls} from './kitchen.js'
import {privacyBlocks,camera,scene,renderer,resize,adaptFrame,load,draw,setLayer,lighting,items,meta,batches,doors} from './scene.js'
const $=s=>document.querySelector(s),canvas=$('#scene'),V=(...a)=>new T.Vector3(...a)
const paths={scenes:'M3 11 12 3l9 8v10H3z M8 13q4-4 8 0 M10 16q2-2 4 0 M12 19h.01',person:'M8 6a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21v-3a8 6 0 0 1 16 0v3z',orbit:'M4 12a8 8 0 1 1 4 7M4 6v6h6 M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',walk:'M13 5a1.7 1.7 0 1 0 0-3.4A1.7 1.7 0 0 0 13 5M5 13l2-5 5-1 3 5 4 1 M12 7l-2 7 5 3 1 5 M10 14l-2 5-4 2',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',moon:'M20.6 14.1A9 9 0 0 1 9.9 3.4a9 9 0 1 0 10.7 10.7Z',sun:'M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1',help:'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0M9 9a3 3 0 1 1 4 3l-1 1v1M12 17h.01',full:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',home:'M2 11l10-9 10 9M5 9v12h5v-7h4v7h5V9',plus:'M4 12h16M12 4v16',minus:'M4 12h16',camera:'M3 6h5l2-3h4l2 3h5a1 1 0 0 1 1 1v13H2V7zM8 13a4 4 0 1 0 8 0a4 4 0 1 0-8 0',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',close:'M6 6l12 12M6 18L18 6'}
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
for(const b of document.querySelectorAll('[data-icon]')){b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon));b.setAttribute('aria-label',b.title||b.textContent)}
const views=[
 ['泳池庭院','户外',[-10.15,8.22,37.4],[0,2.21,6.8],40],
 ['全景鸟瞰','户外',[23.4,21.5,33.1],[0,.49,4.8],46],
 ['挑空客厅','一层',[-5.26,1.61,4.38],[.27,2.66,-.31],64],
 ['儿童卧室','一层',[-11.49,1.63,7.33],[-10.35,1.23,2.9],69],
 ['家庭影院','一层',[6.53,1.66,7.24],[10.58,1.28,1.06],60],
 ['主人套房','二层',[7.98,5.36,5.38],[11.58,4.98,2.35],65],
 ['空中花园','二层',[-6.67,5.39,5.47],[-9.56,4.95,4.53],76],
 ['池畔露台','户外',[5.21,1.27,18.61],[-1.49,3.17,4.75],59],
 ['衣帽间','二层',[7.98,5.43,-.72],[8.86,5.12,-3.37],72],
 ['主卫干区','二层',[11.65,5.43,-.76],[10.05,5.01,-2.28],74],
 ['主卫湿区','二层',[11.22,5.43,-2.47],[11.32,4.936,-5.23],76],
 ['客房','一层',[-9.14,1.63,.38],[-11.85,1.06,-1.49],76],
 ['共用客卫','一层',[-6.48,1.63,-2.42],[-8.1,1.28,-4.7],76],
 ['中式热厨','一层',[-4.72,1.63,-3.94],[-.92,1.22,-4.79],76],
 ['入户平台','户外',[2.86,1.49,-12.9],[2.86,1.58,-5.9],52],
 ['健身房','一层',[6.65,1.63,-1.35],[11.8,1.12,-3.58],69],
 ['家庭书房','二层',[-7.02,5.43,-3.86],[-10.37,4.93,-1.36],77],
 ['儿童书房','一层',[-10.34,1.63,5.12],[-6.57,1.16,6.39],66],
 ['C形操作台','一层',[.87,1.63,-2.93],[-3.44,1.14,-4.29],71],
 ['影院通道','一层',[6.83,1.63,4.28],[7.98,1.35,-.25],68],
 ['开敞餐厅','一层',[-7.2,1.63,3.84],[-6.67,1.15,-3.55],79],
 ['窗边书架','一层',[-9.34,1.63,5.29],[-12.58,1.02,5.95],70],
 ['餐厨衔接','一层',[1.94,1.63,.08],[-2.42,1.37,-3.2],74],
 ['花园入口','二层',[-7.57,5.43,-1.92],[-7.57,5.12,3.6],73],
 ['南窗阅读','二层',[-11.77,5.43,-1.92],[-10.37,4.86,1.16],76]
]
const orbit=new OrbitControls(camera,canvas)
orbit.enableDamping=false;orbit.minDistance=.36;orbit.maxDistance=64;orbit.maxPolarAngle=Math.PI*.492
const keys=new Set(),ray=new T.Raycaster(),pointer=new T.Vector2()
let mode='orbit',floor=1,index=0,dusk=true,selected=null,drag=null,yaw=0,pitch=0,foot=0,tween,ready=false,last=0,dirty=true,toast,colliders=[],stairMode=false
const showMap=floorMap(camera,()=>dirty=true)
const cutHeight=()=>Number($('#height').value)+(floor===1?0:3.8)
function notice(msg){clearTimeout(toast);$('#notice').textContent=msg;$('#notice').hidden=false;toast=setTimeout(()=>$('#notice').hidden=true,2500)}
const kitchen=kitchenControls(scene,doors,notice)
const roomGroups=[[3,17,21,20,12,11],[4,19,15],[13,18,22],[16,24,23,6]]
function toggleVent(){
 const data=doors.get('CHILD.VENT').userData
 data.manual=!data.manual
 const button=$('#childVent')
 button.textContent=data.manual?'关闭气窗':'打开气窗'
 button.setAttribute('aria-pressed',String(data.manual))
 if(selected?.id==='CHILD.VENT')$('#action').textContent=button.textContent
 dirty=true
}
$('#childVent').onclick=toggleVent
for(const targets of roomGroups){
 for(const n of targets){
  const b=document.createElement('button')
  b.dataset.visit=n;b.textContent=views[n][0];b.onclick=()=>view(n)
  $('#stairs').insertBefore(b,$('#kitchenDoor'))
 }
}
function roomNav(){
 const group=mode==='walk'&&!stairMode&&roomGroups.find(list=>list.includes(index))
 // Keep five controls on small screens, including the vent switch.
 const links=group!==roomGroups[0]?group:index===21?[3,17,21,20]:
  [11,12,20].includes(index)?[3,17,20,12,11]:[3,17,21,20,12]
 for(const b of [$('#up'),$('#down')])b.hidden=!!group
 for(const b of document.querySelectorAll('#stairs [data-visit]')){
  const n=Number(b.dataset.visit)
  b.hidden=!links||!links.includes(n)
  b.classList.toggle('current',n===index)
 }
 $('#childVent').hidden=!group||index!==21
 kitchen.show(group===roomGroups[2])
}
function ui(){
 if(mode!=='cut')showMap(0)
 roomNav()
 for(const b of document.querySelectorAll('#modes button'))b.classList.toggle('active',b.id===mode)
 $('#people').hidden=mode!=='person';$('footer').hidden=['person','lab'].includes(mode);$('#suiteNav').hidden=mode!=='walk'||![5,8,9,10].includes(index)||stairMode;$('#stairs').hidden=mode!=='walk'||!$('#suiteNav').hidden;$('#floor').hidden=mode!=='cut'
 $('#touch').hidden=!['walk','person'].includes(mode)||!matchMedia('(pointer:coarse)').matches
 for(const i of [1,2])$('#f'+i).classList.toggle('active',i===floor)
 $('#meters').textContent=Number($('#height').value).toFixed(2)+' m'
 $('#counter').textContent=mode==='cut'?'0'+floor+' / 02':String(index+1).padStart(2,'0')+' / '+String(views.length).padStart(2,'0')
 $('#level').textContent=mode==='cut'?'建筑剖视':views[index][1]
 $('h1').textContent=mode==='cut'?['一层平面','二层平面'][floor-1]:views[index][0]
 $('#tips').textContent=mode==='walk'?'WASD 移动 · 拖动转头\n点击物件查看信息':'拖动旋转 · 滚轮缩放\n点击物件查看信息'
 for(const [i,b] of [...document.querySelectorAll('.shot')].entries())b.classList.toggle('selected',mode!=='cut'&&i===index)
 $('.selected')?.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'})
 if(stairMode){$('h1').textContent='中庭楼梯';$('#level').textContent='步行漫游';$('#counter').textContent='1F ↕ 2F';$('.selected')?.classList.remove('selected')}
 $('#day').innerHTML=icon(dusk?'moon':'sun')+(dusk?'暮色':'日景')
 $('#day').title=dusk?'切换至日景':'切换至暮色'
}
function orient(){
 camera.rotation.order='YXZ';camera.rotation.set(pitch,yaw,0)
 const v=V();camera.getWorldDirection(v);orbit.target.copy(camera.position).addScaledVector(v,4)
}
function place(p,q,fov,animate=false){
 const a=V(...p),b=V(...q)
 const portrait=camera.aspect<1.35
 if(portrait&&mode!=='walk')a.sub(b).multiplyScalar(Math.min(3.5,1.42/camera.aspect)).add(b)
 tween=null
 if(animate&&mode==='orbit'&&camera.position.distanceTo(a)>1){
  tween={t:performance.now(),from:camera.position.clone(),at:orbit.target.clone(),f:camera.fov,a,b,fov}
 }else{
  camera.position.copy(a);orbit.target.copy(b);camera.fov=fov;camera.updateProjectionMatrix();camera.rotation.order='YXZ';camera.lookAt(b)
  if(mode==='walk'){yaw=camera.rotation.y;pitch=camera.rotation.x;foot=p[1]-1.63;orient()}
  else orbit.update()
 }
 dirty=true
}
let lab,actor,person,previous=''
const status=(s,portrait)=>{
 const text=[portrait,s.status,s.dest?.name,s.route.length>0,s.fast].join()
 if(text===previous)return
 previous=text
 $('#portrait').classList.toggle('active',portrait)
 $('#portrait').setAttribute('aria-pressed',String(portrait))
 $('#portrait').textContent=portrait?'全身':'特写'
 $('#pace').textContent=s.fast?'跑步':'步行'
 $('#break').textContent=s.sit?'起身':'停止'
 $('#motion').textContent=s.status
 $('#target').textContent=s.dest?(s.route.length?'前往 ':'')+s.dest.name:'自由行动'
 for(const [i,b] of [...$('#destinations').children].entries())b.classList.toggle('active',s.dest===places[i])
}
for(const [i,p] of places.entries()){
 const btn=document.createElement('button')
 btn.textContent=p.name;btn.onclick=()=>{clear();person.go(i)}
 $('#destinations').append(btn)
}
let resume=null
const reel=cinema(camera,()=>{
 reel.hide();lighting(dusk);view(resume.index,resume.mode,false)
})
function watch(){
 if(!ready||reel.active)return
 resume={index,mode:mode==='walk'||mode==='cut'?mode:'orbit'}
 lab.leave(dusk);actor.set(false);clear();keys.clear();drag=null;tween=null;stairMode=false
 orbit.enabled=false;mode='movie';setLayer(0);lighting(true);ui();reel.start()
}
function endTour(){if(reel.active){reel.hide();lighting(dusk)}}
$('#playTour').onclick=watch
function enterLab(tab){
 endTour()
 if(!lab)return
 clear();keys.clear();drag=null;tween=null;stairMode=false;mode='lab';ui();lab.enter(tab);dirty=true
}
$('#lab').onclick=()=>enterLab('safe')
$('#person').onclick=()=>{
 endTour()
 if(!actor)return
 lab?.leave(dusk)
 clear();keys.clear();tween=null;stairMode=false;orbit.enabled=false;mode='person'
 setLayer(0);person.enter();ui();person.update(.02);dirty=true
}
$('#portrait').onclick=()=>person.closeup(!person.portrait)
$('#pace').onclick=()=>actor.state.fast=!actor.state.fast
$('#break').onclick=()=>actor.stop()
$('#recenter').onclick=()=>{actor.stop();actor.reset();Object.assign(actor.state,{x:1.79,z:2.91,h:0,sit:0,angle:-1.079});person.enter()}
$('#suite').onclick=()=>view(5)
$('#dressing').onclick=()=>view(8)
$('#bathroom').onclick=()=>view(9)
$('#shower').onclick=()=>view(10)


function clear(){
 selected=null;$('#info').hidden=true
 if(highlight){scene.remove(highlight);highlight.geometry.dispose();highlight=null}
 dirty=true
}
function view(i,force=null,smooth=true){
 endTour()
 lab?.leave(dusk)
 const old=mode;stairMode=false;actor?.set(false)
 clear();keys.clear();index=(i+views.length)%views.length
 mode=force||(views[index][1]!=='户外'?'walk':'orbit')
 orbit.enabled=mode!=='walk'
 setLayer(mode==='cut'?floor:0,cutHeight())
 if(mode==='cut'){
  const y=floor===1?0:3.8
  place([0,30+y,9],[0,y,1.28],49)
 }else{
  const [,level,p,q,fov]=views[index]
  const walking=mode==='walk'
  let a=p,b=q,walkFov=Math.max(62,fov)
  if(walking){
   const z=level==='二层'?5.43:1.63
   a=[p[0],z,p[2]]
   if(index===0||index===1){a=[0,1.63,9.52];b=[0,2.13,1]}
   if(index===21&&camera.aspect<.85){
    // Step back in portrait so the vent stays in frame with the bookcase.
    a=[-7.25,z,5.61];b=[-12.65,1.34,5.49];walkFov=91
   }
   if(index===14){a=[p[0],1.63+rampLevel(p[2]),p[2]];b=[2.86,1.63,-5.9]}
   if(index===7){a=[4.06,1.63,9.41];b=[0,2.31,2.27]}
  }
  if(!walking&&views[index][1]!=='户外')place(...views[0].slice(2))
  else place(a,b,walking?walkFov:fov,smooth&&old==='orbit'&&!walking)
 }
 ui()
}
for(const [i,[title]] of views.entries()){
 const b=document.createElement('button');b.className='shot';b.style.backgroundImage='url(./views/'+i+'.jpg)';b.innerHTML='<span>'+title+'</span>';b.onclick=()=>view(i);$('#views').append(b)
}
$('#prev').onclick=()=>view(index-1);$('#next').onclick=()=>view(index+1)
$('#orbit').onclick=()=>view(index===1?1:0,'orbit',false)
$('#walk').onclick=()=>view(mode==='cut'?(floor===1?2:5):index===0||index===1?2:index,'walk')
$('#cut').onclick=()=>{if(mode!=='cut')floor=views[index][1]==='二层'?2:1;view(index,'cut')}
for(const f of [1,2])$('#f'+f).onclick=()=>{floor=f;view(index,'cut')}
$('#height').oninput=()=>{clear();setLayer(floor,cutHeight());ui()}
$('#day').onclick=()=>{dusk=!dusk;lighting(dusk);dirty=true;ui()}
function stairs(up){
 view(up?2:5,'walk')
 stairMode=true;ui()
 if(up)place([4.95,1.63,4.39],[4.95,4.03,-1.11],68)
 else place([4.95,5.43,-4.38],[4.95,1.96,1.62],68)
 notice('按住 W 或 ↑，沿楼梯前进')
}
$('#up').onclick=()=>stairs(true);$('#down').onclick=()=>stairs(false)
$('#home').onclick=()=>{if(mode==='lab')return lab.home();if(mode==='person'){person.enter();return}if(stairMode)return stairs(foot<1.9);if(mode==='cut')$('#height').value='1.55';view(index,mode,false)}
$('#help').onclick=()=>{keys.clear();$('dialog').showModal()}
$('dialog .close').onclick=()=>$('dialog').close()
$('#info .close').onclick=clear
$('#full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notice('当前窗口不支持全屏，请按 F11')}}
$('#capture').onclick=()=>{draw(performance.now());const a=document.createElement('a');a.download='镜庭-'+$('h1').textContent+'.png';a.href=canvas.toDataURL();a.click();notice('已生成场景截图')}
function zoom(dir){
 if(mode==='person'||lab?.following){person.zoom(dir);return}
 tween=null
 if(mode==='walk'){camera.fov=T.MathUtils.clamp(camera.fov+dir*6,28,88);camera.updateProjectionMatrix()}
 else{camera.position.sub(orbit.target).multiplyScalar(dir<0?.82:1.22).add(orbit.target);orbit.update()}
 dirty=true
}
$('#plus').onclick=()=>zoom(-1);$('#minus').onclick=()=>zoom(1)
orbit.addEventListener('change',()=>dirty=true)
orbit.addEventListener('start',()=>tween=null)
canvas.addEventListener('pointerdown',e=>{drag={id:e.pointerId,x:e.clientX,y:e.clientY,px:e.clientX,py:e.clientY};if(['walk','person'].includes(mode)||lab?.following)canvas.setPointerCapture(e.pointerId)})
canvas.addEventListener('pointermove',e=>{
 if(drag?.id!==e.pointerId)return
 if(mode==='person'||lab?.following){person.aim(e.clientX-drag.px,e.clientY-drag.py);drag.px=e.clientX;drag.py=e.clientY;return}
 if(mode!=='walk')return
 yaw-=(e.clientX-drag.px)*.004;pitch=T.MathUtils.clamp(pitch-(e.clientY-drag.py)*.004,-1.46,1.46);orient();dirty=true
 drag.px=e.clientX;drag.py=e.clientY
})
canvas.addEventListener('pointerup',e=>{
 if(drag?.id===e.pointerId&&e.button===0&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)pick(e)
 drag=null
})
canvas.addEventListener('wheel',e=>{if(['walk','person'].includes(mode)||lab?.following){e.preventDefault();zoom(Math.sign(e.deltaY))}},{passive:false})
addEventListener('resize',()=>{resize();lab?.offset();dirty=true})
addEventListener('blur',()=>{keys.clear();drag=null})
addEventListener('keydown',e=>{
 if($('dialog').open||e.altKey||e.ctrlKey||e.metaKey)return
 if(reel.active){if(['Escape','Space','ArrowRight','ArrowLeft'].includes(e.code)){e.preventDefault();reel.key(e.code)}return}
 if(e.code==='Escape'){if(selected)clear();else view(0);document.body.classList.remove('clean');return}
 if(e.code==='KeyH'){document.body.classList.toggle('clean');return}
 if(e.target.tagName==='INPUT')return
 if(/^[1-8]$/.test(e.key)&&ready)view(+e.key-1)
 if(['walk','person'].includes(mode)){keys.add(e.code);if(e.code.startsWith('Arrow'))e.preventDefault()}
})
addEventListener('keyup',e=>keys.delete(e.code))
for(const b of document.querySelectorAll('[data-code]')){
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys.add(b.dataset.code)}
 b.onlostpointercapture=()=>keys.delete(b.dataset.code)
}
const category={Access:'通行设施',Safety:'安全设施',Comfort:'舒适环境',Smart:'智慧家居',Green:'绿色能源',Home:'生活家电'}
const rooms={A0:'一层地面',A1:'建筑围护',A2:'楼梯',A3:'会客厅',A4:'中式热厨',A5:'餐厅',A6:'壁炉',A7:'儿童卧室与书房',A8:'次卧',A9:'书房',AA:'共用客卫',AB:'影音室',AC:'健身房',B0:'二层连廊',B1:'二层围护',B2:'主人套房',B3:'衣帽间',B4:'主卫',B5:'空中花园',B6:'家庭书房阅读角',B7:'花园阅读区',B8:'卧室陈设',B9:'家庭书房',C:'屋顶',D:'吊灯',E:'景观',F:'庭院泳池',Home:'生活陈设',Site:'入户坡道'}
const labels={'Library bookcase':'整墙书柜','Library bench':'南窗长座','Library book':'藏书','Library table':'家庭共读桌','Library glazing':'书房玻璃','Library wall':'书房墙体','Library pendant':'共读桌吊灯','Library chair':'阅读椅','Library shelf':'书架层板','Library writing pad':'书写垫','Library seat':'窗边坐垫',Wall:'墙体',Pane:'落地玻璃',Glazing:'窗玻璃',Mullion:'窗框',Limestone:'石材地面',Foundation:'基础',Screen:'影院屏幕',Table:'餐桌',Counter:'厨房操作台',Footboard:'软包床尾板',Duvet:'床品',Carpet:'地毯',Pillow:'枕头','Child bed':'儿童床','Child wardrobe':'滑门衣柜','Child bookcase':'靠墙书柜','Child desk':'儿童书桌','Child chair':'学习椅','Child quilt':'儿童床','Child rug':'游戏地毯',Speaker:'壁挂音响','Kitchen glass':'中厨固定玻璃',Hob:'双眼灶','Wet sink':'厨房水槽',Soffit:'木饰面檐底','Ivory cornice':'浅色檐口',Daybed:'休闲沙发',Upholstery:'沙发座垫',Cushion:'靠垫',Crown:'景观树',Deck:'木平台',Ipe:'露台木地板','Garden canopy':'织物遮阳棚','Garden post':'遮阳棚木柱','Garden beam':'遮阳棚横梁','Garden batten':'遮阳棚木条','Garden table':'花园阅读桌','Garden cushion':'户外休闲椅','Garden pillow':'休闲椅靠垫','Garden arm':'休闲椅扶手','Garden pages':'展开的书页','Garden cup':'茶杯','Garden bed':'花槽',Balustrade:'护栏',Parasol:'遮阳伞',Clerestory:'高窗',Slate:'电视屏幕',Cabinet:'橱柜',Bath:'浴缸'}
let highlight
const tint=new T.MeshBasicMaterial({color:0xffc478,transparent:true,opacity:.38,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
function pick(e){
 if(mode==='lab'||reel.active)return
 pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)
 ray.setFromCamera(pointer,camera)
 const hits=ray.intersectObjects(batches.filter(x=>x.visible),false)
 let hit=null
 for(const h of hits){
  if(mode==='cut'&&(h.point.y>cutHeight()||h.point.z< -6.01))continue
  const p=h.object.userData.parts.find(i=>i.end>h.faceIndex)
  if(p.mat==='glass'&&!p.id&&!p.slider&&!privacyBlocks(p,camera))continue
  hit=p;break
 }
 clear();if(!hit)return
 selected=hit
 const d=meta.devices[hit.id],name=hit.name.split('.')[0],zone=rooms[hit.col.split(' ')[0]]||'空间构件'
 $('#category').textContent=d?category[d.category]+'  /  '+hit.id:zone+'  /  '+name
 $('#info h2').textContent=d?.label||(hit.slider?'阳台推拉门':labels[name])||zone
 const size=hit.hi.clone().sub(hit.lo)
 $('#info p').textContent=d?'关联部件 '+d.parts.length+' 个 · '+(d.position[2]>=3.7?'二层及屋面':'一层及庭院'):'构件尺寸 '+size.x.toFixed(2)+' × '+size.z.toFixed(2)+' × '+size.y.toFixed(2)+' m'
 const btn=$('#action'),door=doors.get(hit.slider?'SUITE.SLIDE':d?.parent||hit.id)
 btn.hidden=!door
 if(hit.id==='CHILD.VENT'){
  btn.textContent=$('#childVent').textContent
  btn.onclick=toggleVent
 }else if(door){
  btn.textContent=door.userData.open>.5?'关门':'开门'
  btn.onclick=()=>{if(hit.id==='DOOR.11'){kitchen.toggleDoor();clear();return}door.userData.manual=door.userData.open<.5;btn.textContent=door.userData.manual?'关门':'开门';dirty=true}
 }else{
  if(mode==='person'&&['A3 Lounge','AB Cinema'].includes(hit.col)&&['Sofa base','Daybed','Cushion','Upholstery','Throw','Back'].includes(name)){
   btn.hidden=false;btn.textContent='走过去坐下';btn.onclick=()=>{person.go(hit.col==='AB Cinema'?3:2);clear()}
  }
  const src=hit.mesh.geometry,g=new T.BufferGeometry()
  g.setAttribute('position',src.attributes.position);g.setIndex(src.index);g.setDrawRange(hit.start*3,(hit.end-hit.start)*3)
  highlight=new T.Mesh(g,tint);highlight.frustumCulled=false;scene.add(highlight)
 }
 if(hit.id==='HOME.HOOD'||name==='Hob'){
  btn.hidden=false;btn.textContent=kitchen.active?'关闭抽油烟机':'开启抽油烟机'
  btn.onclick=()=>{kitchen.toggleFan();clear()}
 }
 const channel={Safety:'safe',Comfort:'comfort',Green:'green',Smart:'smart'}[d?.category]
 if(channel&&!door){
  btn.hidden=false;btn.textContent='进入'+category[d.category]+'演示'
  btn.onclick=()=>enterLab(channel)
 }
 $('#info').hidden=false
}

const studyEntry=['DOOR.03','DOOR.04']
const studyPanels=[]
function prepare(){
 colliders=items.filter(solid)
 for(const p of items)if(studyEntry.includes(p.id))studyPanels.push(p)
 // Nearby doors share a lobby. Derive their approach zones from the closed
 // panels so that walking past one door does not open all the other rooms.
 for(const {id,name,lo,hi} of items){
  if(!lobbyDoors.has(id)||!name.startsWith('Pivot'))continue
  const [axis,across]=hi.x-lo.x>hi.z-lo.z?['z','x']:['x','z']
  doors.get(id).userData.portal={axis,across,line:(lo[axis]+hi[axis])/2,min:lo[across],max:hi[across]}
 }
}
function rampLevel(z){return -.005-.636*T.MathUtils.clamp((-z-8.55)/7.83,0,1)}
function nextFloor(x,z){
 const up=foot>3.2
 if(x>4.03&&x<5.89&&z>=-3.14&&z<=3.51){
  const h=(3.51-z)*3.8/6.65
  if(Math.abs(h-foot)>.24)return null
  return h
 }
 if(foot>.24&&!up)return null
 if(up){
  if(!(x>=6&&x<=13.2&&z>=-6&&z<=8.81||x<=-6&&x>=-12.97&&z>=-6&&z<=8.73||Math.abs(x)<=6&&z<=-3.125&&z>=-5.94))return null
  return 3.8
 }
 if(z< -5.99&&x>1.98&&x<3.73&&z> -17.98)return rampLevel(z)
 if(x<-12.93||x>12.93||z>17.07||z<-6.04)return null
 if(z>10.83&&Math.abs(x)<8.42)return null
 return 0
}
function move(x,z){
 let h=nextFloor(x,z)
 if(h===null)return
 if(h<1&&kitchen.blocked(x,z))return
 if(h>3){
  // Walk collision follows the two leaves into the room as they rotate.
  for(const {id,lo,hi} of studyPanels){
   const hinge=doors.get(id),o=hinge.position
   const a=hinge.rotation.y,c=Math.cos(a),s=Math.sin(a)
   const u=o.x+(x-o.x)*c-(z-o.z)*s,v=o.z+(x-o.x)*s+(z-o.z)*c
   if(u>lo.x-.142&&u<hi.x+.142&&v>lo.z-.142&&v<hi.z+.142)return
  }
  const {position}=doors.get('DOOR.13')
  if(Math.abs(z-position.z)<.18&&Math.abs(x-position.x)<.94)return
 }
 for(const {lo,hi} of colliders){
  if(hi.y<h+.29||lo.y>h+1.69)continue
  if(x>lo.x-.142&&x<hi.x+.142&&z>lo.z-.142&&z<hi.z+.142)return
 }
 foot=h;camera.position.set(x,h+1.63,z);orient();dirty=true
}
function walk(dt){
 const has=(a,b)=>Number(keys.has(a)||keys.has(b))
 const x=has('KeyD','ArrowRight')-has('KeyA','ArrowLeft'),z=has('KeyS','ArrowDown')-has('KeyW','ArrowUp')
 if(!(x||z))return
 const speed=foot<1&&openingAhead()?1.48:keys.has('ShiftLeft')?4:2.36
 const d=dt*speed/Math.hypot(x,z),p=camera.position
 move(p.x+d*(x*Math.cos(yaw)+z*Math.sin(yaw)),p.z)
 move(p.x,p.z+d*(z*Math.cos(yaw)-x*Math.sin(yaw)))
}
function approachingDoor({axis,across,line,min,max},open){
 const walk=mode==='walk', p=walk?camera.position:actor.state
 const distance=Math.abs(p[axis]-line)
 // A running avatar can travel over 1.2 m during a single swing.
 const reach=(walk?keys.has('ShiftLeft'):p.fast)?3.1:2.25
 if(distance>reach||p[across]<min-reach||p[across]>max+reach)return false
 const inside=p[across]>min-.15&&p[across]<max+.15
 if(inside&&(distance<.25||open>0&&distance<1.25))return true
 // Check the upcoming path, including corners, instead of the hinge radius.
 // For free movement use the current direction, including sidesteps.
 let route=p.route
 if(!route?.length){
  const angle=walk?yaw+Math.PI:p.angle
  const key=(a,b)=>Number(keys.has(a)||keys.has(b))
  const side=walk?key('KeyA','ArrowLeft')-key('KeyD','ArrowRight'):0
  const forward=walk?key('KeyW','ArrowUp')-key('KeyS','ArrowDown'):1
  const a=angle+Math.atan2(side,forward)
  route=[[p.x+reach*Math.sin(a),p.z+reach*Math.cos(a)]]
 }
 let start=p,remaining=reach
 for(const [x,z] of route){
  const end={x,z},den=end[axis]-start[axis]
  const len=Math.hypot(x-start.x,z-start.z)
  if(den){
   const t=(line-start[axis])/den
   if(t>=0&&t<=1&&len*t<=remaining){
    const hit=start[across]+t*(end[across]-start[across])
    if(hit>=min&&hit<=max)return true
   }
  }
  remaining-=len
  if(remaining<=0)break
  start=end
 }
 return false
}
// A visitor may start beside the bed, inside the normal approach range.
// Walk while the leaf swings towards them, then resume the requested pace.
function openingAhead(){
 for(const key of lobbyDoors){
  const {portal,open}=doors.get(key).userData
  if(open<.95&&portal&&approachingDoor(portal,open))return true
 }
 return false
}
function updateDoors(dt){
 for(const [key,d] of doors){
  const slide=key.startsWith('COMFORT.PATIO.')||key==='SUITE.SLIDE'||key==='DOOR.09'||key==='DOOR.11'||key==='DOOR.13'
  // Trigger at the doorway, not at the moving leaf (which would retrigger on retreat).
  const origin=d.userData.closed
  const personActive=mode==='person'||(mode==='lab'&&actor.man.visible)
  const portal=d.userData.portal
  const vent=key==='CHILD.VENT'
  const entry=studyEntry.includes(key)
  const visitor=personActive?actor.state:camera.position
  const upstairs=personActive?visitor.h>3:mode==='walk'&&foot>3
  // Open the pair together. On the return trip the leaves swing towards the
  // visitor, so allow a full stroke before a runner reaches either handle.
  const near=entry?upstairs&&Math.abs(visitor.x-origin.x)<2.48&&Math.abs(visitor.z+4.355)<1.94:vent?false:portal
   ? (personActive?actor.state.h<1:mode==='walk'&&foot<1)&&approachingDoor(portal,d.userData.open)
   : personActive?origin.distanceTo(actor.man.position)<(key==='DOOR.08'&&visitor.fast?3.1:1.982):mode==='walk'&&origin.distanceTo(camera.position)<2.46
  if(!near&&d.userData.near)d.userData.manual=undefined
  d.userData.near=near
  let wanted=Number(d.userData.manual??near)
  if(entry&&near&&(personActive||Math.abs(visitor.x-origin.x)<1.03))wanted=1
  if(key==='DOOR.13'){
   const p=visitor
   // Keep the full sliding track clear, even when the visitor stops halfway.
   if(upstairs&&Math.abs(p.z-origin.z)<.32&&Math.abs(p.x-origin.x)<1.05)wanted=1
  }
  if(key==='DOOR.11')wanted=kitchen.target(mode,camera.position,actor.state,lab?.tab,keys)
  let k=d.userData.open
  if(wanted===k)continue
  k+=Math.sign(wanted-k)*Math.min(Math.abs(wanted-k),dt*2.6)
  d.userData.open=k
  if(vent)d.rotation.z=ventAngle*ease(k)
  else if(slide){
   const [dx,dz]=slideOffset(key,k)
   d.position.set(origin.x+dx,origin.y,origin.z+dz)
  }else d.rotation.y=doorSign(key)*ease(k)*Math.PI*.495
  if(k===wanted)renderer.shadowMap.needsUpdate=true
  dirty=true
 }
}
let prevFrame=0
document.addEventListener('visibilitychange',()=>{keys.clear();last=performance.now()})
function tick(t){
 requestAnimationFrame(tick)
 // Keep collision checks small even when a frame stalls. Discard long pauses.
 if(ready&&last&&!document.hidden&&mode!=='cut')adaptFrame(t-last)
 const elapsed=last?Math.min(.25,Math.max(0,(t-last)/1000)):0
 last=t
 if(!ready||document.hidden)return
 if(reel.active){reel.update(elapsed);dirty=true}
 if(tween){
  const {from,at,a,b,f,fov}=tween
  const u=Math.min(1,(t-tween.t)/780),k=u*u*(3-2*u)
  camera.position.lerpVectors(from,a,k);orbit.target.lerpVectors(at,b,k);camera.fov=T.MathUtils.lerp(f,fov,k);camera.updateProjectionMatrix();orbit.update()
  if(u===1)tween=null;dirty=true
 }
 kitchen.update(t,mode)
 const steps=Math.max(1,Math.ceil(elapsed/.04)),dt=elapsed/steps
 for(let i=0;i<steps;i++){
  if(mode==='walk')walk(dt)
  if(mode==='lab'){lab.update(dt);dirty=true}
  if(mode==='person'){person.update(dt);dirty=true}
  updateDoors(dt)
 }
 if(dirty||mode!=='cut'&&t-prevFrame>=32){
  draw(t);prevFrame=t;dirty=false
  if(mode==='cut')showMap(floor)
 }
}
async function start(){
 await load();prepare()
 actor=await actorSystem(scene,colliders.concat(lobbyObstacles(meta)),notice,items,openingAhead)
 person=follow(actor,colliders,camera,keys,status,doors);lab=systems({actor,person,orbit,keys,notice});view(0,null,false);draw(0)
 ready=true;$('#loading').hidden=true
 const openLink=()=>{
  const k=location.hash.slice(1)
  if(k==='tour')watch()
  else if(k==='sleep'){enterLab('smart');$('#instrument [data-do=routine2]').click()}
  else if(['safe','comfort','green','smart'].includes(k))enterLab(k)
  else if(k==='resident'||k==='human'||k==='jett'||k==='vita'){
   if(k==='human')actor.setNatural(true)
   actor.setJett(k==='jett')
   $('#person').click()
   if(k==='jett'||k==='vita')person.closeup(true)
  }
  else if(k==='ground') {floor=1;view(20,'cut',false)}
  else if(k==='plan') {floor=2;view(5,'cut',false)}
  else {
   const shots={suite:5,closet:8,bath:9,shower:10,children:3,study:17,lobby:20,library:21,dining:22,pantry:18,aisle:19,cinema:4,guest:11,wc:12,kitchen:13,entry:14,gym:15,flowers:16,reading:16,garden:6,studyDoor:23,windowSeat:24}
   if(Object.hasOwn(shots,k))view(shots[k],null,false)
  }
 }
 openLink();addEventListener('hashchange',openLink)
 requestAnimationFrame(tick)
 if(location.search.includes('qa'))window.tour={adaptFrame,reel,lab,actor,person,view,camera,renderer,items,meta,batches,doors,draw,updateDoors,move,get mode(){return mode},get floor(){return floor},get foot(){return foot},get selected(){return selected},teleport(x,y,z){foot=y;camera.position.set(x,y+1.63,z);orient();dirty=true}}
}
start().catch(err=>{console.error(err);$('#loading p').textContent='场景未能载入，请使用启动程序并检查模型文件。'})
