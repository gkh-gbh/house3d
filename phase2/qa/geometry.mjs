// Run directly with node qa/geometry.mjs. All probes use the exported scene in
// metres, Y up. The device catalogue alone uses Blender's (X, Y, Z) axes.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Matrix4, Ray, Triangle, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { doorSign, maxWindowAngle, slideOffset } from '../motion.js'

const read = name => readFileSync(new URL('../' + name, import.meta.url))
const meta = JSON.parse(read('public/index.json'))
const { devices } = meta
const file = read('public/villa.glb')
const glb = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
const parts = []
const mm = d => Math.round(d * 10000) / 10
const epsilon = 0.00001 // index.json rounds coordinates to five decimals.
const v = (x, y, z) => new Vector3(x, y, z)
const ofType = type => parts.filter(p => p.type === type)
const deviceParts = id => parts.filter(p => p.id === id || devices[p.id]?.parent === id)
const pivot = id => {
  const [x, y, z] = devices[id].position
  return v(x, z, -y)
}
function expectCount(list, count, title) {
  assert.equal(list.length, count, `${title} 数量异常，预期 ${count}，得到 ${list.length}`)
  return list
}

// Read the face ranges used by the live picker. Recompute the bounds of every
// range from its indexed vertices before accepting any QA measurements.
function validateBundle() {
  const meshes = glb.scene.children
  assert.deepEqual(meshes.map(m => m.name).sort(), Object.keys(meta.groups).sort(), 'GLB 批次与索引不匹配')
  assert.deepEqual(devices, JSON.parse(read('model/devices.json')), '设备目录和导出版本不一致')
  const names = new Set()
  let triangles = 0
  for (const mesh of meshes) {
    const { index, attributes: { position, normal, color } } = mesh.geometry
    assert(mesh.matrix.equals(new Matrix4()), mesh.name + ' 存在未烘焙的变换')
    assert(index.count % 3 === 0 && normal.count === position.count && color.count === position.count)
    const point = v()
    let start = 0
    for (const [end, name, group, mat, id, lo, hi] of meta.groups[mesh.name]) {
      assert(Number.isInteger(end) && start < end && end * 3 <= index.count, name + ' 面范围错误')
      assert(name && !names.has(name), name + ' 重名或缺名')
      names.add(name)
      assert(!id || devices[id]?.parts.includes(name), name + ' 设备引用异常')
      const box = new Box3()
      for (let i = start * 3; i < end * 3; i++) {
        const j = index.getX(i)
        assert(j < position.count, name + ' 顶点索引越界')
        box.expandByPoint(point.fromBufferAttribute(position, j))
      }
      assert(box.min.distanceTo(v(...lo)) <= epsilon && box.max.distanceTo(v(...hi)) <= epsilon, name + ' 索引与实际边界不一致')
      parts.push({ name, type: name.split('.')[0], group, mat, id, box, center: box.getCenter(v()), index, position, start, end })
      start = end
    }
    assert.equal(start * 3, index.count, mesh.name + ' 有未索引三角面')
    triangles += start
  }
  assert.equal(triangles, meta.triangles)
  assert.equal(parts.length, meta.parts)
  for (const [id, d] of Object.entries(devices)) {
    assert(d.parts.length && d.label && d.position.length === 3 && d.position.every(Number.isFinite), id + ' 属性不完整')
    assert(!d.parent || devices[d.parent], id + ' 父设备缺失')
    assert.deepEqual(parts.filter(p => p.id === id).map(p => p.name).sort(), [...d.parts].sort(), id + ' 构件不匹配')
  }
  for (const i of [1,2,3,4,5,6,7,8,9,10,12]) {
    const id='DOOR.'+String(i).padStart(2,'0')
    expectCount(deviceParts(id).filter(p => p.type === 'Pivot'), 1, id)
  }
  console.log(`✓ 模型与索引同步，共 ${parts.length} 个构件，${triangles} 个三角面，${Object.keys(devices).length} 个设备`)
}
validateBundle()

// Run independent checks even if an earlier one fails. Fail fast only when
// the mesh/index contract itself is broken and measurements would be invalid.
const failures = []
function check(name, measure) {
  try {
    const note = measure()
    console.log(`✓ ${name}  ${note}`)
  } catch (error) {
    if (!(error instanceof assert.AssertionError)) throw error
    failures.push(name)
    console.error(`✗ ${name}  ${error.message}`)
  }
}

check('平开与滑动定位', () => {
  for (const leaf of ofType('Pivot')) {
    const { id } = leaf
    const axis = pivot(id)
    const { min, max } = leaf.box
    const [span, normal] = max.x-min.x > max.z-min.z ? ['x','z'] : ['z','x']
    assert(Math.abs(min.y - axis.y) <= epsilon, id + ' 基准标高偏离门扇底边')
    const inset = id === 'DOOR.09' ? 0 : .005
    assert(Math.min(Math.abs(axis[span]-min[span]+inset),Math.abs(axis[span]-max[span]-inset)) <= epsilon, id + ' 转轴或滑动参考点偏离门扇端部')
    if (id === 'DOOR.09') {
      assert(leaf.box.distanceToPoint(axis) <= epsilon, id + ' 滑动参考点错误')
    } else {
      const travel = leaf.center.clone().sub(axis).applyAxisAngle(v(0,1,0), doorSign(id)*Math.PI/2)
      const offset = axis[normal] - leaf.center[normal]
      assert(offset * travel[normal] > 0 && Math.abs(Math.abs(offset)-.056) <= epsilon, id + ' 铰链应偏向开启侧 56 mm')
    }
  }
  return '10 个平开铰点位于开启侧，主卫滑门原点在门扇端部'
})

