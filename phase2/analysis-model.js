// The index is exported in Three.js axes, in metres. +X east, +Y up, +Z south
// when rotation is zero. The south-facing glazing is observed from the yard.
const rad = Math.PI / 180
const glass = new Set(['Pane', 'Clerestory', 'Glazing', 'Library glazing'])
const structure = new Set([
  'Wall', 'Jamb', 'Mullion', 'Rail', 'Transom', 'Stile', 'Sill', 'Lintel',
  'Header', 'Soffit', 'Ivory cornice', 'Bronze reveal', 'Travertine pier',
  'Sun blade', 'Library wall', 'Library frame', 'West column', 'Head track'
])

export function fromIndex(index) {
  const parts = Object.values(index.groups).flat().map(([,name,,material,id,lo,hi]) => {
    const width = Math.max(hi[0] - lo[0], hi[2] - lo[2])
    const height = hi[1] - lo[1]
    return { name, type: name.split('.')[0], material, id, lo, hi, width, height, area: width * height }
  })
  const panes = parts.filter(p => glass.has(p.type) && p.material === 'glass')
  const facade = panes.filter(p => p.type === 'Clerestory' || p.type === 'Pane')
  const inlets = panes.filter(p => p.id.startsWith('COMFORT.WINDOW.'))
  const outlets = panes.filter(p => p.id.startsWith('COMFORT.PATIO.'))
  if (!facade.length || !inlets.length || !outlets.length)
    throw Error('未识别客厅幕墙或厨房、露台活动扇。请检查模型与索引版本。')
  const frames = parts.filter(p => p.type==='Kitchen frame')
  const left = Math.max(...frames.filter(p=>p.hi[0]<-1).map(p=>p.hi[0]))
  const right = Math.min(...frames.filter(p=>p.lo[0]>-1).map(p=>p.lo[0]))
  const passage = (right-left)*parts.find(p=>p.type==='Kitchen track').lo[1]
  if(!Number.isFinite(passage)||passage<=0) throw Error('中厨门洞尺寸缺失')
  const front = Math.max(...facade.map(p => p.hi[2]))
  const back = Math.min(...facade.map(p => p.hi[2]))
  const obstacles = parts.filter(p => structure.has(p.type) && p.hi[2] > back && p.hi[1] > 0)
  const modules = new Map()
  for (const p of panes) {
    const dimension = [p.width, p.height].map(v => Math.round(v * 1000)).join(' × ')
    modules.set(dimension, (modules.get(dimension) || 0) + 1)
  }
  const spa = parts.find(p => p.type === 'Cedar plunge')
  const water = parts.find(p => p.material === 'sea' && p.lo[1] > 3.8)
  if (!spa || !water) throw Error('泡池构件缺失')
  // Inner profile and base thickness are defined by the B7 mesh in model/build.py.
  const basin = { base:1.132, rim:1.172, depth:spa.height-.14, level:water.hi[1]-spa.lo[1]-.14 }
  const area = list => list.reduce((a,p) => a + p.area, 0)
  return {
    facade, front, obstacles, modules, panes, basin,
    area: area(facade), totalGlass: area(panes),
    inlet: area(inlets), outlet: area(outlets), passage,
  }
}

// Fourier approximation for declination per NOAA General Solar Position Calculations.
// Use apparent solar hours, so no civil time zone or assumed longitude is needed.
export function sunAt({date, latitude, rotation}, hour) {
  const year = Number(date.slice(0,4))
  const first = Date.UTC(year, 0, 1)
  const span = Date.UTC(year + 1, 0, 1) - first
  const g = 2 * Math.PI * (Date.parse(date) - first) / span
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g)
    - 0.006758 * Math.cos(2*g) + 0.000907 * Math.sin(2*g)
    - 0.002697 * Math.cos(3*g) + 0.00148 * Math.sin(3*g)
  const phi = latitude * rad, h = (hour - 12) * 15 * rad, b = rotation * rad
  const horiz = Math.cos(dec) * Math.cos(h)
  const up = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * horiz
  const east = -Math.cos(dec) * Math.sin(h)
  const south = Math.sin(phi) * horiz - Math.cos(phi) * Math.sin(dec)
  return {
    x: east * Math.cos(b) + south * Math.sin(b),
    y: up,
    z: south * Math.cos(b) - east * Math.sin(b),
    altitude: Math.asin(Math.max(-1, Math.min(1, up))) / rad,
    azimuth: (Math.atan2(east, -south) / rad + 360) % 360,
  }
}

