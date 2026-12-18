import * as T from 'three'
import './privacy.css'

// Only building windows get a film. Keep stairs, guards, shower screens and
// interior partitions clear even when all window zones are switched together.
const rooms = ['客餐厅','儿童房','客房','客卫','中厨','健身房','家庭影院','二层连廊','主人套房','主卫']
const states = ['透明','遮蔽','单向']
const modes = new Float32Array(rooms.length)
const windows = new WeakMap()
const localEye = new T.Vector3()

function windowOf(part) {
  if (!/^(Glazing|Pane|Clerestory)(\.|$)/.test(part.name)) return
  const {lo,hi,col} = part
  const center = lo.clone().lerp(hi,.5)
  const {x,z} = center
  const lateral = hi.x-lo.x < hi.z-lo.z
  const normal = new T.Vector3()
  let room
  if (col === 'A1 Envelope') {
    if (lateral) {
      normal.x = Math.sign(x)
      room = x<0 ? (z>0?'儿童房':'客房') : (z>0?'家庭影院':'健身房')
    } else {
      normal.z = Math.sign(z)
      if (z>0) room = x<-6?'儿童房':x>6?'家庭影院':'客餐厅'
      else room = x<-9?'客房':x<-6?'客卫':x<6?'中厨':'健身房'
    }
  } else if (col === 'B1 Upper walls') {
    if (lateral) {
      // The west-facing windows of the suite also look into the atrium.
      normal.x = x>10?1:-1
      room = x<0?'客餐厅':x>10&&z<0?'主卫':'主人套房'
    } else {
      normal.z = Math.sign(z)
      room = z>0?'主人套房':x<6?'二层连廊':x<9.7?'主人套房':'主卫'
    }
  } else return
  return {center,normal,zone:rooms.indexOf(room)}
}

// Picking must agree with the rendered side of an operable sash.
export function privacyBlocks(part,camera) {
  const pane = windows.get(part)
  if (!pane || modes[pane.zone]===0) return false
  if (modes[pane.zone]===1) return true
  part.mesh.worldToLocal(localEye.copy(camera.position))
  return localEye.sub(pane.center).dot(pane.normal)>=0
}