// Double-sided first hit on the actual triangles. Broad-phase boxes never
// establish contact on their own (common false positives near tile joints).
const a = v(), b = v(), c = v(), hit = v()
function trace(objects, origin, direction, far = Infinity) {
  const ray = new Ray(origin, direction)
  let closest
  for (const p of objects) {
    if (!ray.intersectsBox(p.box)) continue
    for (let i = p.start * 3; i < p.end * 3; i += 3) {
      a.fromBufferAttribute(p.position, p.index.getX(i))
      b.fromBufferAttribute(p.position, p.index.getX(i + 1))
      c.fromBufferAttribute(p.position, p.index.getX(i + 2))
      if (p.transform) {
        a.applyMatrix4(p.transform)
        b.applyMatrix4(p.transform)
        c.applyMatrix4(p.transform)
      }
      if (!ray.intersectTriangle(a, b, c, false, hit)) continue
      const distance = hit.distanceTo(origin)
      if (distance > far) continue
      closest = { part: p, distance }
      far = distance
    }
  }
  return closest
}

// Nine probes in the inner footprint of the pot or foot. A seam may fall
// beneath one probe; require most of the footprint to rest on the support.
function floorGap(p, surfaces) {
  const r = (p.box.max.x - p.box.min.x) * .23
  const gaps = []
  for (let i = 0; i < 9; i++) {
    const angle = i * Math.PI / 4
    const q = p.center.clone()
    if (i) q.add(v(r * Math.sin(angle), 0, r * Math.cos(angle)))
    q.y = p.box.min.y + .025
    const result = trace(surfaces, q, v(0,-1,0))
    gaps.push(result ? result.distance - .025 : Infinity)
  }
  const gap = gaps.sort((x,y) => Math.abs(x) - Math.abs(y))[5]
  assert(Math.abs(gap) <= .002 + epsilon, p.name + ' 底部与支承面相差 ' + mm(gap) + ' mm')
  return Math.abs(gap)
}
const floors = parts.filter(p => ['Limestone','Ivory cornice','Ipe'].includes(p.type))
check('花瓶与花束', () => {
  const tables = parts.filter(p => ['Table','Coffee table','Column','Desk','Counter'].includes(p.type))
  const gaps = expectCount(ofType('Ceramic'), 6, '花瓶').map(p => {
    const gap = floorGap(p, tables)
    const stems = ofType('Stem').filter(s => s.group === p.group && s.mat === 'fern' &&
      Math.hypot(s.center.x - p.center.x, s.center.z - p.center.z) < .18 &&
      Math.abs(s.box.min.y - p.box.max.y) < .05)
    expectCount(stems, 8, p.name + ' 瓶口附近的花茎')
    return gap
  })
  return '6 组，最大支承偏差 ' + mm(Math.max(...gaps)) + ' mm'
})
check('落地花盆', () => {
  for (const p of expectCount(ofType('Planter'), 8, '花盆')) floorGap(p, floors)
  return '8 只均接地'
})
check('床头柜', () => {
  for (const p of expectCount(ofType('Nightstand'), 4, '床头柜')) floorGap(p, ofType('Carpet'))
  return '客卧与主卧 4 件均与地毯贴合'
})
check('客厅画册', () => {
  const stack = expectCount(ofType('Album'), 3, '画册').sort((p,q) => p.center.y - q.center.y)
  const vase = ofType('Ceramic').find(p => p.group === 'A3 Lounge')
  assert(vase, '客厅花瓶缺失')
  // The books are rotated. Measure the actual plan projection against the
  // widest circular envelope of the vase, not two axis-aligned rectangles.
  const centre = vase.center.clone().setY(0)
  const triangle = new Triangle()
  let clearance = Infinity
  for (const [i, p] of stack.entries()) {
    floorGap(p, i === 0 ? ofType('Coffee table') : [stack[i-1]])
    for (let j = p.start * 3; j < p.end * 3; j += 3) {
      triangle.a.fromBufferAttribute(p.position,p.index.getX(j)).setY(0)
      triangle.b.fromBufferAttribute(p.position,p.index.getX(j+1)).setY(0)
      triangle.c.fromBufferAttribute(p.position,p.index.getX(j+2)).setY(0)
      if (triangle.getArea() < 1e-12) continue
      const d = triangle.closestPointToPoint(centre,hit).distanceTo(centre)
      clearance = Math.min(clearance,d - vase.box.getSize(v()).x / 2)
    }
  }
  assert(Number.isFinite(clearance) && clearance > 0, '画册与花瓶最宽投影相交')
  return '三本逐层承托，距花瓶最宽投影 ' + mm(clearance) + ' mm'
})
const single = name => expectCount(ofType(name),1,name)[0]
const bounds = list => list.reduce((box,p) => box.union(p.box), new Box3())
check('主卫浴缸与衣帽间', () => {
  const bath = single('Bath').box
  const gap = single('Privacy glass').box.min.z - bath.max.z
  assert(Math.abs(bath.getSize(v()).z - 1.7) < epsilon && gap >= .85)
  const stool = single('Ottoman'), desk = single('Vanity desk').box
  const doors = ofType('Panel').filter(p => p.group === 'B3 Dressing')
  const clear = Math.min(...doors.map(p => p.box.distanceToPoint(stool.center))) - stool.box.getSize(v()).x / 2
  assert(Number.isFinite(clear) && clear > .29 && desk.min.y - stool.box.max.y > .27)
  assert(stool.center.z < desk.max.z && stool.center.z > desk.min.z)
  return '浴缸南端 ' + mm(gap) + ' mm，圆凳距最近闭合柜门 ' + mm(clear) + ' mm'
})
check('花园与家庭书房', () => {
  const garden = name => ofType(name).filter(p => p.group === 'B5 Sky lounge')
  const [west,south] = expectCount(garden('Garden bed'),2,'转角花槽').sort((a,b)=>a.center.z-b.center.z)
  assert(Math.abs(west.box.max.z-south.box.min.z)<epsilon)
  const planters = bounds([south,west])
  const rails = ofType('Balustrade').filter(p => p.mat === 'dark' && p.center.x < -6)
  const corner = v(planters.min.x,planters.min.y,planters.max.z)
  const setbacks = expectCount(rails,3,'花园三侧栏杆基座').map(p=>p.box.distanceToPoint(corner)).sort((a,b)=>a-b).slice(0,2)
  const walls = bounds(ofType('Library wall'))
  const slab = ofType('Foundation').find(p=>p.center.x < -6).box
  assert(!ofType('Cedar plunge').length&&!parts.some(p=>p.mat==='sea'&&p.box.min.y>3),'花园不应保留池体或积水')
  const cloth=single('Garden canopy'),table=single('Garden table')
  const seats=expectCount(ofType('Garden cushion'),3,'花园座椅')
  const feet=expectCount(ofType('Garden foot'),4,'遮阳棚柱脚')
  assert(walls.min.x>=slab.min.x-epsilon && walls.min.z>=slab.min.z-epsilon && walls.max.z<=slab.max.z,'书房超出一层西翼轮廓')
  for(const p of [west,south,...feet,...expectCount(ofType('Garden leg'),16,'桌椅脚')])floorGap(p,floors)
  for(const p of ofType('Garden post'))floorGap(p,feet)
  for(const p of seats)floorGap(p,ofType('Garden frame'))
  for(const p of [...ofType('Garden cover'),...ofType('Garden saucer')])floorGap(p,[table])
  for(const p of ofType('Garden cup'))floorGap(p,ofType('Garden saucer'))
  assert(cloth.box.min.y-3.8>2.5&&cloth.box.min.x<table.box.min.x&&cloth.box.max.x>table.box.max.x)
  for(const p of [...seats,...feet,table]){
    assert(p.box.min.x>west.box.max.x&&p.box.max.z<south.box.min.z&&p.box.min.z>walls.max.z)
    assert(!p.box.intersectsBox(single('Garden table').box)||p===table)
  }
  assert(Math.min(...setbacks) > .81 && bounds(garden('Soil')).max.y < 4.08)
  const shelves = expectCount(ofType('Library shelf'),24,'书房层板')
  const books = expectCount(ofType('Library book'),180,'书房藏书')
  for (const book of books) floorGap(book,shelves)
  expectCount(ofType('Library chair'),4,'共读桌座椅')
  expectCount(ofType('Library seat'),3,'南窗座垫')
  assert(single('Library table').box.getSize(v()).x > 2.8)
  return '花槽距栏杆基座 ' + setbacks.map(mm).join(' / ') + ' mm，180 本书均有承托'
})
function expectClear(box, title) {
  const obstacle = parts.find(p => box.intersectsBox(p.box))
  assert(!obstacle, title + ' 遇到 ' + obstacle?.name)
}
check('餐厅与原共用前厅', () => {
  // Cross both former arms of the T, including the old door and its jambs.
  expectClear(new Box3(v(-7.11,.02,-1.8),v(-5.21,2.4,4.21)), '原 T 墙区')
  expectClear(new Box3(v(-5.56,.02,-2.10),v(-2.02,1.55,-1.03)), '原吧台外侧')
  assert(!parts.some(p => p.group === 'A4 Island' || ['Island','Island batten','Marble','Bar seat','Bar stool'].includes(p.type)), '仍有原中岛或吧凳')
  const table = single('Table').box
  const screen = bounds(ofType('Kitchen frame').filter(p => p.center.x < -2))
  const gap = table.min.z-screen.max.z
  assert(Number.isFinite(gap) && gap >= 1, '餐桌至中厨隔断不足 1 m')
  return '原 T 形隔墙和外吧台区域抽检无遮挡，餐桌距中厨框架 ' + mm(gap) + ' mm'
})
check('儿童卧室与床侧衣柜', () => {
  const wardrobe = single('Child wardrobe')
  for (const p of [single('Child bed'),wardrobe,single('Child side table')]) floorGap(p, floors)
  single('Child mattress')
  for (const name of ['Grand piano','Vintage','Display wall','Keyboard']) expectCount(ofType(name),0,name)
  const front = bounds([...expectCount(ofType('Child wardrobe door'),3,'衣柜移门'), ...ofType('Child sliding track'), ...ofType('Child handle')])
  const size = wardrobe.box.getSize(v())
  assert(size.z >= 2.2-epsilon && size.x >= .69 && size.y >= 2.35, '衣柜尺寸缩小')
  const guard = single('Child bed guard').box
  const gap = front.min.x-guard.max.x
  assert(gap >= .9 && front.min.z < guard.max.z, '床侧移门前净距异常')
  expectClear(new Box3(v(guard.max.x+.001,.025,front.min.z),v(front.min.x-.001,2.1,front.max.z)), '床侧通道')
  return '衣柜宽 ' + mm(size.z) + ' mm，含移门轨道距护板 ' + mm(gap) + ' mm'
})
check('儿童房西窗与书柜', () => {
  const window = pivot('CHILD.VENT')
  const jambs = ofType('Jamb').filter(p => Math.abs(p.center.x-window.x)<.1 && Math.abs(p.center.z-window.z)<1.9 && p.center.y<3.4)
  const opening = bounds(expectCount(jambs,2,'透气窗边框'))
  const width = opening.getSize(v()).z
  assert(Math.abs(width-3.63/2)<epsilon, '西窗洞口应为原宽的一半')
  expectClear(new Box3(v(opening.max.x+.001,.36,opening.min.z+epsilon),v(-12.25,3.16,opening.max.z-epsilon)), '西窗室内侧')
  const panels = expectCount(ofType('Child bookcase'),5,'书柜背板和侧板')
  for (const p of panels) floorGap(p,floors)
  const cap = single('Child bookcase cap')
  const shelves = expectCount(ofType('Child shelf'),14,'五层书架（中格保留双层展示位）')
  const cabinet = bounds([...panels,cap,...shelves])
  assert(Math.abs(cabinet.max.y-2.069)<epsilon && panels.every(p=>Math.abs(p.box.max.y-cap.box.min.y)<epsilon),'加高书柜封顶或支承异常')
  const upper = expectCount(shelves.filter(p=>p.center.y>1.6),3,'新增层板')
  const books = expectCount(ofType('Child book').filter(p=>p.center.y>1.6),16,'上层藏书')
  const storage = single('Child archive box')
  for(const p of [...books,storage])floorGap(p,upper)
  floorGap(single('Child archive lid'),[storage])
  const gap = cabinet.min.z-opening.max.z
  assert(gap>=.19 && cabinet.getSize(v()).z>=2.4 && Math.abs(cabinet.min.x+12.8)<epsilon, '书柜偏离西墙或遮挡窗洞')
  return '西窗洞口 ' + mm(width) + ' mm，书柜高 ' + mm(cabinet.max.y) + ' mm，距窗侧 ' + mm(gap) + ' mm'
})
check('儿童房南窗学习区', () => {
  const desk = single('Child desk'), chair = single('Child chair')
  const [north,south] = expectCount(ofType('Child pedestal'),2,'桌下柜').sort((p,q)=>p.center.z-q.center.z)
  for (const support of [north,south]) {
    floorGap(support,floors)
    assert(Math.abs(support.box.max.y-desk.box.min.y)<epsilon,'桌板与桌下柜未接触')
  }
  assert(chair.box.min.z>north.box.max.z && chair.box.max.z<south.box.min.z && chair.box.max.x<desk.box.min.x, '座椅与桌下空间错位')
  const wall = trace(ofType('Wall'),desk.center,v(0,0,1))
  const glass = trace(ofType('Glazing'),chair.center,v(0,0,1))
  assert(wall && glass, '未找到南墙或座椅旁南窗')
  const gap = wall.part.box.min.z-desk.box.max.z
  const toGlass = glass.part.box.min.z-desk.box.max.z
  assert(gap>=.1 && gap<=.2 && toGlass>0 && toGlass<=.3, '桌面南端距窗异常')
  return '桌端距南墙 ' + mm(gap) + ' mm，沿南北方向距旁窗玻璃 ' + mm(toGlass) + ' mm'
})
const kitchen = type => ofType(type).filter(p => p.group === 'A4 Kitchen')
check('中厨 C 形台面与地柜', () => {
  const counters = expectCount(kitchen('Counter'),3,'台面').sort((p,q)=>p.center.z-q.center.z)
  const [north,west,south] = counters.map(p=>p.box)
  const seams = [north.max.z-west.min.z,west.max.z-south.min.z,north.min.x-west.min.x,south.min.x-west.min.x]
  assert(seams.every(d=>Math.abs(d)<epsilon), '两个转角未对齐或台面相互穿插')
  assert(north.max.x-west.max.x>4.8 && south.max.x-west.max.x>3 && west.getSize(v()).x>.75,'三段未围成 C 形')
  const bases = expectCount(kitchen('Cabinet').filter(p=>p.center.y<1),13,'地柜')
  const kicks = expectCount(kitchen('Toe kick'),3,'踢脚底座')
  for (const foot of kicks) {
    const floor = trace(floors,foot.center,v(0,-1,0))
    assert(floor && Math.abs(floor.distance-foot.box.getSize(v()).y/2)<.002,foot.name+' 未接地')
  }
  for (const [i,slab] of counters.entries()) {
    assert(Math.abs(slab.box.max.y-.986)<epsilon,slab.name+' 台面标高不一致')
    const row = bases.filter(p=>slab.box.containsPoint(p.center.clone().setY(slab.center.y)))
    for (const unit of expectCount(row,[6,3,4][i],slab.name+' 下地柜')) {
      floorGap(unit,kicks)
      const hit = trace([slab],unit.center,v(0,1,0))
      assert(hit && Math.abs(hit.distance-unit.box.getSize(v()).y/2)<.002,unit.name+' 未承托台面')
    }
  }
  const area = counters.reduce((m,p)=>m+p.box.getSize(v()).x*p.box.getSize(v()).z,0)
  return '三段台面投影合计 ' + area.toFixed(3) + ' m²，13 组地柜上下均有接触'
})
check('中厨罐具支承', () => {
  const jars = expectCount(kitchen('Spice jar'),3,'调味罐')
  const pots = expectCount(ofType('Canister'),3,'储物罐')
  const [south] = kitchen('Counter').sort((a,b)=>b.center.z-a.center.z)
  assert(south, '南台面缺失')
  for (const p of jars) floorGap(p,kitchen('Shelf'))
  for (const p of pots) floorGap(p,[south])
  for (const p of expectCount(kitchen('Jar lid'),3,'调味罐盖')) floorGap(p,jars)
  return '调味罐和盖各 3 件贴合，3 只储物罐落在南台面'
})
check('中厨分隔与烟机', () => {
  const one = name => expectCount(ofType(name),1,name)[0].box
  const hob=one('Hob'), hood=one('Extractor')
  assert(hob.min.x>=hood.min.x && hob.max.x<=hood.max.x && hob.min.z>=hood.min.z && hob.max.z<=hood.max.z)
  const vent=one('Outlet sleeve')
  assert(vent.min.z < -6 && vent.intersectsBox(one('Flue')))
  assert(!ofType('Wall').some(p => p.box.intersectsBox(vent)))
  const door=deviceParts('DOOR.11')
  assert(door.length>=5)
  const screen=ofType('Kitchen glass').concat(ofType('Kitchen frame'),ofType('Kitchen lintel'),ofType('Kitchen track'),ofType('Stone core'),door)
  // At a series of eye and counter heights, find the start and end of the opaque + glazed screen.
  for (const h of [.2,.9,1.31,1.75,2.3,2.8,3.3]) {
    const span=screen.map(p=>p.box).filter(b=>b.min.y<h&&b.max.y>h).sort((a,b)=>a.min.x-b.min.x)
    let edge=-5.9
    for (const b of span) {
      assert(b.min.x <= edge+.002,'中厨关闭后横向投影缺口 '+b.min.x+' @ '+h)
      edge=Math.max(edge,b.max.x)
    }
    assert(edge>=1.359)
  }
  return '烟机覆盖灶面、排烟套管贯通预留洞，玻璃隔断关闭时 7 个标高横向投影连续'
})

