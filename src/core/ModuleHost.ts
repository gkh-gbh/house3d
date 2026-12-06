import * as THREE from 'three';
import { bus } from './EventBus';
import type { InteractionModule, ModuleContext, SceneMode, SectionLevel } from './types';

/* ============================================================
 * 模块宿主：岗位 3 / 4 的交互模块挂载点
 *
 * 设计目标：让 3/4 号能"只写自己的东西"，不碰 core/ 一行代码。
 * 他们只需要 export 一个实现 InteractionModule 的对象，
 * 在 main.ts 里 host.register(模块) 即可。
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

    bus.on('mode:set', ({ mode }) => this.setMode(mode));
  }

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
