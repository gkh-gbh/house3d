import { bus } from '../core/EventBus';
import type { QualityLevel, SceneMode, SectionLevel } from '../core/types';

/* ============================================================
 * UI → 其他岗位 的指令桥
 *
 * 为什么要有这一层：
 *   1. 事件总线上「已登记且方向正确」的指令，统一从这里 bus.emit，
 *      UI 组件里不再直接写事件名，将来改协议只改这一个文件。
 *   2. 还没有在 EventBus.ts 登记的反向控制指令（例如剖面请求、
 *      FPV、太阳角、画质、3/4 号交互触发），先走 main.ts 传进来的
 *      本地回调，并打 console.debug 作为「待补契约」的显式标记。
 *      1 号补完事件后，只需把对应函数体换成 bus.emit，UI 不用动。
 *
 * 边界提醒：
 *   - 本文件只允许 import '../core/EventBus' 与 '../core/types'。
 *   - 不要在这里 import main.ts / core 内部实现。
 * ============================================================ */

/** 右侧抽屉的四个业务 Tab，与 3/4 号的模块职责对应 */
export type UiModuleKey = 'safety' | 'comfort' | 'green' | 'smart';

/** main.ts 当前能提供的本地回调（都是尚未登记为总线事件的指令） */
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

/** 缺失的反向控制事件清单：阶段一先本地回调，等 1 号补进 EventBus */
export interface MissingReverseEvent {
  /** 建议的事件名（新增时必须同步 CONTRACT.md 与 EventBus.ts） */
  event: string;
  /** 建议的 payload */
  payload: string;
  /** 为什么现有事件不够用 */
  reason: string;
  /** 阶段一的临时通道 */
  fallback: string;
}

export const MISSING_REVERSE_EVENTS: readonly MissingReverseEvent[] = [
  {
    event: 'section:request',
    payload: '{ level: SectionLevel }',
    reason:
      '现有 section:set 是 core → UI 的「已切换完成」通知，方向相反；UI 直接 emit 只会改按钮状态，Section 不会真的切剖面。',
    fallback: 'main.ts 的 onSection → Section.setLevel()',
  },
  {
    event: 'fpv:set',
    payload: '{ enabled: boolean }',
    reason: '第一人称漫游需要 UI 主动开关，现有契约没有反向事件。',
    fallback: 'main.ts 的 onFpv → CameraRig.setFpv()',
  },
  {
    event: 'env:sun-elevation',
    payload: '{ deg: number }',
    reason: '太阳高度角滑块需要驱动 Environment，现有总线没有该事件。',
    fallback: 'main.ts 的 onSunElevation → Environment.setSunElevation()',
  },
  {
    event: 'env:interaction',
    payload: '{ active: boolean }',
    reason:
      '拖动太阳滑块时要冻结阴影贴图更新（beginInteraction / endInteraction），缺少成对的反向事件。',
    fallback: 'main.ts 的 onSunDrag → Environment.beginInteraction/endInteraction',
  },
  {
    event: 'quality:set',
    payload: "{ quality: 'high' | 'low' }",
    reason: '画质降档是现场保命能力，UI 需要主动切换，当前只能走本地回调。',
    fallback: 'main.ts 的 onQuality → applyQuality() + engine.resize()',
  },
  {
    event: 'interaction:trigger',
    payload: "{ module: 'safety' | 'comfort' | 'green' | 'smart', action: string, data?: Record<string, unknown> }",
    reason:
      '阶段二抽屉里的按钮要触发 3/4 号模块（如开启烟雾模拟、切换热力图），目前没有统一的反向触发事件。',
    fallback: 'uiBridge.onModuleAction 本地回调 + console.debug',
  },
  {
    event: 'ui:panel',
    payload: "{ tab: 'safety' | 'comfort' | 'green' | 'smart', open: boolean }",
    reason: '3/4 号在场景里触发交互后，可能需要 UI 自动打开对应 Tab 展示数据；当前无事件。',
    fallback: 'uiBridge.onOpenPanel 本地回调',
  },
];

let handlers: UiBridgeHandlers = {};
let warned = false;

/**
 * 由 Hud 在初始化时注入 main.ts 提供的本地回调。
 * 阶段二 1 号补完事件后，可以把这些回调逐步删掉。
 */
export function configureUiBridge(next: UiBridgeHandlers): void {
  handlers = { ...handlers, ...next };
}

function missing(event: string, detail: Record<string, unknown>): void {
  if (!warned) {
    warned = true;
    console.debug(
      '[uiBridge] 以下反向控制事件尚未在 EventBus.ts 登记，暂时走本地回调：' +
        MISSING_REVERSE_EVENTS.map((e) => e.event).join(', '),
    );
  }
  console.debug(`[uiBridge] ${event}（本地回调）`, detail);
}

/* ------------------------------------------------------------
 * 已登记事件：直接总线转发
 * ------------------------------------------------------------ */

export const uiBridge = {
  /** ✔ 已登记：UI → core，切预设视点 */
  requestPreset(name: string): void {
    bus.emit('camera:preset', { name });
  },

  /**
   * ✔ 已登记：3 → all，切换回家/观影/睡眠/离家。
   * 注意：CONTRACT 里 mode:set 的方向就是反向控制，可以直接 emit。
   */
  setMode(mode: SceneMode): void {
    bus.emit('mode:set', { mode });
  },

  /* ----------------------------------------------------------
   * 以下为「待 1 号补契约」的指令：先本地回调，后续单点替换
   * ---------------------------------------------------------- */

  /** ✘ 待登记 section:request：请求切换剖面层级 */
  requestSection(level: SectionLevel): void {
    missing('section:request', { level });
    handlers.onSection?.(level);
  },

  /** ✘ 待登记 fpv:set：第一人称开关 */
  setFpv(enabled: boolean): void {
    missing('fpv:set', { enabled });
    handlers.onFpv?.(enabled);
  },

  /** ✘ 待登记 env:sun-elevation：太阳高度角 */
  setSunElevation(deg: number): void {
    missing('env:sun-elevation', { deg });
    handlers.onSunElevation?.(deg);
  },

  /** ✘ 待登记 env:interaction：拖动开始/结束（冻结阴影重算） */
  setSunInteraction(active: boolean): void {
    missing('env:interaction', { active });
    handlers.onSunDrag?.(active);
  },

  /** ✘ 待登记 quality:set：画质档位 */
  setQuality(quality: QualityLevel): void {
    missing('quality:set', { quality });
    handlers.onQuality?.(quality);
  },

  /** ✘ 待登记 interaction:trigger：触发 3/4 号交互模块 */
  triggerModule(
    module: UiModuleKey,
    action: string,
    data?: Record<string, unknown>,
  ): void {
    missing('interaction:trigger', { module, action, data });
    handlers.onModuleAction?.(module, action, data);
  },

  /** ✘ 待登记 ui:panel：外部要求 UI 打开/切换到某个业务 Tab */
  requestPanel(tab: UiModuleKey, open = true): void {
    missing('ui:panel', { tab, open });
    handlers.onOpenPanel?.(tab);
  },
};