// The support ends are planar, measured along the local wall normal.
function wallCheck(title, list, count, direction) {
  check(title, () => {
    const walls = ofType('Wall')
    const gaps = expectCount(list, count, title).map(p => {
      const surface = trace(walls, p.center, direction)
      const thickness = Math.abs(p.box.getSize(v()).dot(direction))
      const gap = (surface?.distance ?? Infinity) - thickness / 2
      assert(Math.abs(gap) <= .002 + epsilon, p.name + ' 与墙面相差 ' + mm(gap) + ' mm')
      return gap
    })
    return count + ' 件，最大离墙空隙 ' + mm(Math.max(0, ...gaps)) + ' mm'
  })
}
wallCheck('南墙灯背', ofType('Wall lantern'), 2, v(0,0,-1))
wallCheck('中厨西侧吊柜与壁龛', kitchen('Cabinet').filter(p=>p.center.y>1).concat(kitchen('Niche back')), 3, v(-1,0,0))
wallCheck('折叠凳支架', ofType('Seat hinge'), 4, v(-1,0,0))
wallCheck('主卫镜背', ofType('Mirror').filter(p => p.mat === 'gold' && p.group === 'B4 Spa'), 2, v(-1,0,0))

check('楼梯踏面与净空', () => {
  const steps = expectCount(ofType('Oak tread'), 22, '踏步').sort((a,b) => a.center.y - b.center.y)
  let headroom = Infinity
  for (const [i, p] of steps.entries()) {
    assert(Math.abs(p.box.max.y - (i+1)*3.8/22) < epsilon, p.name + ' 与人物楼梯步高不一致')
    assert(Math.abs(p.center.z - (3.35 - .3*i)) < epsilon, p.name + ' 踏步位置错误')
    for (const x of [4.4,4.96,5.52]) {
      const ceiling = trace(parts, v(x, p.box.max.y + epsilon, p.center.z), v(0,1,0))
      assert(ceiling, p.name + ' 上方缺屋面')
      headroom = Math.min(headroom, ceiling.distance + epsilon)
    }
  }
  assert(headroom >= 2.2, '踏步抽样净空仅 ' + mm(headroom) + ' mm')
  return '66 点，最低净空 ' + mm(headroom) + ' mm'
})
check('梯段两侧防护', () => {
  const barrier = parts.filter(p => ['Stair glass','Baluster'].includes(p.type))
  let maxGap = 0
  // At three heights above the line connecting tread centres, sample at 10 mm.
  for (const side of [-1,1]) for (const h of [.22,.50,.78]) {
    let gap = 0
    for (let i = 0; i <= 630; i++) {
      const origin = v(4.96, (1 + i / 30)*3.8/22 + h, 3.35 - i*.01)
      gap = trace(barrier, origin, v(side,0,0), .98) ? 0 : gap+10
      maxGap = Math.max(maxGap, gap)
    }
  }
  assert(maxGap <= 110, '梯侧连续未遮挡区约 ' + maxGap + ' mm')
  return '两侧各 3 条斜线，最大未遮挡间距约 ' + maxGap + ' mm'
})
check('阳台与连廊栏板', () => {
  const rails = ofType('Balustrade')
  const caps = expectCount(rails.filter(p => p.mat === 'gold'), 8, '栏杆压顶（含主卧低窗）')
  const height = Math.min(...caps.map(p => p.box.max.y - 3.8))
  assert(height >= 1.2 - epsilon, '最低压顶距楼面 ' + mm(height) + ' mm')
  const glass = rails.filter(p => p.mat === 'glass')
  for (const cap of caps) {
    const vertical = cap.box.getSize(v()).x < .1
    const normal = vertical ? v(1,0,0) : v(0,0,1)
    const axis = vertical ? 'z' : 'x'
    let gap = 0
    for (let t = cap.box.min[axis]; t <= cap.box.max[axis]; t += .025) {
      const point = cap.center.clone().addScaledVector(normal,-.15)
      point[axis] = t
      point.y = cap.box.min.y - .08
      gap = trace(glass, point, normal, .3) ? 0 : gap + .025
      assert(gap <= .11, cap.name + ' 压顶下方缺少连续填板')
    }
  }
  return '8 段压顶（含主卧低窗），最低 ' + mm(height) + ' mm'
})

