import mitt, { type Emitter } from 'mitt';
import type {
  CameraMode,
  InteractionModuleKey,
  PerfStats,
  QualityLevel,
  SceneManifest,
  SceneMode,
  SectionLevel,
  SimulationState,
} from './types';

/* ============================================================
 * 跨岗位事件总线
 *
 * 为什么用它而不是直接互相 import：
 *   core → ui、core → interactions、interactions → ui 三个方向都必须解耦。
 *   任何人 import 别人的实现，都会在 12/16 联调时变成循环依赖地狱。
 *
 * 注意：Events 必须用 type 而不是 interface。
 *   TypeScript 只给「类型别名」隐式索引签名，interface 不满足
 *   mitt 要求的 Record<string, unknown> 约束。
 *
 * 事件分两组，方向必须分清（v0.2 起）：
 *   ┌ 「请求」类：UI / 模块 → core，谁受理谁负责
 *   └ 「通知」类：core → UI，表示"已经做完了"
 *   典型反例：section:set 是 core 切完剖面后的通知，
 *   UI 直接 emit 它只会改按钮样式，Section 根本不会动。
 *   UI 想切剖面必须发 section:request。
 * ============================================================ */

export type Events = {
  /* ---------------- core → 外部（通知 / 数据）---------------- */
  /** 资源加载进度 */
  'asset:progress': { url: string; loaded: number; total: number };
  /** 场景就绪（所有模型已加入场景图） */
  'scene:ready': { manifest: SceneManifest };
  /** 剖面切换【已完成】的通知（不要用它发起切换，见 section:request） */
  'section:set': { level: SectionLevel };
  /** 拾取到物体；点空白处取消拾取时 name 为 null */
  'pick:object': { name: string | null; userData: Record<string, unknown> };
  /** 业务指标更新（能耗、温湿度…），岗位 4 → 岗位 5 */
  'metrics:update': { key: string; value: number; unit?: string };
  /** 性能采样 */
  'perf:stats': PerfStats;

  /* ---------------- 反向控制：UI / 模块 → core ---------------- */
  /** 请求飞到某个预设视点 */
  'camera:preset': { name: string };
  /** 【请求】切换剖面。与 section:set 一一对应：request 发起 → set 完成 */
  'section:request': { level: SectionLevel };
  /** 第一人称漫游开关请求 */
  'fpv:set': { enabled: boolean };
  /** 直接指定相机模式（orbit / free / visit），优先于 fpv:set */
  'camera:mode': { mode: CameraMode };
  /** 隐藏/显示内墙（参观时看不挡视线）。hidden=true 表示隐藏 */
  'view:interior-walls': { hidden: boolean };
  /** 太阳高度角请求（度，2~88） */
  'env:sun-elevation': { deg: number };
  /** 太阳参数拖动开始/结束（必须成对出现：true 开始，false 结束） */
  'env:interaction': { active: boolean };
  /** 画质档位请求（现场演示掉帧时降到 low） */
  'quality:set': { quality: QualityLevel };

  /* ---------------- 3/4 号模块 ↔ UI ---------------- */
  /** 场景模式切换（3 → all） */
  'mode:set': { mode: SceneMode };
  /** 触发某个交互模块的一次性动作（UI 按钮 → 3/4 号模块） */
  'interaction:trigger': {
    module: InteractionModuleKey;
    action: string;
    data?: Record<string, unknown>;
  };
  'simulation:action': { module: InteractionModuleKey; action: string; data?: Record<string, unknown> };
  'simulation:state': SimulationState;
  /** 要求 UI 打开/切换到某个业务 Tab（3/4 → UI） */
  'ui:panel': { tab: InteractionModuleKey; open: boolean };
};

export const bus: Emitter<Events> = mitt<Events>();
