import {bed} from './bed.js'
import * as T from 'three'
import {scene,camera,lighting,daylight,roomLight,setLayer,doors,privacy,items,actuators} from './scene.js'
import {slideOffset} from './motion.js'
import {effects} from './effects.js'
import {air,pv,grid} from './simulation.js'
const $=s=>document.querySelector(s)
const channels={
 safe:['安全','#8eedcb','M12 2 3 6v6q0 6 9 10 9-4 9-10V6z M8 12l3 3 5-6'],
 comfort:['舒适','#80eedc','M3 8h10a3 3 0 1 0-3-3M2 12h17a2.5 2.5 0 1 0-2-4M5 16h9a3 3 0 1 1-3 3'],
 green:['绿色','#a6ed9b','M3 18C1 8 11 4 21 3c0 11-5 19-15 16M2 22 15 9'],
 smart:['智慧','#ffd69a','M3 10 12 3l9 7v11H3z M7 12q5-5 10 0M9 15q3-3 6 0M12 18h.1']
}
const views={
 lounge:[[.55,1.63,5.45],[1.79,1.122,2.91],55],
 suite:[[7.66,5.48,3.67],[8.77,4.91,.95],55],
 hall:[[9.55,1.68,2.15],[8.18,1.12,2.00],62],
 window:[[-3.49,1.72,-.94],[-2.43,1.9,-5.35],60],
 patio:[[.4,1.68,-.36],[0,1.57,4.86],67],
 solar:[[2.9,14.3,-21.3],[5.91,3.45,-3.44],49],
 inverter:[[2.24,2.7,-11.05],[5.31,1.32,-6.47],53],
 lights:[[-4.98,1.71,4.47],[.07,2.71,-.18],66],
 curtain:[[8.14,5.14,.66],[9.48,5.3,5.58],73],
 film:[[7.37,1.46,5.7],[10.28,1.71,.13],56],
 entry:[[3.11,1.68,-2.1],[2.8,1.46,-5.84],65]
}
const locations=[
 ['客厅','一层',1.79,2.91,0,-.43,'lounge'],
 ['主卧','二层',8.767,.954,3.8,-.45,'suite'],
 ['影院','一层',8.18,2.00,0,.99,'hall']
]
const comfortRooms=['中厨','客餐厅']
// Teaching proxy for the solar term only. Take the projected clear fraction
// of the two glazed facades, including any gaps left by the moving leaves.
// This is not an illuminance reading or a calibrated heat gain coefficient.
function comfortGlazing(){
 const panes=items.filter(p=>p.mat==='glass'&&p.col==='A1 Envelope' &&
  (/^(Pane|Clerestory)(\.|$)/.test(p.name)||p.id.startsWith('COMFORT.WINDOW.')))
 const area=panes.reduce((sum,p)=>sum+(p.hi.x-p.lo.x)*(p.hi.y-p.lo.y),0)
 return ()=>{
  let shaded=0
  for(const {id,lo,hi} of panes){
   const inlet=id.startsWith('COMFORT.WINDOW.')
   if(privacy.mode(comfortRooms[inlet?0:1])!==1)continue
   let width=hi.x-lo.x
   if(inlet)width*=Math.cos(actuators.get(id).rotation.x)
   if(id.startsWith('COMFORT.PATIO.'))width=Math.max(0,width-Math.abs(slideOffset(id,doors.get(id).userData.open)[0]))
   shaded+=width*(hi.y-lo.y)
  }
  return Math.max(0,1-shaded/area)
 }
}
const routines=[
 ['回家',2,88,0,1,0,'lights','客厅沙发'],
 ['离家',8,8,1,0,0,'entry','入户门厅'],
 ['睡眠',bed,18,1,0,0,'curtain','二层主卧大床'],
 ['观影',3,29,1,1,1,'film','家庭影院']
]
const button=(k,t)=>'<button data-do="'+k+'">'+t+'</button>'
const choices=(key,labels)=>'<div class="choices">'+labels.map((l,i)=>button(key+i,l)).join('')+'</div>'
const toggle=(k,name)=>'<button class="switch" data-do="'+k+'"><span>'+name+'</span><i></i></button>'
const range=(key,label,low,high,step,v)=>'<label class="measure" for="'+key+'">'+label+'<output id="'+key+'V"></output></label><input type="range" id="'+key+'" min="'+low+'" max="'+high+'" step="'+step+'" value="'+v+'">'
const metrics=(...list)=>'<div class="metrics">'+list.map(([k,n,unit])=>'<div><small>'+n+'</small><strong><span id="'+k+'"></span><sub>'+unit+'</sub></strong></div>').join('')+'</div>'
const header=(title,p)=>'<h2>'+title+'</h2><p>'+p+'</p>'
const status=(a,b)=>'<div class="statusLine"><span id="'+a+'"></span><b id="'+b+'"></b></div>'
const action=(k,label,primary=false)=>'<button data-do="'+k+'" class="action '+(primary?'primary':'')+'">'+label+'</button>'
const timeSlider=s=>range('hour','日照时刻',6,20,.25,s.hour)
const clock=h=>[Math.floor(h),Math.round(h%1*60)].map(v=>String(v).padStart(2,'0')).join(':')
function ui(k,s){
 if(k==='safe')return header('一键求助','选择住户所在房间，模拟从发出请求到值班人员响应的过程。')+
 choices('site',locations.map(a=>a[0]))+status('place','phase')+
 '<ol>'+['住户发出求助','值班端确认接收','现场处理完毕'].map((l,i)=>'<li id="step'+i+'">'+l+'<time></time></li>').join('')+'</ol>'+
 action('call','发出求助',true)+action('map','查看楼层定位')+'<small style="margin-top:12px">本地演示，不会向外部发送消息。</small>'
 if(k==='comfort')return header('采光与通风','调整时间和窗扇开度，观察日影、气流与室内环境指标。')+
 choices('room',['厨房外窗','客厅露台'])+choices('glass',['透明','遮蔽','单向'])+
 '<div class="cap" id="glassStatus"></div>'+timeSlider(s)+range('opening','窗扇开度',0,100,5,s.window*100)+toggle('fan','机械新风')+
 metrics(['temp','温度','°C'],['rh','相对湿度','%'],['pm','PM2.5','μg/m³'])+status('wind','ach')+
 '<small>窗户设置与全屋隐私面板同步。按两处玻璃正投影估算透光比例，用于温度演示。中厨移门开启，油烟机关闭。青色为自然通风，蓝色为机械送风。</small>'
 if(k==='green')return header('光伏与储能','12 块光伏板 · 装机 6 kW · 储能 10 kWh')+
 choices('sky',['晴天','多云','阴天'])+timeSlider(s)+
 '<svg class="curve" viewBox="0 0 280 60"><path id="area" fill="#cffa7526"/><path id="trace" stroke="#b9ee8a" stroke-width="2" fill="none"/><circle id="sunPoint" r="4.5" fill="white"/></svg><div class="hours"><span>06:00</span><span>发电功率</span><span>20:00</span></div>'+
 range('load','家庭用电',.5,6,.25,s.load)+metrics(['solar','光伏发电','kW'],['battery','储能功率','kW'],['utility','电网功率','kW'])+
 '<div class="measure"><span id="batteryMode"></span><output id="soc"></output></div><div class="bar"><span id="charge"></span></div><small id="balance" style="margin-top:9px"></small>'+
 action('equipment','近看逆变器与储能柜')+'<small style="margin-top:9px">每秒模拟 2 分钟，忽略转换损耗。</small>'
 return header('智能生活','选择生活模式，跟随住户前往目的地，或切换机位查看联动设备。')+
 choices('routine',routines.map(a=>a[0]))+status('destination','movement')+
 range('brightness','室内照明',0,100,1,s.brightness)+toggle('curtain','合上主卧窗帘')+toggle('fan','中央新风')+toggle('cinema','影院投影')+toggle('sensor','人到灯亮')+
 toggle('shadeLink','联动隐私遮蔽')+'<small id="shadeStatus"></small>'+
 '<div class="cap" id="linked"></div>'+action('follow','查看联动设备',true)+choices('device',['吊灯','窗帘','投影','门厅','新风'])
}
export function systems({actor,person,orbit,keys,notice}){
 const fx=effects(),pins=$('#pins'),panel=$('#instrument')
 const solarGain=comfortGlazing()
 let origin,tab=null,s,room,power,exchange,acc=0,labels=[],lastCamera=null
 const nav=$('#channels')
 nav.innerHTML=Object.entries(channels).map(([k,[name,,path]])=>'<button data-tab="'+k+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="'+path+'"/></svg>'+name+'</button>').join('')
 const set=(id,v)=>{const o=document.getElementById(id);if(o&&o.textContent!==String(v))o.textContent=v}
 const ctl=k=>panel.querySelector('[data-do="'+k+'"]')
 const text=(key,v)=>{const o=ctl(key);if(o&&o.textContent!==v)o.textContent=v}
 function offset(){
  if(!tab)return
  const mobile=innerWidth<=840&&!(innerHeight<=560&&innerWidth>=620)
  const rect=$('#console').getBoundingClientRect()
  camera.setViewOffset(innerWidth,innerHeight,mobile?0:-rect.right*.46,mobile?(innerHeight-rect.top)*.46-44:0,innerWidth,innerHeight)
 }
 function shot(name){
  const [a,b,fov]=views[name]
  lastCamera=name;orbit.enabled=true
  camera.position.set(...a);orbit.target.set(...b)
  camera.fov=Math.min(92,fov*(camera.aspect<1?1.4:1));offset();orbit.update()
 }
 function point(name,p,cmd,color){
  const el=document.createElement('button')
  el.className='pin';el.innerHTML='<i></i><span></span>';el.dataset.do=cmd
  el.querySelector('span').textContent=name
  if(color)el.style.setProperty('--accent',color)
  pins.append(el);labels.push([el,new T.Vector3(...p)])
 }
 function markers(){
  pins.replaceChildren();labels=[]
  if(tab==='safe'){
   const [name,level,x,z,y]=locations[s.site]
   point([name+' · 一键求助',level+name+' · 等待响应','已接收 · 处理中','求助已结束'][s.stage],[x,y+(s.map?1.1:2.09),z],'call')
  }else if(tab==='comfort'){
   if(!s.room){
    point('厨房外窗',[-3.02,2.36,-5.78],'window')
    point('新风送风口',[-1.46,3.28,-3.55],'fan','#74c7ff')
   }else point('露台推拉门',[0,2.13,4.78],'window')
  }else if(tab==='green'){
   if(!s.equipment)point('屋顶光伏',[9.52,7.89,-1],'solar','#ffcb65')
   point('储能柜',[4.84,.61,-6.78],'store','#65f5dd')
   point('逆变器',[6.1,1.87,-6.51],'equipment','#ffcb65')
   if(!s.equipment)point('电网',[1.2,.13,-10.1],'utility','#bcb3ff')
  }else if(!s.follow){
   if(room===0)point('客厅照明',[0,3.7,.3],'lamp')
   if(room===1)point('主卧窗帘',[9.4,5.78,5.49],'curtain')
   if(room===2)point('影院投影',[10.469,2.64,.07],'cinema')
   if(room===4)point('中央新风',[-1.46,3.1,-3.55],'fan','#74c7ff')
   if(room===3)point('入户双门',[2.9,2.27,-5.85],'entry')
  }
 }
 function project(){
  const rect=$('#console').getBoundingClientRect(),top=$('#modes').getBoundingClientRect().bottom+7
  for(const [el,world] of labels){
   const p=world.clone().project(camera),x=(1+p.x)*innerWidth/2,y=(1-p.y)*innerHeight/2-20
   const half=el.offsetWidth/2,h=el.offsetHeight
   el.style.visibility=p.z>1||p.z<0||x<half||x>innerWidth-half||y<top||y>innerHeight||
    (x<rect.right+half&&y>rect.top&&y<rect.bottom+h)?'hidden':'visible'
   el.style.transform='translate('+x.toFixed(1)+'px,'+Math.max(y,top+h).toFixed(1)+'px) translate(-50%,-100%)'
  }
 }
 function spawn(x,z,h,angle){
  actor.set(false);actor.set(true)
  Object.assign(actor.state,{x,z,h,angle,sit:0,fast:false})
  actor.tick(.016)
 }
 function safety(){
  const [,,x,z,h,a,view]=locations[s.site]
  spawn(x,z,h,a)
  setLayer(s.map?(h?2:1):0,h+1.78)
  if(s.map){
   orbit.enabled=true;lastCamera=null
   camera.position.set(0,h+29,5);orbit.target.set(0,h,0);camera.fov=50;offset();orbit.update()
  }else shot(view)
 }
 function controlView(n){
  s.follow=false;room=n;shot(['lights','curtain','film','entry','window'][n])
 }
 function routine(i){
  const [,to,level,curtain,fan,cinema]=routines[i]
  Object.assign(s,{routine:i,brightness:level,curtain:!!curtain,fan:!!fan,cinema:!!cinema,sensor:i!==1,follow:true,manual:false,autoClosed:false})
  $('#brightness').value=level
  for(const id of ['DOOR.05','DOOR.06'])delete doors.get(id).userData.manual
  person.go(to);orbit.enabled=false;keys.clear()
 }
 function resetDoors(){
  for(const [k,d] of doors)if(k.startsWith('COMFORT.PATIO')||/^DOOR\.0[56]$/.test(k))delete d.userData.manual
 }
 function enter(k){
  if(!tab){
   const {x,z,h,angle,fast}=actor.state
   origin={x,z,h,angle,fast}
  }
  tab=channels[k]?k:'safe';acc=0;lastCamera=null
  privacy.link('')
  document.body.classList.add('demo');$('#systems').hidden=false
  resetDoors();keys.clear();actor.set(false);setLayer(0);lighting(true);fx.select(tab)
  for(const b of nav.children)b.classList.toggle('on',b.dataset.tab===tab)
  s={time:0,window:0,curtain:false,fan:false,room:0,site:0,stage:0,events:[],hour:tab==='comfort'?14:12,sky:0,
   cloud:0,load:2.5,stored:5.5,brightness:88,temp:29.8,rh:66,pm:48,crowd:3,shadeLink:true}
  if(tab==='comfort'){s.window=.6;s.fan=true}
  panel.innerHTML=ui(tab,s);$('#console').scrollTop=0
  if(tab==='safe')safety()
  if(tab==='green'){daylight(s.hour);shot('solar')}
  if(tab==='comfort'){daylight(s.hour);shot('window')}
  if(tab==='smart'){
   spawn(2.64,-4.32,0,0);person.enter();routine(0)
  }
  markers();update(.001);render();offset()
 }
 function leave(eve){
  if(!tab)return
  privacy.link('')
  tab=null;keys.clear();resetDoors();actor.set(false);fx.select(null);setLayer(0);lighting(eve)
  Object.assign(actor.state,origin);camera.clearViewOffset();document.body.classList.remove('demo');$('#systems').hidden=true
  pins.replaceChildren();labels=[]
 }
 function handle(k){
  if(!tab)return
  const i=Number(k.at(-1))
  if(k==='call'){
   if(s.stage===3){s.stage=0;s.events=[]}
   else {s.events.push(s.time);s.stage++}
  }else if(k.startsWith('site')){
   if(s.stage===1||s.stage===2)return notice('请先处理当前求助，或重置本场景')
   s.site=i;s.events=[];s.stage=0;safety()
  }else if(k==='map'){s.map=!s.map;safety()}
  else if(k.startsWith('room')){s.room=i;shot(i?'patio':'window')}
  else if(k.startsWith('glass'))privacy.choose(comfortRooms[s.room],i)
  else if(k==='window'){s.window=s.window?0:1;$('#opening').value=s.window*100}
  else if(k.startsWith('sky')){s.sky=i;s.cloud=[0,.52,1][i];daylight(s.hour,s.cloud)}
  else if(k==='equipment'){s.equipment=!s.equipment;shot(s.equipment?'inverter':'solar')}
  else if(k==='store')notice('储能上限 10 kWh，充放电功率上限 2.5 kW')
  else if(k==='utility')notice('优先使用光伏和储能，剩余缺口由电网补足')
  else if(k==='solar')notice('光伏阵列随日照与云量变化，峰值 6 kW')
  else if(k.startsWith('routine'))routine(i)
  else if(k.startsWith('device'))controlView(i)
  else if(k==='follow'){
   if(s.follow)controlView(['lights','curtain','film','entry'].indexOf(routines[s.routine][6]))
   else {s.follow=true;orbit.enabled=false}
  }else if(k==='entry'){
   s.manual=true;s.autoClosed=true
   for(const id of ['DOOR.05','DOOR.06'])doors.get(id).userData.manual=doors.get(id).userData.open<.5
  }else if(k==='lamp'){$('#brightness').value=s.brightness=s.brightness?0:85;s.manual=true}
  else if(['fan','curtain','cinema','sensor','shadeLink'].includes(k)){s[k]=!s[k];s.manual=true}
  markers();render()
 }
 $('#systems').onclick=e=>{
  const b=e.target.closest('button');if(!b)return
  if(b.dataset.tab)enter(b.dataset.tab)
  else if(b.id==='restart')enter(tab)
  else if(b.dataset.do)handle(b.dataset.do)
 }
 panel.oninput=e=>{
  const {id,valueAsNumber:v}=e.target
  if(id==='opening')s.window=v/100
  else s[id]=v
  if(id==='brightness')s.manual=true
  if(id==='hour')daylight(s.hour,s.cloud)
  render()
 }

 function render(){
  $('#systems').style.setProperty('--accent',tab==='safe'&&s.stage===1?'#ff8378':tab==='safe'&&s.stage===2?'#ffd28a':channels[tab][1])
  if(tab==='comfort'){
   const zone=comfortRooms[s.room]
   s.glass=privacy.mode(zone)
   const locked=privacy.locked(zone)
   for(const b of panel.querySelectorAll('[data-do^="glass"]')){
    b.disabled=locked
    b.setAttribute('aria-pressed',String(Number(b.dataset.do.at(-1))===s.glass))
   }
   set('glassStatus',(locked?'暮色自动遮蔽':zone+'窗')+' · 两处折算透光 '+Math.round(100*s.solarGain)+'%')
  }
  for(const b of panel.querySelectorAll('.choices button')){
   const id=b.dataset.do,key=id.slice(0,-1)
   b.classList.toggle('on',Number(id.at(-1))===(key==='device'?(s.follow?-1:room):s[key]))
  }
  for(const b of panel.querySelectorAll('.switch'))b.setAttribute('aria-pressed',String(!!s[b.dataset.do]))
  set('hourV',clock(s.hour))
  if(tab==='safe'){
   const [name,level]=locations[s.site]
   set('place',level+' · '+name)
   set('phase',['可呼叫','等待接收','已响应','已完成'][s.stage])
   text('call',['发出求助','值班端确认接收','确认处理完毕','结束并复位'][s.stage])
   text('map',s.map?'回到住户身边':'查看楼层定位')
   for(let i=0;i<3;i++){
    const o=$('#step'+i);o.classList.toggle('done',i<s.stage)
    o.querySelector('time').textContent=i<s.stage?'+'+(s.events[i]-s.events[0]).toFixed(1)+' s':''
   }
  }else if(tab==='comfort'){
   set('openingV',Math.round(100*s.window)+'%')
   set('temp',s.temp.toFixed(1));set('rh',Math.round(s.rh));set('pm',Math.round(s.pm))
   set('wind',s.fan?(s.window?'联合通风':'机械通风'):s.window?'自然通风':'门窗关闭')
   set('ach',(exchange||0).toFixed(1)+' 次换气 / 小时')
  }else if(tab==='green'){
   const {solar,battery,utility}=power
   set('loadV',s.load.toFixed(2)+' kW')
   set('solar',solar.toFixed(2));set('battery',Math.abs(battery).toFixed(2));set('utility',Math.abs(utility).toFixed(2))
   set('batteryMode',battery>.001?'电池充电':battery<-.001?'电池放电':'电池待机')
   set('soc',s.stored.toFixed(2)+' kWh · '+Math.round(s.stored*10)+'%')
   $('#charge').style.width=s.stored*10+'%'
   set('balance',utility>.001?'电网补电 '+utility.toFixed(2)+' kW':utility<-.001?'余电上网 '+(-utility).toFixed(2)+' kW':'本地供需平衡')
   const path=Array.from({length:57},(_,i)=>(i?'L':'M')+i*5+' '+(57-pv(6+i/4,s.cloud)*8.6).toFixed(2)).join(' ')
   $('#trace').setAttribute('d',path);$('#area').setAttribute('d',path+'L280 58H0Z')
   $('#sunPoint').setAttribute('cx',(s.hour-6)*20);$('#sunPoint').setAttribute('cy',57-solar*8.6)
   text('equipment',s.equipment?'返回光伏全景':'近看逆变器与储能柜')
  }else{
   const a=actor.state
   set('destination',routines[s.routine][7])
   set('movement',!a.dest?'路线中断':a.status==='待机'&&!a.route.length?'已到达':a.status)
   set('brightnessV',s.brightness+'% · '+(s.brightness>50?'自然暖光':'低照度暖光'))
   text('follow',s.follow?'查看联动设备':'跟随住户')
   set('shadeStatus',!s.shadeLink?'按隐私面板设置':[
    '回家时恢复原有窗户设置','离家时临时遮蔽全屋外窗','睡眠时临时遮蔽卧室与卫浴窗','观影时临时遮蔽影院外窗'
   ][s.routine])
   set('linked',(s.manual?'手动调整':'模式联动')+' · '+(s.fan?'新风送风中':'新风关闭')+' · '+(s.sensor?'感应照明开启':'感应关闭'))
  }
 }
 function update(dt){
  if(!tab)return
  s.time+=dt;acc+=dt
  if(tab==='safe'){actor.tick(dt);fx.safe(s,actor.man)}
  if(tab==='comfort'){
   s.solarGain=solarGain()
   exchange=air(s,dt)
   for(const id of ['COMFORT.PATIO.W','COMFORT.PATIO.E'])doors.get(id).userData.manual=s.window
  }
  if(tab==='green'){power=grid(s,dt);fx.energy(dt,power)}
  if(tab==='smart'){
   privacy.link(s.shadeLink?routines[s.routine][0]:'')
   if(s.follow)person.update(dt)
   else actor.tick(dt)
   if(s.routine===1&&!s.autoClosed&&!actor.state.route.length&&actor.state.dest?.name==='入户门厅'){
    for(const id of ['DOOR.05','DOOR.06'])doors.get(id).userData.manual=false
    s.autoClosed=true
   }
   fx.smart(s,dt)
   roomLight(s.brightness/100,1-s.brightness/125,s.sensor?actor.man.position:null)
  }
  fx.actuate(s,dt)
  if(tab==='comfort')fx.air(s,dt)
  if(acc>.12){render();acc=0}
  camera.updateMatrixWorld();project()
 }
 function home(){
  if(tab==='safe')safety()
  else if(tab==='smart'&&s.follow)person.enter()
  else if(lastCamera)shot(lastCamera)
 }
 return {enter,leave,update,home,offset,get tab(){return tab},get data(){return s},get power(){return power},get following(){return tab==='smart'&&s.follow}}
}