function around(origin, rotation) {
  return new Matrix4().makeTranslation(origin).multiply(rotation)
    .multiply(new Matrix4().makeTranslation(origin.clone().negate()))
}
function openDoor(p) {
  const id = devices[p.id]?.parent || p.id
  if (!id.startsWith('DOOR.')) return p
  let transform
  if (id === 'DOOR.09' || id === 'DOOR.11' || id === 'DOOR.13') {
    const [dx,dz] = slideOffset(id, 1)
    transform = new Matrix4().makeTranslation(dx,0,dz)
  } else {
    transform = around(pivot(id), new Matrix4().makeRotationY(doorSign(id) * Math.PI * .495))
  }
  return { ...p, transform, box: p.box.clone().applyMatrix4(transform) }
}
const opened = parts.map(openDoor)
check('十一扇有底框的门及两处卫生间地面', () => {
  const rails = ofType('Rail')
  const floorLevel = p => p.center.y > 3.8 ? 3.8 : 0
  const sills = ofType('Pivot').map(p => {
    const hit = trace(rails, p.center, v(0,-1,0))
    assert(hit, p.id + ' 下方缺少底框')
    const top = hit.part.box.max.y
    assert(top <= p.box.min.y + epsilon, p.id + ' 门扇侵入底框')
    return top - floorLevel(p)
  })
  const tiles = expectCount(ofType('Tile'), 2, '卫生间地面').map(p => p.box.max.y - floorLevel(p))
  const high = Math.max(...sills)
  const note = `最高底框 ${mm(high)} mm，卫浴地面相对楼层高差 ${tiles.map(mm).join(' / ')} mm`
  assert([...sills,...tiles].every(h => h >= -epsilon && h <= .015+epsilon), note)
  return note
})
check('入户门槛与平台', () => {
  const [landing] = expectCount(ofType('Entry landing'), 1, '门外平台')
  const door = ofType('Pivot').find(p => p.id === 'DOOR.05')
  const threshold = trace(ofType('Rail'), v(landing.center.x,.2,door.center.z), v(0,-1,0))
  assert(threshold, '未找到门槛')
  const high = .2 - threshold.distance
  const step = Math.max(Math.abs(high), Math.abs(high - landing.box.max.y), Math.abs(landing.box.max.y))
  const leaves = opened.filter(p => ['DOOR.05','DOOR.06'].includes(devices[p.id]?.parent || p.id))
  const depth = Math.min(...leaves.map(p => p.box.min.z)) - landing.box.min.z
  const note = `最大高差 ${mm(step)} mm，门全开时平台最小余深约 ${mm(depth)} mm`
  assert(step <= .015 + epsilon && depth >= 1.5 - epsilon, note)
  return note
})
check('入户坡道与双侧扶手', () => {
  const [slope] = expectCount(ofType('Sloped walk'), 1, '入户坡道')
  const [top] = expectCount(ofType('Entry landing'), 1, '门外平台')
  const [end] = expectCount(ofType('End landing'), 1, '坡底平台')
  const ratio = slope.box.getSize(v()).z / (top.box.max.y - end.box.max.y)
  assert(ratio >= 12 && Math.abs(top.box.min.z - slope.box.max.z) < .002 && Math.abs(end.box.max.z - slope.box.min.z) < .002, '坡段未接平台或过陡')
  const rails = parts.filter(p => p.group === slope.group && p.type === 'Stem')
  for (const side of [-1,1]) for (let i = 1; i < 20; i++) {
    const z = slope.box.min.z + slope.box.getSize(v()).z * i/20
    const floor = trace([slope], v(slope.center.x,1,z), v(0,-1,0))
    assert(floor, '坡道表面缺失')
    const rail = trace(rails, v(slope.center.x,1-floor.distance+.89,z), v(side,0,0), 1.25)
    assert(rail, '坡道在 Z = ' + z.toFixed(3) + ' m 缺扶手或扶手标高异常')
  }
  for (const side of [-1,1]) for (const t of [.25,.5,.75]) {
    const z = top.box.min.z + top.box.getSize(v()).z * t
    assert(trace(rails, v(top.center.x, top.box.max.y+.89, z), v(side,0,0), 1.25), '平台两侧缺扶手')
  }
  return '坡比 1∶' + ratio.toFixed(2) + '，两侧各 22 个扶手采样点（含平台）'
})
check('瑜伽垫与洗衣机', () => {
  const [machine] = expectCount(ofType('Laundry'), 1, '洗衣机')
  const mats = expectCount(ofType('Yoga mat'), 2, '瑜伽垫')
  const gap = Math.min(...mats.map(p => machine.box.min.z - p.box.max.z))
  assert(gap >= 0, '洗衣机与瑜伽垫南北向包围盒重叠 ' + mm(-gap) + ' mm')
  return '南北向最小净距 ' + mm(gap) + ' mm'
})
check('泳池标高与下水台阶', () => {
  const [water] = expectCount(ofType('Water'), 1, '水面')
  const [bottom] = expectCount(ofType('Pool floor'), 1, '池底')
  const depth = water.box.max.y - bottom.box.max.y
  assert(Math.abs(depth-1.2) <= epsilon, '水面到平底 ' + mm(depth) + ' mm')
  // A cosmetic lowered pool bottom alone is insufficient if terrain still
  // fills the tank. Check that the first surface under the water is the floor.
  const solids = parts.filter(p => p !== water)
  for (const x of [-5,0,7]) for (const dz of [-2,0,2]) {
    const ray = v(x,water.box.max.y,water.center.z+dz)
    const surface = trace(solids,ray,v(0,-1,0))
    assert(surface?.part === bottom, '下方检测到 ' + surface?.part.name + '，请复核池底与地形')
  }
  const steps = expectCount(ofType('Immersed step'), 6, '下水台阶').sort((a,b) => a.center.x-b.center.x)
  let previous = water.box.max.y
  for (const p of steps) {
    assert(p.box.max.y < previous && Math.abs(p.box.min.y-bottom.box.max.y) <= epsilon, p.name + ' 下水台阶位置异常')
    previous = p.box.max.y
  }
  return '平底区 9 点均无遮挡，水面至池底 ' + mm(depth) + ' mm，6 级台阶'
})
check('厨房外开窗与雨水设备', () => {
  const rain = deviceParts('GREEN.RAIN')
  assert(rain.some(p => p.type === 'Cistern'), '缺少雨水罐')
  // Conservative continuous sweep. Enclose each 1% arc with its endpoints
  // plus the sagitta bound r * angle² / 8 in all directions.
  let gap = Infinity
  for (const id of ['COMFORT.WINDOW.L','COMFORT.WINDOW.R']) {
    const hinge = pivot(id)
    const window = deviceParts(id)
    assert(window.some(p => p.type === 'Glazing') && window.some(p => p.type === 'Stile'), id + ' 窗扇不完整')
    for (const p of window) {
      const radius = p.center.distanceTo(hinge) + p.box.getSize(v()).length()/2
      let previous = p.box
      for (let i = 1; i <= 100; i++) {
        const turn = around(hinge, new Matrix4().makeRotationX(i * maxWindowAngle / 100))
        const current = p.box.clone().applyMatrix4(turn)
        const hull = previous.clone().union(current).expandByScalar(radius * (maxWindowAngle/100)**2 / 8)
        for (const q of rain) {
          const d = Math.hypot(...['x','y','z'].map(k => Math.max(0, hull.min[k]-q.box.max[k], q.box.min[k]-hull.max[k])))
          gap = Math.min(gap,d)
          assert(d > 0, `${p.name} 与 ${q.name} 在 ${i-1}%–${i}% 行程包围盒相交，需进一步检查`)
        }
        previous = current
      }
    }
  }
  return '两扇窗全程包围盒最小间距 ' + mm(gap) + ' mm'
})

