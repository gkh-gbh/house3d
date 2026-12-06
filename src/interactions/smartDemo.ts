import * as THREE from 'three';
import { bus } from '../core/EventBus';
import type { InteractionModule, ModuleContext, SceneMode } from '../core/types';

/* ============================================================
 * 示例模块：「智慧」场景模式联动（电视/灯光）
 *
 * 这个文件有两个作用：
 *   1. 证明 ModuleHost 的接口是能跑通的（可运行的契约）
 *   2. 给岗位 3 一个可以直接改的样板
 *
 * 注意：真正的「安全模块（火灾烟雾/报警器/疏散路线）」和
 *       「智慧模块（回家/观影/睡眠/离家）」由岗位 3 实现，
 *       本文件只是占位 demo，最后交付时会被替换。
 * ============================================================ */

export function createSmartDemoModule(): InteractionModule {
  let ctx: ModuleContext | null = null;
  let tvMaterial: THREE.MeshStandardMaterial | null = null;
  let lampA: THREE.PointLight | null = null;
  let flicker = 0;

  const DEFAULT_EMISSIVE = 0.6;
  const DEFAULT_LAMP = 12;

  return {
    id: 'smart-demo',

    init(context: ModuleContext): void {
      ctx = context;

      const tv = context.getNode('SM_TV');
      if (tv) {
        const mesh = tv as THREE.Mesh;
        const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as
          | THREE.MeshStandardMaterial
          | undefined;
        if (mat && 'emissive' in mat) tvMaterial = mat;
      }

      // 占位场景里的室内补光没有名字，这里按类型找第一盏点光源
      context.scene.traverse((obj) => {
        if (!lampA && (obj as THREE.PointLight).isPointLight) {
          lampA = obj as THREE.PointLight;
        }
      });

      bus.emit('metrics:update', { key: 'indoor_temp', value: 24.5, unit: '°C' });
    },

    onMode(mode: SceneMode): void {
      switch (mode) {
        case 'movie':
          if (tvMaterial) tvMaterial.emissiveIntensity = 2.6;
          if (lampA) lampA.intensity = 3;
          break;
        case 'sleep':
          if (tvMaterial) tvMaterial.emissiveIntensity = 0;
          if (lampA) lampA.intensity = 1.5;
          break;
        case 'away':
          if (tvMaterial) tvMaterial.emissiveIntensity = 0.2;
          if (lampA) lampA.intensity = 0;
          break;
        case 'home':
        default:
          if (tvMaterial) tvMaterial.emissiveIntensity = DEFAULT_EMISSIVE;
          if (lampA) lampA.intensity = DEFAULT_LAMP;
          break;
      }
    },

    onTick(dt: number): void {
      // 观影模式下做一点屏幕亮度呼吸，证明 onTick 生效
      if (tvMaterial && tvMaterial.emissiveIntensity > 2) {
        flicker += dt * 3.2;
        tvMaterial.emissiveIntensity = 2.6 + Math.sin(flicker) * 0.25;
      }
    },

    dispose(): void {
      if (tvMaterial) tvMaterial.emissiveIntensity = DEFAULT_EMISSIVE;
      if (lampA) lampA.intensity = DEFAULT_LAMP;
      tvMaterial = null;
      lampA = null;
      ctx = null;
    },
  };
}
