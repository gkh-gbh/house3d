// 无浏览器自检 / 回归测试
// 运行：node scripts/smoke.mjs
//
// 覆盖五组：
//   1. 占位场景构建（节点命名、包围盒、可拾取数量）
//   2. 高亮隔离（共用材质不能串色）
//   3. 太阳光照曲线（低角度阴影可见 + IBL 联动）
//   4. 事件路由（section:request / interaction:trigger / mode:set）
//   5. 阴影覆盖范围与参观模式碰撞
//
// 依赖 Node 22+（原生剥离 TS 类型）。

import * as THREE from 'three';
import * as nodeModule from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/* ---------- 解析钩子：无扩展名相对导入 → .ts ---------- */
const HAS_EXT = /\.[cm]?[jt]s$/i;
let hooksReady = false;

if (typeof nodeModule.registerHooks === 'function') {
  try {
    nodeModule.registerHooks({
      resolve(specifier, context, nextResolve) {
        try {
          return nextResolve(specifier, context);
        } catch (err) {
          if (specifier.startsWith('.') && !HAS_EXT.test(specifier)) {
            for (const ext of ['.ts', '.mjs', '.js']) {
              const url = new URL(specifier + ext, context.parentURL);
              if (existsSync(fileURLToPath(url))) {
                return { url: url.href, shortCircuit: true };
              }
            }
          }
          throw err;
        }
      },
    });
    hooksReady = true;
  } catch (err) {
    console.warn('[smoke] 注册解析钩子失败，将跳过事件路由测试：', err.message);
  }
}

const { buildPlaceholderHouse } = await import('../src/scene/PlaceholderHouse.ts');
const { computeBounds, computeCasterRadius } = await import('../src/core/Bounds.ts');
const { applyHighlight, clearHighlightState } = await import('../src/core/highlight.ts');
const { computeSunLighting } = await import('../src/core/SunLighting.ts');
const { collectWallBoxes, moveCircleWithWalls, resolveCircleVsBoxes } =
  await import('../src/core/collision.ts');

let failures = 0;
let checks = 0;

function check(name, cond, detail = '') {
  checks += 1;
  if (cond) {
    console.log(`  ✅ ${name}`);
  } else {
    failures += 1;
    console.error(`  ❌ ${name}${detail ? `  — ${detail}` : ''}`);
  }
}

/* ============================================================
 * 1. 占位场景
 * ============================================================ */
console.log('\n[1/5] 占位场景构建');

const root = buildPlaceholderHouse();
const box = new THREE.Box3().setFromObject(root);
const focus = computeBounds(root);

let meshes = 0;
let lights = 0;
const pickable = [];
root.traverse((o) => {
  if (o.isMesh) meshes++;
  if (o.isLight) lights++;
  if (o.userData?.pickable) pickable.push(o.name || o.type);
});

check('网格数量 ≥ 30', meshes >= 30, `实际 ${meshes}`);
check('灯光数量 == 2', lights === 2, `实际 ${lights}`);
check('可拾取对象 ≥ 8', pickable.length >= 8, `实际 ${pickable.length}`);

for (const n of [
  'SEC_Roof',
  'SEC_Wall_South',
  'SEC_Wall_Exterior',
  'SEC_Wall_Interior',
  'SM_Sofa',
]) {
  check(`节点存在：${n}`, !!root.getObjectByName(n));
}
check('占位场景不创建代替真人角色的几何模型', !root.getObjectByName('SK_Resident_Male'));

const overallSize = new THREE.Vector3();
box.getSize(overallSize);
const focusSize = new THREE.Vector3();
focus.getSize(focusSize);
console.log(
  `  整体 ${overallSize.toArray().map((v) => +v.toFixed(2))} ｜ 关注区 ${focusSize
    .toArray()
    .map((v) => +v.toFixed(2))}`,
);
check(
  '关注区包围盒排除了地面（12~20m 量级）',
  focusSize.x > 10 && focusSize.x < 20 && focusSize.y > 3 && focusSize.y < 8,
);

/* ============================================================
 * 2. 高亮隔离
 * ============================================================ */
