import {fromIndex, daylight, daySeries, ventilation, heatLoss, transmission, waterMass} from './analysis-model.js'

const get = id => document.getElementById(id)
const schema = 'atrium.envelope.v1'
const text = (id, value) => { get(id).textContent = value }
const fixed = (v, digits=1) => v.toFixed(digits)
const value = (id, amount, unit) => {
  const suffix = document.createElement('small')
  suffix.textContent = unit
  get(id).replaceChildren(String(amount), suffix)
}
const controls = [
  ['location','latitude','纬度',-65,65,0.1,31.2,n => (n<0?'南纬 ':'北纬 ') + fixed(Math.abs(n))+'°'],
  ['location','rotation','立面朝向',-180,180,1,0,n => n ? '南偏'+(n<0?'东 ':'西 ')+Math.abs(n)+'°':'正南'],
  ['neighbor','height','屏障高度',0,55,0.5,0,n => n ? n+' m' : '无屏障'],
  ['neighbor','distance','离窗距离',1,80,1,20,'m'],
  ['wind','windowOpen','厨房窗开启行程',0,100,1,60,'%'],
  ['wind','kitchenOpen','中厨移门净开度',0,100,1,100,'%'],
  ['wind','patioOpen','露台门开度',0,100,1,25,'%'],
  ['wind','speed','室外参考风速',0,8,0.1,1.5,'m/s'],
  ['wind','pressure','风压系数差 ΔCp',0,1.2,0.05,0.35,n => fixed(n,2)],
  ['heat','u','玻璃传热系数 U',0.6,6,0.1,1.8,'W/(m²·K)'],
  ['heat','delta','室内高于室外',0,45,1,18,'K'],
  ['noise','reduction','完好玻璃隔声量',15,55,1,35,'dB'],
  ['waterLevel','fill','水深占内深比例',0,100,'any',0,n=>fixed(n,2)+' %'],
  ['noise','gap','全立面等效漏声面积',0,1000,5,100,'cm²'],
]

function createControls(model) {
  for (const [group,id,name,min,max,step,initial] of controls) {
    const label = document.createElement('label')
    label.htmlFor = id
    label.className = 'slider'
    label.append(name)
    const out = document.createElement('output')
    out.htmlFor.add(id)
    out.id = id+'Value'
    const input = document.createElement('input')
    Object.assign(input,{type:'range',id,min,max,step,defaultValue:id==='fill' ? 100*model.basin.level/model.basin.depth : initial})
    label.append(out)
    get(group).append(label,input)
  }
}

function settings() {
  const data = {date:get('date').value, hour:+get('hour').value}
  for (const [,id,,,,,,unit] of controls) {
    const n = +get(id).value
    text(id+'Value',typeof unit === 'function' ? unit(n) : n+' '+unit)
    data[id] = n
  }
  return data
}

// Import the inputs only, never values from an earlier (possibly different) model.
async function readSettings(file) {
  if (file.size > 1_000_000) throw Error('文件过大。')
  const data = JSON.parse(await file.text())
  if (data?.schema !== schema) throw Error('请选择本页导出的 JSON 记录。')
  const inputs = ['date','hour',...controls.map(c=>c[1])]
  const fields = inputs.map(id=>{
    const input = get(id).cloneNode()
    const value = data.试算条件?.[id] ?? (id==='kitchenOpen' ? 100 : undefined)
    input.disabled = false
    input.value = value
    const valid = id === 'date' ? input.value === value : input.valueAsNumber === value
    if (!valid || !input.checkValidity()) throw Error('输入条件不在允许范围内。')
    return [id,input.value]
  })
  for (const [id,n] of fields) get(id).value=n
}

