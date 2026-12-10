import * as THREE from 'three';
import { bus } from './EventBus';
import type {
  InteractionModule,
  InteractionModuleKey,
  ModuleContext,
  SceneMode,
  SectionLevel,
} from './types';

/* ============================================================
 * 模块宿主：岗位 3 / 4 的交互模块挂载点
 *
 * 设计目标：让 3/4 号能"只写自己的东西"，不碰 core/ 一行代码。
 * 他们只需要 export 一个实现 InteractionModule 的对象，
 * 在 main.ts 里 host.register(模块) 即可。
 *
 * 本类负责把两类总线事件路由到对应模块：
 *   mode:set            → 所有模块的 onMode
 *   interaction:trigger → 指定模块的 onAction
 * ============================================================ */

export class ModuleHost {
  private modules = new Map<string, InteractionModule>();
  private ctx: ModuleContext;
  private mode: SceneMode = 'home';

  constructor(opts: {
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    setSection: (level: SectionLevel) => void;
    flyTo: (preset: string) => void;
  }) {
    this.ctx = {
      scene: opts.scene,
      camera: opts.camera,
      renderer: opts.renderer,
      getNode: (name) => opts.scene.getObjectByName(name),
      setSection: opts.setSection,
      flyTo: opts.flyTo,
    };

    bus.on('mode:set', this.onModeRequest);
    bus.on('interaction:trigger', this.onTriggerRequest);
  }

  private onModeRequest = ({ mode }: { mode: SceneMode }): void => {
    this.setMode(mode);
  };

  private onTriggerRequest = (payload: {
    module: InteractionModuleKey;
    action: string;
    data?: Record<string, unknown>;
  }): void => {
    this.trigger(payload.module, payload.action, payload.data);
  };

  async register(module: InteractionModule): Promise<void> {
    if (this.modules.has(module.id)) {
      console.warn(`[ModuleHost] 模块重复注册：${module.id}`);
      return;
    }
    this.modules.set(module.id, module);
    try {
      await module.init(this.ctx);
      console.info(`[ModuleHost] 模块已就绪：${module.id}`);
    } catch (err) {
      console.error(`[ModuleHost] 模块初始化失败：${module.id}`, err);
    }
  }

  setMode(mode: SceneMode): void {
    this.mode = mode;
    for (const m of this.modules.values()) {
      try {
        m.onMode?.(mode);
      } catch (err) {
        console.error(`[ModuleHost] ${m.id}.onMode 抛错`, err);
      }
    }
  }

  /**
   * 触发指定模块的一次性动作（UI 抽屉按钮走这条路）。
   * @returns 是否成功分发
   */
  trigger(moduleId: string, action: string, data?: Record<string, unknown>): boolean {
    const target = this.modules.get(moduleId);
    if (!target) {
      console.warn(`[ModuleHost] interaction:trigger 目标模块未注册：${moduleId}`);
      return false;
    }
    if (!target.onAction) {
      console.warn(`[ModuleHost] 模块 ${moduleId} 未实现 onAction，忽略动作：${action}`);
      return false;
    }
    try {
      target.onAction(action, data);
      return true;
    } catch (err) {
      console.error(`[ModuleHost] ${moduleId}.onAction 抛错`, err);
      return false;
    }
  }

  tick(dt: number, elapsed: number): void {
    for (const m of this.modules.values()) {
      try {
        m.onTick?.(dt, elapsed);
      } catch (err) {
        // 一个模块崩了不该拖垮整个渲染循环
        console.error(`[ModuleHost] ${m.id}.onTick 抛错`, err);
      }
    }
  }

  get currentMode(): SceneMode {
    return this.mode;
  }

  dispose(): void {
    bus.off('mode:set', this.onModeRequest);
    bus.off('interaction:trigger', this.onTriggerRequest);
    for (const m of this.modules.values()) {
      try {
        m.dispose();
      } catch {
        /* ignore */
      }
    }
    this.modules.clear();
  }
}