// P05 repeat survey. Fixed target grids match the reference report. Eye
// locations follow the centres of the current dining chairs. Cast to the
// first triangle, excluding clear glass, ignoring head orientation and runtime props.
const grid = (xs, norths, height) => xs.flatMap(x => norths.map(y => v(x,height,-y)))
const beds = ['Mattress','Runner','Duvet','Pillow','Accent']
const guest = grid([-11.6,-11.05,-10.5],[.60,1.37,2.14],.65)
const suite = grid([10.5,11.05,11.6],[-3.4,-2.73,-2.06],4.45)
const toilet = grid([-6.855,-6.755,-6.655],[5.1,5.26,5.42],.44)
const chairs = ofType('Saddle').map(p => p.center.clone().setY(1.2))
const childBed = grid([-11.75,-11.28,-10.81],[-1.88,-2.32,-2.76],.55)
const childCovers = ['Child quilt','Child pillow','Child fold','Child throw']
const seated = points => points.map(p => p.clone().setY(1.15))
const surveys = [
  ['餐椅→客床', chairs, guest, beds],
  ['餐椅→儿童床', chairs, childBed, childCovers],
  ['儿童床→客卫', seated(childBed), toilet, ['WC','Seat lid']],
  ['客床→儿童床', seated(guest), childBed, childCovers],
  ['餐厅西侧→客卫', grid([-5.4],[1.6,1.2,.8,.4,0,-.4,-.8],1.55), toilet, ['WC','Seat lid']],
  ['餐椅→客卫', chairs, toilet, ['WC','Seat lid']],
  ['门厅→客床', grid([2.85],[5.4],1.55), guest, beds],
  ['连廊→主床', grid([4.9,5.7],[3.7,4.25,4.8],5.35), suite, beds]
]
console.log('P05 静态视线抽检，每处 9 个目标点。餐椅中心眼高 1.20 m，站姿眼高 1.55 m。双面遮挡，不含人物和网页附加软装。')
for (const [label, eyes, targets, types] of surveys) {
  check(label, () => {
    assert(eyes.length > 0, label + ' 缺少眼点')
    // First establish that the target still exists at every sample. Otherwise
    // a deleted or relocated bed could falsely appear to be well screened.
    const objects = parts.filter(p => types.includes(p.type))
    for (const sample of targets) {
      const above = sample.clone().add(v(0,.5,0))
      assert(trace(objects, above, v(0,-1,0), .51), label + ' 目标网格有变，请重设采样位置')
    }
    const [closed, open] = [parts, opened].map(all => all.filter(p=>p.mat!=='glass')).map(objects => eyes.map(origin => {
      return targets.filter(target => {
        const dir = target.clone().sub(origin)
        const far = dir.length()
        const first = trace(objects, origin, dir.normalize(), far)
        return first && types.includes(first.part.type)
      }).length
    }))
    const total = eyes.length * targets.length
    const n = open.reduce((a,b) => a+b,0)
    assert(!closed.some(Boolean), label + ' 关门仍可见')
    const note = `关门 0/${total}，全开 ${n}/${total} 条，${open.filter(Boolean).length}/${eyes.length} 个眼点可见，依次命中 [${open}]`
    assert(n === 0, note)
    return note
  })
}
// Design review: unlike the corridor test, look across the void from the
// south garden at a seated person. Compare the current glazing with a local screen.
// Report the baseline without requiring that exposed sightlines stay exposed.
for(const [name,eyes] of [
  ['空中花园',grid([-6.62],[-2.60,-3.20],5.35)],
  ['家庭书房',grid([-6.62],[1.11,-.53],5.35)],
  ['花园座椅',grid([-9.51],[-4.004,-5.956],4.95)]
])check(name+'→主卧坐姿（分区遮蔽）', () => {
  const opaque = parts.filter(p=>p.mat!=='glass')
  const west = ofType('Glazing').filter(p=>Math.abs(p.center.x-6)<.01 && p.center.z>0)
  expectCount(west,2,'主卧朝中庭的玻璃')
  function visible(objects) {
    let count = 0
    for (const eye of eyes) for (const target of suite) {
      const dir = target.clone().setY(3.8+1.15).sub(eye)
      const distance = dir.length()
      if (!trace(objects,eye,dir.normalize(),distance)) count++
    }
    return count
  }
  const total = eyes.length*suite.length
  const clear = visible(opaque), screened = visible([...opaque,...west])
  assert(screened===0, '单独遮蔽中庭窗仍有直视路径')
  return '外窗透明时无遮挡 ' + clear + '/' + total + '，两片中庭窗遮蔽后 ' + screened + '/' + total
})
if (failures.length) {
  console.error(`几何复核未通过，共 ${failures.length} 项，详见上方标记。`)
  process.exitCode = 1
} else {
  console.log('几何回归通过。以上为指定构件和位置的模型检查，工程性能仍须另行验证。')
}