console.log('\n[2/5] 拾取高亮：材质写时复制');

{
  const shared = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), shared);
  const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), shared);

  const state = applyHighlight(a);
  check('被点中的网格换成了克隆材质', a.material !== shared);
  check('共用同一材质的其他网格不受影响', b.material === shared);
  check('共享材质本身未被改动', shared.emissive.getHex() === 0x000000);
  check('克隆材质带高亮色', a.material.emissive.getHex() === 0x3b82f6);

  clearHighlightState(state);
  check('还原后材质引用恢复', a.material === shared);
  check('克隆体已 dispose（列表清空）', state.clones.length === 0);
}

{
  const m1 = new THREE.MeshStandardMaterial();
  const m2 = new THREE.MeshStandardMaterial();
  const multi = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [m1, m2]);

  const state = applyHighlight(multi);
  check(
    '多材质网格逐个克隆',
    Array.isArray(multi.material) &&
      multi.material.length === 2 &&
      multi.material[0] !== m1 &&
      multi.material[1] !== m2,
  );
  clearHighlightState(state);
  check(
    '多材质还原正确',
    Array.isArray(multi.material) && multi.material[0] === m1 && multi.material[1] === m2,
  );
}

{
  const basic = new THREE.MeshBasicMaterial();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), basic);
  check(
    '无 emissive 通道的材质：返回 null 且不改动',
    applyHighlight(mesh) === null && mesh.material === basic,
  );
}

/* ============================================================
 * 3. 太阳光照曲线
 * ============================================================ */
console.log('\n[3/5] 太阳高度角 → 光照强度');

{
  const low = computeSunLighting(5);
  const mid = computeSunLighting(30);
  const high = computeSunLighting(85);

  console.log(
    `  5° → sun ${low.intensity.toFixed(2)} / ibl ${low.environmentIntensity.toFixed(2)} ｜ ` +
      `30° → ${mid.intensity.toFixed(2)} ｜ 85° → ${high.intensity.toFixed(2)}`,
  );

  check('低角度（5°）强度 ≥ 1.0（旧曲线仅 0.69，长阴影几乎不可见）', low.intensity >= 1.0);
  check('强度随高度角单调不减', low.intensity <= mid.intensity && mid.intensity <= high.intensity);
  check('环境光随高度角升高（低角度时压暗，保住阴影对比）', high.hemiIntensity > low.hemiIntensity);
  check(
    'IBL 强度随高度角升高（低角度 ≤0.6，避免把阴影填平）',
    low.environmentIntensity <= 0.6 && high.environmentIntensity > low.environmentIntensity,
  );
  check('IBL 强度上限不超过 1.0', high.environmentIntensity <= 1.0);
  check('色温系数落在 [0,1]', low.warmth >= 0 && high.warmth <= 1);
  check(
    '角度钳制：0° 与 2° 等价',
    Math.abs(computeSunLighting(0).intensity - computeSunLighting(2).intensity) < 1e-9,
  );
  check(
    '角度钳制：90° 与 88° 等价',
    Math.abs(computeSunLighting(90).intensity - computeSunLighting(88).intensity) < 1e-9,
  );
}

/* ============================================================
 * 4. 事件路由
 * ============================================================ */
console.log('\n[4/5] EventBus 反向控制事件路由');

