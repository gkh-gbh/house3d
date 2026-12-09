import * as THREE from 'three';

/**
 * 太阳高度角 → 光照参数（纯函数，无副作用、不碰 DOM / WebGL）
 *
 * 为什么单独成文件：
 *   1. 可以在 Node 里做回归测试（scripts/smoke.mjs），不需要浏览器；
 *   2. 岗位 4 的时间滑块会反复调这条曲线，参数集中在一处才好调；
 *   3. Environment.ts 顶部 import 了 RGBELoader / RoomEnvironment（examples/jsm），
 *      在 Node 里不易加载；把纯计算拆出来就绕开了这个依赖。
 *
 * 曲线设计的取舍（对应问题 3 的"低角度阴影过弱"）：
 *   物理上太阳越低越暗，但课程演示要的是"低角度长阴影也要看得见"。
 *   旧曲线 intensity = 0.5 + 2.3 * (deg / 60)，5° 时只有 0.69，
 *   太阳光比环境光还弱，阴影几乎不可见。
 *   新曲线把强度下限抬到 1.0，同时把环境光压暗，保住阴影对比度。
 */

/** 平行光 / 半球光的强度，以及色温插值系数 */
export interface SunLighting {
  /** 平行光强度（three r155 之后是物理单位，经验值 1~3） */
  intensity: number;
  /** 半球光强度：压暗它，阴影才有对比度 */
  hemiIntensity: number;
  /**
   * 环境贴图（IBL）强度倍率，写进 scene.environmentIntensity。
   *
   * 为什么必须跟着太阳走：环境贴图是恒定亮度的，太阳变弱时它在总光照里
   * 占比升高，等于往阴影里"填光"，阴影就糊掉。
   * 所以低角度要同步压暗 IBL —— 这是"低角度阴影看不见"的主因。
   */
  environmentIntensity: number;
  /** 0 = 最暖（日出/日落），1 = 最白（正午） */
  warmth: number;
}

/** 低角度太阳色（暖橙） */
export const SUN_COLOR_LOW = 0xff9d4d;
/** 高角度太阳色（近白） */
export const SUN_COLOR_HIGH = 0xfff6ea;

export function colorForWarmth(warmth: number): THREE.Color {
  const t = THREE.MathUtils.clamp(warmth, 0, 1);
  return new THREE.Color(SUN_COLOR_LOW).lerp(new THREE.Color(SUN_COLOR_HIGH), t);
}

/**
 * 计算给定高度角下的光照参数。
 * @param elevationDeg 太阳高度角，单位度。0 = 地平线，90 = 天顶。
 */
export function computeSunLighting(elevationDeg: number): SunLighting {
  // 2° 以下太阳会插进地面，阴影相机也会退化，直接钳住
  const deg = THREE.MathUtils.clamp(elevationDeg, 2, 88);

  // smoothstep：在 0~65° 之间平滑过渡，避免滑块前段变化过猛
  const t = THREE.MathUtils.smoothstep(deg, 0, 65);

  return {
    // 5° ≈ 1.03（长阴影可辨认），30° ≈ 1.84，65° 以上 ≈ 2.90
    intensity: 1.0 + 1.9 * t,
    // 环境光同步压低：低角度时 0.12，高角度时 0.34
    hemiIntensity: 0.12 + 0.22 * t,
    // IBL 同步压低：低角度 0.55（阴影不被环境光填平），高角度 1.0
    environmentIntensity: 0.55 + 0.45 * t,
    warmth: t,
  };
}
