import * as THREE from 'three';
import { tween } from './tween';
import { bus } from './EventBus';
import type { SectionLevel } from './types';

/* ============================================================
 * 分层剖面切换（屋顶 / 外墙）
 *
 * 三种实现方式的取舍（答辩会被问，先想清楚）：
 *
 *  A. 分组显隐（group.visible = false）
 *     ✔ 简单、零 GPU 成本、★阴影自动正确（投影收集只取 visible 物体）
 *     ✘ 没有"切开"的动画感，是硬切
 *
 *  B. 裁剪平面（material.clippingPlanes）
 *     ✔ 有平滑的切面动画，视觉最好
 *     ✘ 阴影不认裁剪平面（阴影贴图仍按完整几何计算）
 *     ✘ 切出来的截面是空心的（墙是有厚度的壳，切开能看到内部空腔）
 *
 *  C. 模板缓冲封盖（stencil capping）
 *     ✔ 视觉完美，切面是实心的
 *     ✘ 实现复杂度高，课程作业性价比低
 *
 * 本项目用 A + B 组合：
 *   过渡时用 B 让屋顶"被切掉"，动画结束后切回 A（显隐）保证阴影正确。
 *   稳态下没有任何裁剪，所以不会出现空心墙的穿帮。
 * ============================================================ */

const CLIP_TARGET_Y = 3.0; // 屋顶底面高度（米）
const NO_CLIP = 1000;      // 相当于不裁剪

export class Section {
  /** 法线朝下 → 保留 y < constant 的部分，即"从上方切掉" */
  private plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), NO_CLIP);
  private materials = new Set<THREE.Material>();
  private roof: THREE.Object3D | null = null;
  private southWall: THREE.Object3D | null = null;
  private level: SectionLevel = 'full';
  private cancel: (() => void) | null = null;

  constructor() {
    // 方向要分清：section:request 是「UI 请求切换」，
    // section:set 是「已经切完了」的回执，只由本节发出。
    bus.on('section:request', this.onSectionRequest);
  }

  private onSectionRequest = ({ level }: { level: SectionLevel }): void => {
    this.setLevel(level);
  };

  get currentLevel(): SectionLevel {
    return this.level;
  }

  /** 绑定场景树：收集所有材质、找到剖面分组 */
  bind(root: THREE.Object3D): void {
    this.roof = root.getObjectByName('SEC_Roof') ?? null;
    this.southWall = root.getObjectByName('SEC_Wall_South') ?? null;

    if (!this.roof) console.warn('[Section] 没找到 SEC_Roof，剖面切换只对外墙生效');
    if (!this.southWall) console.warn('[Section] 没找到 SEC_Wall_South');

    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m || this.materials.has(m)) continue;
        m.clippingPlanes = [this.plane];
        m.needsUpdate = true;
        this.materials.add(m);
      }
    });
  }

  setLevel(level: SectionLevel): void {
    if (level === this.level && this.cancel === null) return;
    this.level = level;
    this.cancel?.();
    this.cancel = null;

    if (level === 'full') {
      // 先恢复可见，再动画"收起"裁剪面（此时裁剪面已在远处，实际无动画）
      if (this.roof) this.roof.visible = true;
      if (this.southWall) this.southWall.visible = true;
      this.plane.constant = NO_CLIP;
      bus.emit('section:set', { level });
      return;
    }

    // 屋顶已经不可见 → 没必要再切一遍，只处理南墙
    if (this.roof && !this.roof.visible) {
      if (this.southWall) this.southWall.visible = level !== 'no-wall';
      bus.emit('section:set', { level });
      return;
    }

    const from = this.plane.constant;
    const to = CLIP_TARGET_Y;

    this.cancel = tween(
      600,
      (k) => {
        this.plane.constant = THREE.MathUtils.lerp(from, to, k);
      },
      {
        onComplete: () => {
          // 动画结束：改用显隐保持状态（阴影正确），并撤掉裁剪避免空心截面
          if (this.roof) this.roof.visible = false;
          if (this.southWall) this.southWall.visible = level !== 'no-wall';
          this.plane.constant = NO_CLIP;
          this.cancel = null;
          bus.emit('section:set', { level });
        },
      },
    );
  }

  /** 供调试：返回裁剪平面（可配合 THREE.PlaneHelper 可视化） */
  getPlane(): THREE.Plane {
    return this.plane;
  }

  /** 注销总线订阅并中止进行中的补间 */
  dispose(): void {
    bus.off('section:request', this.onSectionRequest);
    this.cancel?.();
    this.cancel = null;
  }
}
