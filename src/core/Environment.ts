import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { bus } from './EventBus';
import { computeSunLighting, colorForWarmth } from './SunLighting';
import { computeCasterRadius } from './Bounds';
import { bindScene } from './SceneRef';
import type { QualityLevel } from './types';

/* ============================================================
 * 环境光照与阴影
 *
 * 术语：
 *   HDRI（High Dynamic Range Image）= 360° 全景图，每个像素带真实亮度。
 *   IBL（Image Based Lighting，基于图像的光照）= 用全景图当光源。
 *   PMREM = Prefiltered Mipmapped Radiance Environment Map，
 *          把全景图预过滤成 mipmap 链：第 k 级 mip 对应粗糙度 k 的模糊程度，
 *          着色器按材质 roughness 采样对应 mip，就能做到
 *          “光滑表面清晰反射、粗糙表面模糊反射”。
 *          直接拿原图当环境光只能得到镜面反射，粗糙材质会很难看。
 * ============================================================ */

/** 稳态阴影贴图分辨率 */
const SHADOW_MAP_HIGH = 2048;
/** 拖动太阳时的降级分辨率：成本约为 2048² 的 1/4，但阴影仍然每帧更新 */
const SHADOW_MAP_INTERACTIVE = 1024;

export interface EnvironmentHandle {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  /** 天空里的太阳示意圆盘（可单独隐藏，例如接入自带太阳的 HDRI 时） */
  sunDisk: THREE.Sprite;
  /** 太阳高度角（度）。0=地平线，90=天顶 */
  setSunElevation(deg: number): void;
  /** 拖动太阳参数开始：阴影降到 1024² 但继续每帧更新（跟手） */
  beginInteraction(): void;
  /** 拖动结束：恢复 2048² 并强制重算一次 */
  endInteraction(): void;
  /** 用场景包围盒拟合阴影相机（决定阴影清晰度与覆盖范围） */
  fitTo(box: THREE.Box3): void;
  /** 注销总线订阅（HMR / 重建场景时用） */
  dispose(): void;
}

/** 天空渐变色贴图（没有 HDRI 文件时的兜底背景） */
function makeSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#3d6fa8');
  g.addColorStop(0.45, '#9dc6e8');
  g.addColorStop(1.0, '#eef3f6');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 太阳示意圆盘贴图：中心纯白、向外渐隐到透明。
 * 它只是"视觉指示"，不参与照明——照明由 DirectionalLight 负责。
 */
function makeSunDiskTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,250,235,0.95)');
  g.addColorStop(0.42, 'rgba(255,222,170,0.35)');
  g.addColorStop(1.0, 'rgba(255,200,140,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export async function setupEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  hdriUrl?: string,
): Promise<EnvironmentHandle> {
  bindScene(scene);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  let envMap: THREE.Texture | null = null;

  if (hdriUrl) {
    try {
      const hdr = await new RGBELoader().loadAsync(hdriUrl);
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      // 背景用原图（保持天空锐利），环境光用预过滤版本
      scene.background = hdr;
      envMap = pmrem.fromEquirectangular(hdr).texture;
      console.info('[Environment] 已加载 HDRI:', hdriUrl);
    } catch (err) {
      console.warn('[Environment] HDRI 加载失败，改用程序化环境', err);
    }
  }

  if (!envMap) {
    // RoomEnvironment 是 three 自带的程序化“摄影棚”，无需任何外部文件，
    // 对 PBR 材质的表现力足够撑起课程演示。
    const roomEnv = new RoomEnvironment();
    envMap = pmrem.fromScene(roomEnv, 0.04).texture;
    scene.background = makeSkyTexture();
    roomEnv.dispose?.();
  }

  scene.environment = envMap;
  pmrem.dispose();

  // 与 main.ts 的 ?quality=low 对齐：main.ts 不在岗位 1 的可改范围，
  // 所以"低画质"拆成两半落地 —— 像素比由 applyQuality 负责，
  // 阴影分辨率由这里负责。
  const startLow = new URLSearchParams(location.search).get('quality') === 'low';
  const startMapSize = startLow ? SHADOW_MAP_INTERACTIVE : SHADOW_MAP_HIGH;

  // ---- 主光（太阳）：整个场景只允许这一盏投影灯 ----
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(startMapSize, startMapSize);
  // bias 消除自阴影斑点（shadow acne），normalBias 消除细缝漏光（peter-panning）
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.camera.near = 0.1;
  sun.shadow.camera.far = 80;
  scene.add(sun, sun.target);

  // ---- 天空里的太阳示意圆盘 ----
  // 用 Sprite 而不是材质发光：它永远面向相机，1 次 draw call，
  // 而且 depthTest 让它能被房子正确遮挡。
  const sunDisk = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeSunDiskTexture(),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    }),
  );
  sunDisk.name = 'FX_SunDisk';
  scene.add(sunDisk);

  // 半球光：天空色 + 地面反射色，用于补足暗部（非常便宜）
  const hemi = new THREE.HemisphereLight(0xbdd7f0, 0x6b6357, 0.35);
  scene.add(hemi);

  let center = new THREE.Vector3(0, 1.5, 0);
  let radius = 12;
  let sunDistance = 160;
  /** 稳态分辨率：quality:set 会改它 */
  let baseMapSize = startMapSize;
  let interacting = false;

  /**
   * 切换阴影贴图分辨率。
   *
   * ★ 只改 shadow.mapSize 是不生效的：three 只在 `shadow.map === null` 时
   *   才按 mapSize 重建渲染目标，所以必须先 dispose 旧贴图再置空。
   */
  const setShadowMapSize = (size: number): void => {
    if (sun.shadow.mapSize.x === size && sun.shadow.map) return;
    sun.shadow.mapSize.set(size, size);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    renderer.shadowMap.needsUpdate = true;
  };

  /**
   * 拟合阴影相机。
   *
   * 覆盖范围取两件事的较小者上限：
   *   ① 房子半径 × 1.35（保证主体阴影清晰）
   *   ② 所有投影物半径 × 1.05（保证没有"半截影子"）
   * 再用房子半径 × 4 封顶，防止远处一根电线杆把整张阴影图摊薄。
   */
  const fitTo = (box: THREE.Box3): void => {
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    center.copy(sphere.center);
    radius = Math.max(4, sphere.radius);
    sunDistance = radius * 16;

    const casterRadius = computeCasterRadius(scene, center);
    const extent = Math.min(
      Math.max(radius * 1.35, casterRadius * 1.05),
      radius * 4,
    );

    const cam = sun.shadow.camera as THREE.OrthographicCamera;
    cam.left = -extent;
    cam.right = extent;
    cam.top = extent;
    cam.bottom = -extent;
    cam.near = 0.1;
    cam.far = extent * 8;
    cam.updateProjectionMatrix();

    sunDisk.scale.setScalar(radius * 3.0);

    updateSunPosition(55);

    console.info(
      `[Environment] 阴影覆盖 ±${extent.toFixed(1)}m（房子半径 ${radius.toFixed(1)}、` +
        `投影物半径 ${casterRadius.toFixed(1)}）｜texel ≈ ${((2 * extent) / sun.shadow.mapSize.x * 100).toFixed(2)}cm`,
    );
  };

  const updateSunPosition = (elevationDeg: number): void => {
    const az = Math.PI * 0.75; // 方位角（固定）
    const el = THREE.MathUtils.degToRad(elevationDeg);
    const dist = radius * 3.2;
    const horizontal = Math.cos(el) * dist;

    sun.position.set(
      center.x + Math.cos(az) * horizontal,
      center.y + Math.sin(el) * dist,
      center.z + Math.sin(az) * horizontal,
    );
    sun.target.position.copy(center);
    sun.target.updateMatrixWorld();

    // 太阳圆盘放在同一方向上、但远得多，保证它始终在背景里
    const dir = new THREE.Vector3().subVectors(sun.position, center).normalize();
    sunDisk.position.copy(center).addScaledVector(dir, sunDistance);
  };

  const setSunElevation = (deg: number): void => {
    const clamped = THREE.MathUtils.clamp(deg, 2, 88);
    updateSunPosition(clamped);

    // 曲线集中在 core/SunLighting.ts，可在 Node 里做回归测试
    const lighting = computeSunLighting(clamped);
    sun.color.copy(colorForWarmth(lighting.warmth));
    sun.intensity = lighting.intensity;
    hemi.intensity = lighting.hemiIntensity;

    // ★ 关键：环境贴图亮度也要跟着太阳走，否则低角度时 IBL 会把阴影"填平"
    scene.environmentIntensity = lighting.environmentIntensity;

    // 圆盘颜色跟太阳一致，低角度偏橙、高角度偏白
    (sunDisk.material as THREE.SpriteMaterial).color.copy(sun.color);
  };

  const beginInteraction = (): void => {
    if (interacting) return;
    interacting = true;
    setShadowMapSize(Math.min(SHADOW_MAP_INTERACTIVE, baseMapSize));
    renderer.shadowMap.autoUpdate = true;
  };

  const endInteraction = (): void => {
    if (!interacting) return;
    interacting = false;
    setShadowMapSize(baseMapSize);
    renderer.shadowMap.needsUpdate = true;
  };

  /* ---------- 总线订阅：UI / 模块可以直接驱动光照 ---------- */
  const onSunElevation = ({ deg }: { deg: number }): void => setSunElevation(deg);
  const onInteraction = ({ active }: { active: boolean }): void => {
    if (active) beginInteraction();
    else endInteraction();
  };
  const onQuality = ({ quality }: { quality: QualityLevel }): void => {
    baseMapSize = quality === 'low' ? SHADOW_MAP_INTERACTIVE : SHADOW_MAP_HIGH;
    if (!interacting) setShadowMapSize(baseMapSize);
  };

  bus.on('env:sun-elevation', onSunElevation);
  bus.on('env:interaction', onInteraction);
  bus.on('quality:set', onQuality);

  const dispose = (): void => {
    bus.off('env:sun-elevation', onSunElevation);
    bus.off('env:interaction', onInteraction);
    bus.off('quality:set', onQuality);
    sunDisk.material.map?.dispose();
    sunDisk.material.dispose();
    scene.remove(sunDisk);
  };

  setSunElevation(55);

  return {
    sun,
    hemi,
    sunDisk,
    setSunElevation,
    beginInteraction,
    endInteraction,
    fitTo,
    dispose,
  };
}
