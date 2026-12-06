import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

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

export interface EnvironmentHandle {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  /** 太阳高度角（度）。0=地平线，90=天顶 */
  setSunElevation(deg: number): void;
  /**
   * 拖动时间滑块开始时调用：停掉阴影贴图的每帧重算。
   * 2048² 阴影图在核显上重算一次要 3~6 ms，每帧重算必掉到 25fps 以下。
   */
  beginInteraction(): void;
  /** 拖动结束时调用：补算一次阴影 */
  endInteraction(): void;
  /** 用场景包围盒拟合阴影相机（决定阴影清晰度） */
  fitTo(box: THREE.Box3): void;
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

export async function setupEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  hdriUrl?: string,
): Promise<EnvironmentHandle> {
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

  // ---- 主光（太阳）：整个场景只允许这一盏投影灯 ----
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  // bias 消除自阴影斑点（shadow acne），normalBias 消除细缝漏光（peter-panning）
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.camera.near = 0.1;
  sun.shadow.camera.far = 80;
  scene.add(sun, sun.target);

  // 半球光：天空色 + 地面反射色，用于补足暗部（非常便宜）
  const hemi = new THREE.HemisphereLight(0xbdd7f0, 0x6b6357, 0.35);
  scene.add(hemi);

  let center = new THREE.Vector3(0, 1.5, 0);
  let radius = 12;

  /**
   * 阴影相机必须紧贴场景包围盒。
   * 阴影贴图是固定分辨率的深度图：正交相机覆盖 200m 时每像素 10cm，阴影边缘会锯齿；
   * 覆盖 24m 时每像素 1.2cm，阴影就清晰了。同一张 2048 贴图，差 10 倍。
   */
  const fitTo = (box: THREE.Box3): void => {
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    center.copy(sphere.center);
    radius = Math.max(4, sphere.radius);

    const cam = sun.shadow.camera as THREE.OrthographicCamera;
    const d = radius * 1.35;
    cam.left = -d;
    cam.right = d;
    cam.top = d;
    cam.bottom = -d;
    cam.near = 0.1;
    cam.far = d * 8;
    cam.updateProjectionMatrix();

    updateSunPosition(55);
  };

  const updateSunPosition = (elevationDeg: number): void => {
    const az = Math.PI * 0.75;                      // 方位角（固定）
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
  };

  const setSunElevation = (deg: number): void => {
    const clamped = THREE.MathUtils.clamp(deg, 2, 88);
    updateSunPosition(clamped);

    // 低角度 → 暖色、弱；高角度 → 冷白、强。
    // 这一条能显著提升“时间滑块”的观感，是答辩时的视觉加分点。
    const t = THREE.MathUtils.clamp(clamped / 60, 0, 1);
    sun.color.copy(new THREE.Color(0xff9d4d).lerp(new THREE.Color(0xfff6ea), t));
    sun.intensity = 0.5 + 2.3 * t;
    hemi.intensity = 0.2 + 0.25 * t;
  };

  let shadowFrozen = false;
  const beginInteraction = (): void => {
    if (shadowFrozen) return;
    shadowFrozen = true;
    // 只冻结阴影贴图的更新，主场景照常渲染
    renderer.shadowMap.autoUpdate = false;
  };
  const endInteraction = (): void => {
    if (!shadowFrozen) return;
    shadowFrozen = false;
    renderer.shadowMap.autoUpdate = true;
    renderer.shadowMap.needsUpdate = true;
  };

  setSunElevation(55);

  return { sun, hemi, setSunElevation, beginInteraction, endInteraction, fitTo };
}