function renderFacade(model, current) {
  const left = Math.min(...model.facade.map(p => p.lo[0]))
  const right = Math.max(...model.facade.map(p => p.hi[0]))
  const top = Math.max(...model.facade.map(p => p.hi[1]))
  const scale = Math.min(568 / (right-left), 305/top)
  const x0 = 360 - (left+right)/2 * scale
  const x = v => fixed(x0 + v * scale,2), y = v => fixed(323 - v * scale,2)
  const l = +x(left), r = +x(right), t = +y(top)
  let svg = `<path fill="#1f434b" stroke="#789698" stroke-width="1"
    d="M${l-13} 326 V${t-9} H${r+13} V326Z"/>
    <path d="M${l-26} ${t-10}H${r+26}M${l-26} ${t-14}H${r+26}M${l-36} 327H${r+36}"
    stroke="#adcbc9" stroke-width="2"/>`
  for (const {pane,runs,ratio} of current.faces) {
    const [a,b] = pane.lo, [c,d] = pane.hi
    const path = runs.map(([x1,y1,w,h]) =>
      `M${x(x1)} ${y(y1)}H${x(x1+w)}V${y(y1+h)}H${x(x1)}Z`).join('')
    // The title uses only the inferred position and numerical results.
    svg += `<g><title>底标高 +${fixed(b,2)} m · 直射 ${fixed(ratio*100)}%</title>
      <rect x="${x(a)}" y="${y(d)}" width="${fixed((c-a)*scale,2)}" height="${fixed((d-b)*scale,2)}" fill="#31565e"/>
      <path d="${path}" fill="#ffcb79" stroke="#ffcb79" stroke-width=".48"/>
      <rect x="${x(a)}" y="${y(d)}" width="${fixed((c-a)*scale,2)}" height="${fixed((d-b)*scale,2)}" fill="none" stroke="#b2ccca" stroke-width=".9"/></g>`
  }
  const middle = Math.max(...model.facade.filter(p=>p.type==='Pane').map(p=>p.hi[1]))
  for (const level of [0,middle,top]) {
    svg += `<path stroke="#8cacae" d="M${r+13} ${y(level)}h17"/>
      <text x="${r+35}" y="${+y(level)+4}">+${fixed(level,2)}</text>`
  }
  svg += `<path stroke="#8cacae" d="M${l} 336v10m0-5H315m90 0H${r}m0-5v10"/>
    <text text-anchor="middle" x="360" y="346">${fixed(right-left,2)} m</text>`
  get('elevation').innerHTML = svg
}

function renderTimeline(series, hour) {
  const marker = hour * 40
  get('bars').innerHTML = series.values.map((n,i) =>
    `<rect x="${i*10+1}" y="${60-54*n}" width="8" height="${2+54*n}" fill="${n?'#e6b571':'#46656c'}"/>`).join('') +
    `<path d="M${marker} 0V62" stroke="#fff" stroke-width="3"/><circle cx="${marker}" cy="6" r="6" fill="white"/>`
  text('clock', String(Math.floor(hour)).padStart(2,'0')+':'+String((hour%1)*60).padStart(2,'0'))
}

function glassTable(model) {
  text('bill-summary',`${model.panes.length} 块 · ${model.modules.size} 种规格 · 约 ${fixed(model.totalGlass,2)} m²`)
  const grouped = new Map()
  for (const p of model.panes) {
    const key = [p.width,p.height].map(v=>Math.round(v*1000)).join(' × ')
    if (!grouped.has(key)) grouped.set(key,[])
    grouped.get(key).push(p.name)
  }
  for (const [dimension,entries] of [...grouped].sort((a,b)=>b[1].length-a[1].length)) {
    const tr = get('sizes').insertRow()
    for (const col of [dimension,entries.length,entries.join('、')]) tr.insertCell().textContent=col
  }
}

