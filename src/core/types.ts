import type * as THREE from 'three';

/* ============================================================
 * 全局契约类型
 * 这个文件是「岗位 1 ↔ 岗位 2/3/4/5」的接口定义，
 * 改动它 = 改动所有人的代码，冻结后请走评审。
 * ============================================================ */

/** 屋顶和南墙可分别隐藏。 */
export type SectionLevel = 'full' | 'no-roof' | 'no-wall' | 'no-roof-no-wall';

/**
 * 相机模式
 *  orbit = 第三人称轨道（默认）
 *  visit = 第一人称地面参观，固定视高 1.60m，启用墙体碰撞
 */
export type CameraMode = 'orbit' | 'visit';

/** 四大交互模块的场景模式（由岗位 3 主导） */
export type SceneMode = 'home' | 'movie' | 'sleep' | 'away';

/** 画质档位：现场演示掉帧时一键降档 */
export type QualityLevel = 'high' | 'low';

/**
 * 四大交互模块的 id（与岗位 3/4 的模块文件一一对应）。
 * 用于 interaction:trigger / ui:panel 事件的路由。
 */
export type InteractionModuleKey = 'safety' | 'comfort' | 'green' | 'smart';

export interface ModelEntry {
  /** 唯一 id，用于日志与调试 */
  id: string;
  /** 相对于 public 的路径，例如 /assets/models/house.glb */
  url: string;
  /** 世界坐标包围盒（米），用于拟合阴影相机与预设视点 */
  bounds?: { min: [number, number, number]; max: [number, number, number] };
  /** 是否带骨骼动画（真人角色要填 true） */
  animated?: boolean;
}

export interface PresetView {
  name: string;
  /** 相机位置 [x, y, z]，单位米 */
  pos: [number, number, number];
  /** 相机看向的目标点 [x, y, z] */
  target: [number, number, number];
}

export interface RoomInfo {
  id: string;
  /** 房间包围盒角点，岗位 4 做温湿度热力图时用 */
  min: [number, number, number];
  max: [number, number, number];
}

/** 资产清单：加载器的唯一输入，由岗位 2 产出、岗位 1 消费 */
export interface SceneManifest {
  version: string;
  unit: 'meter';
  up: 'Y';
  models: ModelEntry[];
  env?: { hdri?: string };
  presets: PresetView[];
  rooms?: RoomInfo[];
}

/* ------------------------------------------------------------
 * 模块接口：岗位 3 / 4 只需要实现这个，不许碰 core/
 * ------------------------------------------------------------ */

export interface ModuleContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  /** 按节点名取对象（命名规范见 CONTRACT.md） */
  getNode(name: string): THREE.Object3D | undefined;
  /** 切换剖面 */
  setSection(level: SectionLevel): void;
  /** 飞行到预设视点 */
  flyTo(preset: string): void;
}

export interface InteractionModule {
  /** 模块唯一 id，例如 'safety' / 'green' */
  readonly id: string;
  /** 场景就绪后调用一次；可以在这里挂材质、建粒子系统 */
  init(ctx: ModuleContext): void | Promise<void>;
  /** 场景模式切换（回家/观影/睡眠/离家） */
  onMode?(mode: SceneMode): void;
  /**
   * 由 `interaction:trigger` 事件驱动的「一次性动作」，
   * 对应 UI 抽屉里的按钮（如「开启烟雾模拟」「切换热力图」）。
   * 可选实现：不实现时 ModuleHost 只打一条 warn，不会崩。
   */
  onAction?(action: string, data?: Record<string, unknown>): void;
  /** 每帧回调，dt 单位秒 */
  onTick?(dt: number, elapsed: number): void;
  /** 必须释放 geometry / material / texture，否则热重载会泄漏显存 */
  dispose(): void;
}

/** 性能采样结果 */
export interface PerfStats {
  /** 滑动平均帧率 */
  fps: number;
  /** 1% low：最差 1% 帧的平均帧率，比平均 fps 更能暴露卡顿 */
  low1: number;
  /** 每帧绘制调用次数：最重要的性能指标 */
  calls: number;
  /** 每帧三角面数 */
  triangles: number;
}

/** 同一帧的室内模拟数据，供图表和四类三维效果共同消费。 */
export interface SimulationState {
  safety: { fire: boolean; calling: boolean };
  comfort: { ventilation: boolean; freshAir: boolean; heatmapTemp: boolean; heatmapPm: boolean };
  green: { pv: number; load: number; grid: number; weather: 'sunny' | 'cloudy' | 'rainy'; rainReuse: boolean };
  smart: {
    mode: SceneMode; lightsOn: boolean; brightness: number; colorTemp: number;
    curtainOpen: number; hvacOn: boolean; freshAir: boolean;
  };
  metrics: Record<string, { value: number }>;
}
