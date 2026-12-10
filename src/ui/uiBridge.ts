import { bus } from '../core/EventBus';
import type { CameraMode, QualityLevel, SceneMode, SectionLevel } from '../core/types';

/* ============================================================
 * UI → 其他岗位 的指令桥
 *
 * 1 号在 v0.2 / v0.3（feat/core 4677791）已把反向控制事件全部登记，
 * 所以这里从「本地回调 + console.debug」升级为「总线优先」：
 *
 *   - 已登记事件：直接 bus.emit，由 core / 3/4 号模块自行受理；
 *     core 侧（Section / CameraRig / Environment / Engine）均已订阅，
 *     不再重复调用 main.ts 注入的本地回调，避免同一次操作执行两遍。
 *   - interaction:trigger 仍保留本地回调：3/4 号模块还没实现 onAction 时，
 *     由 Hud 注入的 mockFeed 先给出联动反馈；模块接上后没有副作用。
 *   - requestPanel 不 emit：`ui:panel` 是 3/4 号 → UI 的通知事件，
 *     由 Hud 直接 bus.on 消费；这里只保留外部代码主动调用的本地入口。
 *
 * 边界提醒：
 *   - 本文件只允许 import '../core/EventBus' 与 '../core/types'。
 *   - 不要在这里 import main.ts / core 内部实现。
 * ============================================================ */

/** 右侧抽屉的四个业务 Tab，与 3/4 号的模块职责对应（与 core InteractionModuleKey 对齐） */
export type UiModuleKey = 'safety' | 'comfort' | 'green' | 'smart';

/**
 * main.ts 注入的本地回调。
 * 现阶段只有 onModuleAction（Mock 过渡）与 onOpenPanel（外部代码主动开面板）在用，
 * 其余字段保留是为了 main.ts 的调用签名稳定与将来 HMR 调试。
 */
export interface UiBridgeHandlers {
  onSection?: (level: SectionLevel) => void;
  onFpv?: (on: boolean) => void;
  onSunElevation?: (deg: number) => void;
  onSunDrag?: (active: boolean) => void;
  onQuality?: (quality: QualityLevel) => void;
  onModuleAction?: (
    module: UiModuleKey,
    action: string,
    payload?: Record<string, unknown>,
  ) => void;
  onOpenPanel?: (tab: UiModuleKey) => void;
}

let handlers: UiBridgeHandlers = {};

/**
 * 由 Hud 在初始化时注入 main.ts 提供的本地回调。
 * 只做「总线之外」的 UI 状态同步与 Mock 过渡，不再承担发起控制指令的职责。
 */
export function configureUiBridge(next: UiBridgeHandlers): void {
  handlers = { ...handlers, ...next };
}

export const uiBridge = {
  /** ✔ camera:preset（UI → core） */
  requestPreset(name: string): void {
    bus.emit('camera:preset', { name });
  },

  /** ✔ mode:set（3 → all）：回家 / 观影 / 睡眠 / 离家 */
  setMode(mode: SceneMode): void {
    bus.emit('mode:set', { mode });
  },

  /** ✔ section:request：请求切换剖面（section:set 是完成回执） */
  requestSection(level: SectionLevel): void {
    bus.emit('section:request', { level });
  },

  /** ✔ fpv:set：第一人称开关；Hud 按钮态由主循环轮询同步 */
  setFpv(enabled: boolean): void {
    bus.emit('fpv:set', { enabled });
  },

  /** ✔ camera:mode：直接指定 orbit / free / visit（优先于 fpv:set） */
  setCameraMode(mode: CameraMode): void {
    bus.emit('camera:mode', { mode });
  },

  /** ✔ view:interior-walls：隐藏内墙（参观模式看房时用） */
  setInteriorWalls(hidden: boolean): void {
    bus.emit('view:interior-walls', { hidden });
  },

  /** ✔ env:sun-elevation：太阳高度角 */
  setSunElevation(deg: number): void {
    bus.emit('env:sun-elevation', { deg });
  },

  /** ✔ env:interaction：拖动开始/结束（成对；core 侧有幂等保护） */
  setSunInteraction(active: boolean): void {
    bus.emit('env:interaction', { active });
  },

  /** ✔ quality:set：画质档位（Engine 负责 applyQuality + resize） */
  setQuality(quality: QualityLevel): void {
    bus.emit('quality:set', { quality });
  },

  /**
   * ✔ interaction:trigger：触发 3/4 号模块的一次性动作。
   * 过渡期 3/4 号还没实现 onAction 时，Hud 注入的本地回调会让 mockFeed 先给出反馈；
   * 模块注册后同一事件会被 ModuleHost 路由过去（未注册模块会在控制台 warn）。
   */
  triggerModule(
    module: UiModuleKey,
    action: string,
    data?: Record<string, unknown>,
  ): void {
    bus.emit('interaction:trigger', { module, action, data });
    handlers.onModuleAction?.(module, action, data);
  },

  /**
   * 外部代码（UI 内部调试 / 将来的 Vue 面板）要求打开某个业务 Tab。
   * 注意：这不 emit `ui:panel`——那个事件的方向是 3/4 号 → UI，
   * 由 Hud 用 bus.on('ui:panel') 消费，emit 反过来会造成回环。
   */
  requestPanel(tab: UiModuleKey, open = true): void {
    if (!open) return;
    handlers.onOpenPanel?.(tab);
  },
};