if (!hooksReady) {
  console.warn('  ⚠️ 当前 Node 不支持 module.registerHooks（需 22.15+），跳过本组');
} else {
  try {
    const { bus } = await import('../src/core/EventBus.ts');
    const { ModuleHost } = await import('../src/core/ModuleHost.ts');
    const { Section } = await import('../src/core/Section.ts');

    {
      const section = new Section();
      section.bind(root);
      const roof = root.getObjectByName('SEC_Roof');
      const southWall = root.getObjectByName('SEC_Wall_South');
      let applied = null;
      const onApplied = ({ level }) => {
        applied = { level, roof: roof.visible, wall: southWall.visible };
      };
      bus.on('section:set', onApplied);
      for (const [level, roofVisible, wallVisible] of [
        ['no-wall', true, false],
        ['no-roof-no-wall', false, false],
        ['no-roof', false, true],
        ['full', true, true],
      ]) {
        bus.emit('section:request', { level });
        check(`剖面 ${level} 在回执前立即更新构件显隐`,
          applied?.level === level && applied.roof === roofVisible && applied.wall === wallVisible);
      }
      bus.off('section:set', onApplied);
      section.dispose();
    }

    const log = [];
    const host = new ModuleHost({
      scene: new THREE.Scene(),
      camera: new THREE.PerspectiveCamera(),
      renderer: /** @type {any} */ ({}),
      setSection: () => {},
      flyTo: () => {},
    });

    await host.register({
      id: 'safety',
      init() {},
      onMode(mode) {
        log.push(`mode:${mode}`);
      },
      onAction(action, data) {
        log.push(`action:${action}:${JSON.stringify(data)}`);
      },
      dispose() {},
    });

    bus.emit('mode:set', { mode: 'movie' });
    bus.emit('interaction:trigger', { module: 'safety', action: 'smoke', data: { v: 1 } });

    check('mode:set → 模块 onMode', log.includes('mode:movie'));
    check(
      'interaction:trigger → 模块 onAction（含 data）',
      log.includes('action:smoke:{"v":1}'),
      log.join(' | '),
    );
    check('trigger 未知模块返回 false（不抛异常）', host.trigger('nobody', 'x') === false);
    check('trigger 已注册模块返回 true', host.trigger('safety', 'again') === true);
    host.dispose();

    // 其余事件至少不能因为类型/名字错误而抛异常（注册表由 build 时的 tsc 保证）
    const noopEvents = [
      ['camera:preset', { name: 'overview' }],
      ['fpv:set', { enabled: false }],
      ['camera:mode', { mode: 'visit' }],
      ['view:interior-walls', { hidden: false }],
      ['env:sun-elevation', { deg: 45 }],
      ['env:interaction', { active: false }],
      ['quality:set', { quality: 'low' }],
      ['ui:panel', { tab: 'safety', open: true }],
    ];
    let emitOk = true;
    for (const [name, payload] of noopEvents) {
      try {
        bus.emit(name, payload);
      } catch (err) {
        emitOk = false;
        console.error(`  事件 ${name} 抛出异常：`, err);
      }
    }
    check('全部新事件可安全 emit', emitOk);
  } catch (err) {
    failures += 1;
    console.error('  ❌ 事件路由测试未能运行：', err.message);
  }
}

/* ============================================================
 * 5. 阴影覆盖范围 + 参观模式碰撞
 * ============================================================ */
console.log('\n[5/5] 阴影覆盖范围与参观模式碰撞');