function filmMaterial({cut,dusk,noise,horizon}) {
  // Write real opaque depth before transparent glass. The inside of one-way
  // film is discarded, leaving the existing clear material completely intact.
  return new T.ShaderMaterial({
    uniforms:{cut,dusk,mode:{value:modes}},
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1,
    vertexShader:`
      attribute vec3 pane;
      attribute vec2 paneUV;
      uniform float mode[${rooms.length}];
      varying vec3 wp;
      varying vec3 outward;
      varying float state;
      varying vec2 local;
      void main(){
        wp=(modelMatrix*vec4(position,1.)).xyz;
        outward=mat3(modelMatrix)*vec3(pane.x,0.,pane.y);
        state=mode[int(pane.z)];
        local=paneUV;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }
    `,
    fragmentShader:noise+horizon+`
      uniform float cut,dusk;
      varying vec3 wp;
      varying vec3 outward;
      varying float state;
      varying vec2 local;
      void main(){
        if(state<.5 || wp.y>cut || (cut<10. && wp.z< -6.01)) discard;
        vec3 eye=normalize(cameraPosition-wp);
        float facing=dot(eye,outward);
        if(state>1.5 && facing<0.) discard;
        vec3 r=reflect(-eye,outward);
        float edge=pow(1.-abs(facing),3.);
        vec2 border=min(local,1.-local);
        float reveal=smoothstep(0.,.115,min(border.x,border.y));
        vec3 ink;
        if(state>1.5) {
          // A dark reflective coating. Approximate the garden and light from
          // the sky without rendering a second camera for each window.
          vec3 sky=atmosphere(r,dusk)*vec3(.52,.66,.73);
          float ridge=mountain(r.xz*8.);
          float line=-.17+.18*ridge;
          vec3 garden=mix(vec3(.017,.045,.04),vec3(.11,.17,.14),ridge);
          vec3 tint=mix(garden,sky,smoothstep(line-.025,line+.025,r.y));
          tint+=mix(vec3(.19,.26,.3),vec3(.21,.12,.09),dusk)*exp(-abs(r.y)*8.);
          ink=tint*(.85+.38*edge)+vec3(.016,.028,.038);
        } else {
          // Satin glass, shaded independently of anything behind the pane.
          float y=smoothstep(-.6,.8,r.y);
          float u=dot(wp.xz,vec2(outward.z,-outward.x));
          float silk=grain(vec2(u*96.,wp.y*7.))-.5;
          vec3 outer=mix(vec3(.31,.45,.48),vec3(.24,.28,.31),dusk);
          vec3 inner=mix(vec3(.70,.81,.84),vec3(.56,.39,.22),dusk);
          ink=mix(inner,outer,step(0.,facing))*(.53+.78*y+.21*edge+.05*silk);
        }
        ink*=.86+.14*reveal;
        gl_FragColor=vec4(ink,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
}

// One lightweight child per existing batch, bound to the actual triangle
// ranges. Its parent handles the pivot, slide travel and floor visibility.
function bindFilm(mesh,material) {
  const source = mesh.geometry
  const tags = new T.BufferAttribute(new Float32Array(source.attributes.position.count*3),3)
  const uv = new T.BufferAttribute(new Float32Array(source.attributes.position.count*2),2)
  const pos = source.attributes.position
  const indices = []
  const zones = new Set()
  for (const p of mesh.userData.parts) {
    const pane = windowOf(p)
    if (!pane) continue
    windows.set(p,pane)
    zones.add(pane.zone)
    const axis = pane.normal.x?'z':'x'
    for (let k=p.start*3;k<p.end*3;k++) {
      const v = source.index.getX(k)
      indices.push(v)
      tags.setXYZ(v,pane.normal.x,pane.normal.z,pane.zone)
      const u = pane.normal.x?pos.getZ(v):pos.getX(v)
      uv.setXY(v,(u-p.lo[axis])/(p.hi[axis]-p.lo[axis]),(pos.getY(v)-p.lo.y)/(p.hi.y-p.lo.y))
    }
  }
  if (!indices.length) return
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',source.attributes.position)
  geometry.setAttribute('pane',tags)
  geometry.setAttribute('paneUV',uv)
  geometry.setIndex(indices)
  const film = new T.Mesh(geometry,material)
  film.name = 'Privacy film'
  mesh.add(film)
  return () => { film.visible = Array.from(zones).some(z=>modes[z]!==0) }
}


function zoneRow(label,zone) {
  const choices = states.map((state,i) =>
    `<button type="button" data-mode="${i}" aria-label="${label}${state}">${state}</button>`).join('')
  return `<div class="windowRow" data-zone="${zone}" role="group" aria-label="${label}">
    <span>${label}</span><div>${choices}</div></div>`
}

export function installPrivacy(batches,uniforms,redraw) {
  const material = filmMaterial(uniforms)
  const films = batches.filter(mesh=>mesh.userData.type==='glass')
    .map(mesh=>bindFilm(mesh,material)).filter(Boolean)

  const trigger = document.createElement('button')
  trigger.id = 'privacy'
  trigger.title = '窗户隐私'
  trigger.setAttribute('aria-label','窗户隐私')
  trigger.setAttribute('aria-controls','privacyPanel')
  trigger.setAttribute('aria-expanded','false')
  trigger.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 12s3.8-6.1 9-6.1S21 12 21 12s-3.8 6.1-9 6.1S3 12 3 12Z"/>
    <circle cx="12" cy="12" r="2.8"/><path class="eyeSlash" d="M4 4l16 16"/>
  </svg><span>隐私</span>`
  document.querySelector('#day').before(trigger)
  const panel = document.createElement('section')
  panel.id = 'privacyPanel'
  panel.className = 'glass'
  panel.hidden = true
  panel.setAttribute('aria-label','窗户隐私设置')
  panel.innerHTML = `
    <div class="windowTitle">
      <strong>窗户隐私</strong><output aria-live="polite"></output>
      <button type="button" aria-label="关闭隐私设置"><svg viewBox="0 0 20 20" stroke="currentColor" stroke-width="1.7"
        stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15"/></svg></button>
    </div>
    <p>单向模式模拟室内可见、室外遮挡的效果。入夜建议遮蔽，并关好门窗。</p>
    <label>暮色自动全屋遮蔽<input type="checkbox" role="switch"></label>
    ${zoneRow('全屋',-1)}
    ${rooms.map(zoneRow).join('')}`
  document.body.append(panel)

  function show(open) {
    panel.hidden = !open
    trigger.setAttribute('aria-expanded', String(open))
    if (open) {
      panel.scrollTop = 0
      panel.querySelector('button').focus({preventScroll:true})
    } else if (panel.contains(document.activeElement)) trigger.focus({preventScroll:true})
  }
  trigger.onclick = () => show(panel.hidden)
  panel.querySelector('.windowTitle button').onclick = () => show(false)
  document.addEventListener('pointerdown',e=>{
    if (!panel.hidden && !panel.contains(e.target) && !trigger.contains(e.target)) show(false)
  })
  document.addEventListener('keydown',e=>{
    if (panel.hidden) return
    if (e.code==='Escape') {
      e.stopPropagation()
      show(false)
    } else if (e.code==='KeyH' || /^[1-8]$/.test(e.key)) show(false)
    else if (panel.contains(e.target) && e.code.startsWith('Arrow')) e.stopPropagation()
  })

  const auto = panel.querySelector('input')
  const status = panel.querySelector('output')
  const controls = panel.querySelectorAll('[data-mode]')
  const preferences = new Float32Array(rooms.length)
  let override
  function sync(force=false) {
    const night = auto.checked && uniforms.dusk.value>=.5
    if (!force && night===override) return
    override = night
    if (night) modes.fill(1)
    else modes.set(preferences)
    for (const apply of films) apply()
    const protectedCount = modes.filter(n=>n!==0).length
    trigger.classList.toggle('protected',protectedCount>0)
    status.textContent = night?'暮色自动遮蔽':protectedCount===0?'全屋透明':
      modes.every(n=>n===modes[0])?'全屋'+states[modes[0]]:`已开启 ${protectedCount} / ${rooms.length} 区`
    for (const button of controls) {
      const zone = +button.closest('[data-zone]').dataset.zone
      const mode = +button.dataset.mode
      const on = zone<0 ? modes.every(n=>n===mode) : modes[zone]===mode
      button.setAttribute('aria-pressed',String(on))
      button.disabled = night
    }
  }
  auto.onchange = () => { sync(true); redraw() }
  for (const button of controls) {
    button.onclick = () => {
      const zone = +button.closest('[data-zone]').dataset.zone
      const mode = +button.dataset.mode
      if (zone<0) preferences.fill(mode)
      else preferences[zone] = mode
      sync(true)
      redraw()
    }
  }
  sync()
  return sync
}
