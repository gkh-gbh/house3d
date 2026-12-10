import './styles.css';
import * as THREE from 'three';

import { Engine } from './core/Engine';
import { PerfMeter } from './core/Perf';
import { CameraRig } from './core/CameraRig';
import { Section } from './core/Section';
import { Picker } from './core/Picker';
import { ModuleHost } from './core/ModuleHost';
import { bus } from './core/EventBus';
import { setupEnvironment } from './core/Environment';
import { loadManifest, loadSceneFromManifest, computeBounds } from './core/Assets';
import { applyQuality } from './core/Renderer';

import { buildPlaceholderHouse } from './scene/PlaceholderHouse';
import { createSafetyModule } from './interactions/safety';
import { createComfortModule } from './interactions/comfort';
import { createGreenModule } from './interactions/green';
import { createSmartModule } from './interactions/smart';
import { createHud, setLoading } from './ui/Hud';

import type { PresetView, QualityLevel, SceneManifest } from './core/types';

/* ============================================================
 * 应用入口：把所有模块组装起来
 *
 * 这个文件应该保持"薄"——只做装配，不写业务。
 * 任何人往这里塞业务逻辑，都会让 12/16 的联调变成灾难。
 * ============================================================ */

/** manifest 缺省时的预设视点（占位场景坐标，换真实资产后由 manifest 覆盖） */
const DEFAULT_PRESETS: PresetView[] = [
  { name: 'overview', pos: [17, 11, 19], target: [0, 1.2, 0] },
  { name: 'living', pos: [0, 1.75, -0.5], target: [-5.4, 1.25, -2.75] },
  { name: 'bedroom1', pos: [1.3, 1.6, 1.1], target: [4.8, 1.0, 3.4] },
  { name: 'bedroom2', pos: [1.3, 1.6, -1.1], target: [4.8, 1.0, -3.4] },
  { name: 'roof', pos: [12, 13.5, 13], target: [0, 3.0, 0] },
  { name: 'cutaway', pos: [6, 15, -12], target: [-1, 0, 0] },
];

const FALLBACK_MANIFEST: SceneManifest = {
  version: '0.1.0',
  unit: 'meter',
  up: 'Y',
  models: [],
  presets: DEFAULT_PRESETS,
};

async function bootstrap(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#view');
  if (!canvas) throw new Error('找不到 #view 画布');

  const initialQuality: QualityLevel =
    new URLSearchParams(location.search).get('quality') === 'low' ? 'low' : 'high';

  setLoading(true, '初始化渲染器…');
  const engine = new Engine(canvas);
  if (initialQuality === 'low') applyQuality(engine.renderer, 'low');

  const perf = new PerfMeter();

  /* ---------- 1. 读资产清单 ---------- */
  setLoading(true, '读取资产清单…');
  const manifest = await loadManifest();

  /* ---------- 2. 环境光照（HDRI 或程序化兜底）---------- */
  setLoading(true, '构建环境光照…');
  const env = await setupEnvironment(engine.renderer, engine.scene, manifest?.env?.hdri);

  /* ---------- 3. 场景：优先真实资产，失败回退占位 ---------- */
  setLoading(true, '加载三维场景…');
  let root: THREE.Group;
  let updateAnimations: ((dt: number) => void) | undefined;
  let activeManifest = FALLBACK_MANIFEST;
  try {
    if (!manifest) throw new Error('public/assets/manifest.json 不存在或格式错误');
    ({ root, updateAnimations } = await loadSceneFromManifest(manifest, engine.renderer));
    if (root.getObjectByName('SEC_Floor')) {
      activeManifest = manifest;
    } else {
      const fallback = buildPlaceholderHouse();
      fallback.add(root);
      root = fallback;
    }
  } catch (err) {
    console.warn('[main] 外部资产不可用，回退到程序化占位场景：', (err as Error).message);
    root = buildPlaceholderHouse();
  }
  const usedFallback = activeManifest === FALLBACK_MANIFEST;
  const presets = activeManifest.presets?.length ? activeManifest.presets : DEFAULT_PRESETS;
  engine.scene.add(root);

  /* ---------- 4. 用包围盒拟合阴影相机 ---------- */
  // 注意用 computeBounds 而不是 Box3.setFromObject：
  // 后者会把 90m 的地面和树也算进去，导致阴影贴图像素密度差 7 倍。
  const bounds = computeBounds(root);
  env.fitTo(bounds);

  /* ---------- 5. 相机 / 剖面 / 拾取 ---------- */
  const rig = new CameraRig(engine.camera, canvas, presets, engine.scene);
  const section = new Section();
  section.bind(root);
  const picker = new Picker(engine.renderer, engine.camera, engine.scene);

  /* ---------- 6. 交互模块宿主（岗位 3/4 的挂载点）---------- */
  const host = new ModuleHost({
    scene: engine.scene,
    camera: engine.camera,
    renderer: engine.renderer,
    setSection: (level) => section.setLevel(level),
    flyTo: (name) => bus.emit('camera:preset', { name }),
  });
  await host.register(createSafetyModule());
  await host.register(createComfortModule());
  await host.register(createGreenModule());
  await host.register(createSmartModule());

  /* ---------- 7. UI ---------- */
  const hud = createHud(
    {
      onPreset: (name) => rig.flyTo(name),
      onSection: (level) => section.setLevel(level),
      onFpv: (on) => {
        rig.setFpv(on);
        hud.setFpvActive(rig.isFpv);
      },
      onMode: (mode) => {
        bus.emit('mode:set', { mode });
        hud.setModeActive(mode);
      },
      onSunElevation: (deg) => env.setSunElevation(deg),
      onSunDrag: (active) => (active ? env.beginInteraction() : env.endInteraction()),
      onQuality: (quality) => {
        applyQuality(engine.renderer, quality);
        engine.resize();
      },
    },
    { fallback: usedFallback },
  );

  hud.setSectionActive(section.currentLevel);
  hud.setModeActive('home');

  // 外部通过事件总线也能控制（岗位 5 的 Vue 面板走这条路）
  bus.on('camera:preset', ({ name }) => rig.flyTo(name));
  bus.on('section:set', ({ level }) => hud.setSectionActive(level));

  /* ---------- 8. 主循环 ---------- */
  let lastFpv = false;
  engine.onUpdate((dt, elapsed) => {
    rig.update(dt);
    updateAnimations?.(dt);
    host.tick(dt, elapsed);
    perf.update(engine.renderer);

    // Esc 退出第一人称时同步按钮状态
    if (rig.isFpv !== lastFpv) {
      lastFpv = rig.isFpv;
      hud.setFpvActive(lastFpv);
    }
  });

  /* ---------- 9. 启动 ---------- */
  rig.flyTo(presets[0].name, 1);
  engine.start();

  setLoading(false);
  bus.emit('scene:ready', { manifest: activeManifest });

  // 方便在控制台调试（生产环境建议删掉）
  Object.assign(window as unknown as Record<string, unknown>, {
    __scene: engine.scene,
    __engine: engine,
    __section: section,
    __rig: rig,
    __picker: picker,
  });

  console.info(
    `[main] 场景就绪｜来源：${usedFallback ? '程序化占位' : 'manifest 资产'}｜` +
      `预设视点 ${presets.length} 个｜draw calls 见右上角 HUD`,
  );
}

bootstrap().catch((err) => {
  console.error('[main] 启动失败', err);
  setLoading(true, `启动失败：${(err as Error).message}`);
});