{
  const center = focus.getCenter(new THREE.Vector3());
  const casterRadius = computeCasterRadius(root, center);
  const houseRadius = Math.max(4, focus.getBoundingSphere(new THREE.Sphere()).radius);

  console.log(
    `  房子半径 ${houseRadius.toFixed(2)}m ｜ 投影物半径 ${casterRadius.toFixed(2)}m`,
  );

  check(
    '投影物半径明显大于房子半径（说明树被计入，阴影范围必须扩大）',
    casterRadius > houseRadius * 2,
    `${casterRadius.toFixed(2)} vs ${houseRadius.toFixed(2)}`,
  );
  check('投影物半径 < 30m（不至于把阴影图摊薄）', casterRadius < 30);

  // 阴影覆盖范围公式：max(房子×1.35, 投影物×1.05)，上限 房子×4
  const extent = Math.min(Math.max(houseRadius * 1.35, casterRadius * 1.05), houseRadius * 4);
  const texel = ((2 * extent) / 2048) * 100;
  console.log(`  阴影覆盖 ±${extent.toFixed(2)}m ｜ texel ≈ ${texel.toFixed(2)}cm`);
  check('覆盖范围 ≥ 投影物半径（不会出现半截影子）', extent >= casterRadius, `${extent.toFixed(2)}`);
  check('texel 仍 ≤ 3cm（主体阴影不至于糊）', texel <= 3);

  /* ---- 碰撞 ---- */
  const wall = new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 3, 1));

  const inside = { x: 0, z: 0 };
  const hits = resolveCircleVsBoxes(inside, 0.3, 1.65, [wall]);
  check('圆心在墙体内部时会被推出', hits > 0);
  const outsideAfterPush =
    inside.x <= -1.3 + 1e-6 ||
    inside.x >= 1.3 - 1e-6 ||
    inside.z <= -1.3 + 1e-6 ||
    inside.z >= 1.3 - 1e-6;
  check('推出后位于墙体表面之外', outsideAfterPush, `(${inside.x.toFixed(2)}, ${inside.z.toFixed(2)})`);

  const far = { x: 10, z: 10 };
  const farHits = resolveCircleVsBoxes(far, 0.3, 1.65, [wall]);
  check('远离墙体时不被推动', farHits === 0 && far.x === 10 && far.z === 10);

  const edge = { x: 1.1, z: 0 };
  resolveCircleVsBoxes(edge, 0.3, 1.65, [wall]);
  check('贴近墙面时被推到半径之外', edge.x >= 1.3 - 1e-6, `x=${edge.x.toFixed(2)}`);

  const airborne = { x: 0, z: 0 };
  const airHits = resolveCircleVsBoxes(airborne, 0.3, 5, [wall]);
  check('高度不重叠的盒子不参与碰撞', airHits === 0);

  const outdoor = { x: 30, z: 30 };
  resolveCircleVsBoxes(outdoor, 0.3, 1.65, [wall]);
  check('墙体只在附近生效，远处位置不受影响', outdoor.x === 30 && outdoor.z === 30);

  const south = root.getObjectByName('SEC_Wall_South');
  const walls = collectWallBoxes(root);
  const entry = { x: 0, z: -6 };
  moveCircleWithWalls(entry, 0, 2, 0.3, 1.6, walls);
  check('占位建筑的入户门洞可通过', entry.z > -4.1);
  for (const z of [-0.54, 0.54]) {
    const bedroom = { x: -1, z };
    moveCircleWithWalls(bedroom, 2.5, 0, 0.3, 1.6, walls);
    check(`占位建筑的卧室门洞 z=${z} 可通过`, bedroom.x > 1.4);
  }
  const againstWall = { x: 2, z: -6 };
  moveCircleWithWalls(againstWall, 0, 2, 0.3, 1.6, walls);
  check('实体南墙阻止低帧率下的穿墙', againstWall.z < -5.35);
  south.visible = false;
  moveCircleWithWalls(againstWall, 0, 2, 0.3, 1.6, walls);
  check('隐藏南墙时同组碰撞停用', againstWall.z > -4);
  south.visible = true;

  const shell = new THREE.Group();
  const visualWall = new THREE.Mesh(new THREE.BoxGeometry(10, 3, 0.2));
  visualWall.name = 'SM_Wall_South';
  visualWall.position.y = 1.5;
  shell.add(visualWall);
  for (const x of [-2.75, 2.75]) {
    const proxy = new THREE.Object3D();
    proxy.name = 'COL_EntryJamb';
    proxy.position.set(x, 1.5, 0);
    proxy.userData.halfExtents = [2.25, 1.5, 0.1];
    proxy.visible = false;
    shell.add(proxy);
  }
  const proxyBoxes = collectWallBoxes(shell);
  const throughDoor = { x: 0, z: -1 };
  const throughJamb = { x: 1, z: -1 };
  moveCircleWithWalls(throughDoor, 0, 2, 0.3, 1.6, proxyBoxes);
  moveCircleWithWalls(throughJamb, 0, 2, 0.3, 1.6, proxyBoxes);
  check('空物体 COLLIDER 使用 halfExtents，门洞不被墙面的大包围盒封死',
    proxyBoxes.length === 2 && throughDoor.z > 0.9 && throughJamb.z < -0.39);
}

/* ============================================================
 * 汇总
 * ============================================================ */
console.log(`\n共 ${checks} 项检查，失败 ${failures} 项`);
if (failures > 0) {
  console.error('❌ 自检未通过');
  process.exit(1);
}
console.log('✅ 全部通过');