// Test the forward half-ray against the intersection of three axis-aligned slabs.
// Both y and z are positive for a sunlit study face.
function occluded(x, y, z, sx, sy, sz, boxes) {
  for (const {lo, hi} of boxes) {
    if (hi[1] <= y || hi[2] <= z) continue
    const near = Math.max(0, (lo[1] - y) * sy, (lo[2] - z) * sz)
    const far = Math.min((hi[1] - y) * sy, (hi[2] - z) * sz)
    if (near > far) continue
    if (!sx) {
      if (x >= lo[0] && x <= hi[0]) return true
    } else {
      const a = (lo[0] - x) * sx, b = (hi[0] - x) * sx
      if (Math.max(a,b) >= near && Math.min(a,b) <= far) return true
    }
  }
  return false
}

export function daylight(model, settings, hour, detail = false) {
  const sun = sunAt(settings, hour)
  const boxes = [...model.obstacles]
  if (settings.height > 0) {
    const z = model.front + settings.distance
    boxes.push({lo: [-16,0,z], hi: [16,settings.height,z + 0.01]})
  }
  const cols = detail ? 16 : 5, rows = detail ? 36 : 10
  const faces = []
  const sx = Math.abs(sun.x) < 1e-10 ? 0 : 1 / sun.x
  const sy = 1 / sun.y, sz = 1 / sun.z
  const facing = sun.y > 1e-8 && sun.z > 1e-8
  let lit = 0
  for (const pane of model.facade) {
    const [left, bottom] = pane.lo
    const dx = pane.width / cols, dy = pane.height / rows
    let count = 0
    const runs = []
    if (facing) {
      for (let j=0; j<rows; j++) {
        const y = bottom + (j + 0.5) * dy
        let start = -1
        for (let i=0; i<=cols; i++) {
          const x = left + (i + 0.5) * dx
          const visible = i < cols && !occluded(x,y,pane.hi[2]+0.0001,sx,sy,sz,boxes)
          if (visible && start < 0) start = i
          if (!visible && start >= 0) {
            count += i - start
            if (detail) runs.push([left + start * dx, bottom + j * dy, (i-start)*dx, dy])
            start = -1
          }
        }
      }
    }
    lit += count * dx * dy
    if (detail) faces.push({pane,runs,ratio: count / (rows*cols)})
  }
  return {sun, hour, lit, faces, fraction: Math.min(1, lit / model.area)}
}

export function daySeries(model, settings) {
  // Area-weighted equivalent full-face duration, not statutory sunshine hours.
  const values = Array.from({length:96}, (_,i) => daylight(model,settings,(i + 0.5)/4).fraction)
  return {values, equivalent: values.reduce((a,b) => a+b,0)/4}
}

// Two orifices in series with a common discharge coefficient. The top-hung
// panel is represented by its lower gap; lateral openings and screens omitted.
export function ventilation(model, {windowOpen, patioOpen, kitchenOpen=100, speed, pressure}) {
  const north = model.inlet * Math.sin(0.94 * windowOpen / 100)
  const south = model.outlet * patioOpen / 100
  const middle = model.passage * kitchenOpen / 100
  const equivalent = Math.min(north,south,middle)>0 ? 1 / Math.hypot(1/north,1/south,1/middle) : 0
  const flow = 0.6 * equivalent * speed * Math.sqrt(pressure)
  return {north, middle, south, equivalent, flow}
}

export function heatLoss(area, {u, delta}) {
  return {watts: u * area * delta, reference: 2.8 * area * delta}
}

// Power transmission coefficients sum by area. The slit is idealised as
// acoustically transparent. Single-band estimates cannot give a rated Rw.
export function transmission(area, {reduction, gap}) {
  const fraction = Math.min(1, gap / 10000 / area)
  const coefficient = (1 - fraction) * 10 ** (-reduction / 10) + fraction
  return {effective: -10 * Math.log10(coefficient), fraction}
}

// Approximate the 64-sided pool as a circular frustum. The result is water
// mass alone, with no assumptions about the load path or floor capacity.
export function waterMass(basin, fraction) {
  if (!(fraction >= 0 && fraction <= 1)) throw new RangeError('水位应在 0 到 1 之间')
  const r = basin.base, R = r + fraction*(basin.rim - r)
  const volume = Math.PI * fraction * basin.depth * (r*r+r*R+R*R) / 3
  return {volume, mass:volume*1000}
}