function start(model) {
  createControls(model)
  glassTable(model)
  text('glass', `${model.facade.length} 块玻璃　${fixed(model.area,2)} m²`)
  text('apertures', `模型读取的中厨门洞约 ${fixed(model.passage,2)} m²，厨房两片活动玻璃面积约 ${fixed(model.inlet,2)} m²，露台两片活动玻璃约 ${fixed(model.outlet,2)} m²。均按玻璃外包矩形近似可开启范围。`)
  let cachedKey, series, reference, record
  function update() {
    if (!get('date').checkValidity()) {
      get('download').disabled=true
      text('status','请输入有效日期，结果暂时保留上一组条件。')
      get('status').hidden=false
      return
    }
    get('status').hidden = true
    get('download').disabled = false
    const s = settings()
    const key = JSON.stringify([s.latitude,s.rotation,s.date,s.height,s.distance])
    if (key !== cachedKey) {
      series = daySeries(model,s)
      reference = s.height ? daySeries(model,{...s,height:0}) : series
      cachedKey = key
    }
    const current = daylight(model,s,s.hour,true), {sun} = current
    const wind = ventilation(model,s), heat = heatLoss(model.area,s), sound = transmission(model.area,s)
    renderFacade(model,current)
    renderTimeline(series,s.hour)
    text('alt',`太阳高度 ${fixed(sun.altitude)}°　方位 ${fixed(sun.azimuth)}°`)
    text('sky',sun.y<=0 ? '太阳在地平线下' : sun.z<=0 ? '立面背向太阳' : current.lit>0 ? '玻璃表面有直射' : '直射被遮挡')
    value('fraction',fixed(100*current.fraction),'%')
    value('lit',fixed(current.lit),'m²')
    value('equivalent',fixed(series.equivalent,2),'h')
    get('distance').disabled = s.height === 0
    text('impact',s.height ? `对比无屏障情形的 ${fixed(reference.equivalent,2)} h，当日等效全照减少 ${fixed(reference.equivalent-series.equivalent,2)} h。` :
      '当前只计模型自身遮挡。提高屏障，查看前方建筑对全天直射的影响。')
    value('flow',fixed(wind.flow,2),'m³/s')
    text('opening',`北侧开口约 ${fixed(wind.north,2)} m²，中厨移门约 ${fixed(wind.middle,2)} m²，南侧约 ${fixed(wind.south,2)} m²，串联等效面积 ${fixed(wind.equivalent,2)} m²。`)
    value('power',fixed(heat.watts/1000,2),'kW')
    const diff = heat.watts - heat.reference
    const comparison = diff === 0 ? '与参照方案相同' : `${diff>0?'多损失':'少损失'} ${fixed(Math.abs(diff)/1000,2)} kW`
    text('base',`参照玻璃传热功率 ${fixed(heat.reference/1000,2)} kW。当前方案${comparison}。`)
    value('loss',fixed(sound.effective),'dB')
    text('leak',`开缝面积占比 ${fixed(sound.fraction*100,4)}%，比完好状态损失 ${fixed(Math.max(0,s.reduction-sound.effective))} dB。`)
    const pool=waterMass(model.basin,s.fill/100)
    const actual=waterMass(model.basin,model.basin.level/model.basin.depth)
    value('mass',fixed(pool.mass,0),'kg 水')
    text('waterSummary',`试算水深 ${fixed(s.fill/100*model.basin.depth,3)} m，体积 ${fixed(pool.volume,2)} m³。`)
    text('waterHint',`模型水深 ${fixed(model.basin.level,3)} m，约 ${fixed(actual.mass,0)} kg。加至池沿约 ${fixed(waterMass(model.basin,1).mass,0)} kg。此处未评估楼板承载力。`)
    record = {
      schema,
      说明:'课程方案初筛。真太阳时、北纬为正、正南向西转为正。风热声试算相互独立。详见 analysis.html 各项假设。',
      试算条件:s,
      条件单位:{latitude:'°',rotation:'°',hour:'h',distance:'m',height:'m',speed:'m/s',pressure:'ΔCp',windowOpen:'%',kitchenOpen:'%',patioOpen:'%',u:'W/(m²·K)',delta:'K',reduction:'dB @ 500 Hz',gap:'cm²',fill:'%'},
      模型几何:{南窗面积_m2:model.area,北侧活动窗面积_m2:model.inlet,中厨门洞面积_m2:model.passage,南侧活动门面积_m2:model.outlet,玻璃规格计数_mm:Object.fromEntries(model.modules),南窗:model.facade},
      结果:{
        太阳高度_deg:sun.altitude,太阳方位_deg:sun.azimuth,
        直射面积_m2:current.lit,立面直射比例:current.fraction,当日等效全照_h:series.equivalent,
        无假设屏障时_h:reference.equivalent,各刻钟中点直射比例:series.values,
        泡池水量_m3:pool.volume,泡池水质量_kg:pool.mass,风量_m3_s:wind.flow,玻璃传热损失_W:heat.watts,组合隔声量_dB:sound.effective,
      }
    }
  }
  get('study').addEventListener('input',update)
  get('reset').disabled = false
  get('reset').onclick = () => {
    for (const el of document.querySelectorAll('#study input')) el.value = el.defaultValue
    update()
  }
  get('replay').disabled=false
  get('replay').onclick = () => get('file').click()
  get('file').onchange = async event => {
    const [file] = event.target.files
    if (!file) return
    try {
      await readSettings(file)
      update()
      text('status','已导入试算条件，结果已按当前模型重新计算。')
    } catch (error) {
      text('status',error instanceof SyntaxError ? '文件内容不是有效的 JSON。' : error.message)
    } finally {
      get('status').hidden=false
      event.target.value=''
    }
  }
  get('download').onclick = () => {
    const link=document.createElement('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}))
    link.download='atrium-'+record.试算条件.date+'.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
  update()
  get('study').hidden=false
}

fetch('./index.json').then(response=>{
  if (!response.ok) throw Error('索引读取失败，请检查本地服务。')
  return response.json()
}).then(index=>start(fromIndex(index))).catch(error=>{
  get('status').hidden = false
  text('status','无法开始计算。'+error.message)
})
