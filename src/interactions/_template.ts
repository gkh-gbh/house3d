import type { InteractionModule, ModuleContext, SceneMode } from '../core/types';

/* ============================================================
 * 交互模块模板 —— 岗位 3 / 岗位 4 照抄这个文件开始写
 *
 * 规则（写进 CONTRACT.md，违规会导致联调失败）：
 *   1. 只允许 import 'three' 和 '../core/types'、'../core/EventBus'
 *   2. 不许改 core/ 下任何文件
 *   3. 所有拿到的 geometry / material / texture，必须在 dispose() 里释放
 *   4. 节点一律用 ctx.getNode('SM_xxx') 取，不许写死坐标
 * ============================================================ */

export function createMyModule(): InteractionModule {
  let ctx: ModuleContext | null = null;
  let target: import('three').Object3D | null = null;
  const created: import('three').Object3D[] = [];

  return {
    id: 'my-module',

    init(context: ModuleContext): void {
      ctx = context;
      target = context.getNode('SM_TV') ?? null;
      if (!target) console.warn('[my-module] 没找到 SM_TV，检查资产命名规范');
    },

    onMode(mode: SceneMode): void {
      // 场景模式联动写在这里
      if (!target) return;
      const mat = (target as import('three').Mesh).material as import('three').MeshStandardMaterial;
      mat.emissiveIntensity = mode === 'movie' ? 2.5 : 0.6;
    },

    onTick(_dt: number, _elapsed: number): void {
      // 每帧逻辑写在这里（粒子、动画、数值模拟）
    },

    dispose(): void {
      for (const obj of created) {
        obj.parent?.remove(obj);
      }
      created.length = 0;
      ctx = null;
      target = null;
    },
  };
}
