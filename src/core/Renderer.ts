import * as THREE from 'three';
import type { QualityLevel } from './types';

/* ============================================================
 * 渲染器创建与全局渲染参数
 *
 * 版本注意（三年内改动过，老教程别照抄）：
 *   r152 起 outputEncoding → outputColorSpace
 *   r155 起灯光改为物理单位，DirectionalLight.intensity 的数值含义变了
 *   r165 起 useLegacyLights 彻底移除
 * 所以 package.json 里 three 必须锁版本。
 * ============================================================ */

/** 画质 → 像素比上限 */
const PIXEL_RATIO_CAP: Record<QualityLevel, number> = {
  // 1.25 是实测取舍：1.75 在 1080p 上是 635 万像素，1.25 降到约 324 万（少 49%），
  // 边缘只略微变软，但填充率是当前场景的最大开销。
  high: 1.25,
  low: 1,
};

export function createRenderer(
  canvas: HTMLCanvasElement,
  quality: QualityLevel = 'high',
): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    // 抗锯齿走的是 MSAA，核显上 1080p 4x 一般还扛得住；
    // 如果实测掉帧，第一个该关的就是它。
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
    stencil: false,
  });

  // 4K 屏 devicePixelRatio = 2，渲染面积是 1080p 的 4 倍，核显必炸。
  // 上限 1.75 是视觉与性能的折中。
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, PIXEL_RATIO_CAP[quality]));

  // 输出色彩空间：显示器是 sRGB，必须显式声明，否则整体发灰。
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // 色调映射：把 HDR（>1.0 的亮度）压到 0~1。
  // ACES 是电影工业曲线，高光会柔和地滚降而不是直接烧白。
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  renderer.shadowMap.enabled = true;
  // PCFSoft 比 VSM 稳（VSM 在薄墙上会漏光），代价是采样多一点。
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // 剖面裁剪必须在渲染器级别打开，否则 material.clippingPlanes 被忽略。
  renderer.localClippingEnabled = true;

  // 保持 info.autoReset = true（默认）：
  // three 会在每次 render() 开始时清空统计，渲染结束后 info 里就是本帧数据。
  // PerfMeter 在下一帧读取，得到的是"上一帧"的真实数值（滞后 1 帧，可接受）。

  return renderer;
}

/** 运行期切换画质：只改像素比，不重建渲染器（重建会丢所有 GPU 资源） */
export function applyQuality(
  renderer: THREE.WebGLRenderer,
  quality: QualityLevel,
): void {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, PIXEL_RATIO_CAP[quality]));
  const parent = renderer.domElement.parentElement;
  if (parent) {
    renderer.setSize(parent.clientWidth, parent.clientHeight, false);
  }
}
