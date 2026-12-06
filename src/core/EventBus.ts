import mitt, { type Emitter } from 'mitt';
import type { SectionLevel, SceneMode, PerfStats, SceneManifest } from './types';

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
 * ============================================================ */

export type Events = {
  /** 资源加载进度 */
  'asset:progress': { url: string; loaded: number; total: number };
  /** 场景就绪（所有模型已加入场景图） */
  'scene:ready': { manifest: SceneManifest };
  /** 请求飞到某个预设视点 */
  'camera:preset': { name: string };
  /** 请求切换剖面 */
  'section:set': { level: SectionLevel };
  /** 拾取到物体；点空白处取消拾取时 name 为 null */
  'pick:object': { name: string | null; userData: Record<string, unknown> };
  /** 场景模式切换 */
  'mode:set': { mode: SceneMode };
  /** 业务指标更新（能耗、温湿度…），岗位 4 → 岗位 5 */
  'metrics:update': { key: string; value: number; unit?: string };
  /** 性能采样 */
  'perf:stats': PerfStats;
};

export const bus: Emitter<Events> = mitt<Events>();
