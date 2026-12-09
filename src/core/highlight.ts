import * as THREE from 'three';

/* ============================================================
 * 单物体高亮（写时复制 / copy-on-write）
 *
 * 为什么不能直接改 mesh.material.emissive：
 *   3D 场景里材质是**共享实例**。占位场景里枕头和墙体共用 mats.wall、
 *   两张床共用 mats.fabric2、茶几和椅子共用 mats.wood；
 *   真实 glb 更普遍（Blender 里同一个材质会被多个物体引用）。
 *   直接改 emissive 会一次性点亮所有共用该材质的物体。
 *
 * 解法：把材质 clone 一份挂到当前网格上，只改克隆体；
 *   还原时把原材质放回去，并 dispose 克隆体。
 *
 * ★ dispose 只针对材质本身，绝不 dispose 它引用的贴图 ——
 *   贴图是共享的，一旦 dispose 会让所有物体变黑。
 *
 * 这个文件刻意不 import EventBus / DOM，方便在 Node 里做回归测试。
 * ============================================================ */

const HIGHLIGHT_COLOR = 0x3b82f6;
const HIGHLIGHT_INTENSITY = 0.55;

/** 一次高亮的完整现场，还原时需要它 */
export interface HighlightState {
  mesh: THREE.Mesh;
  /** 网格原本的材质引用（可能是数组），必须原样放回 */
  original: THREE.Material | THREE.Material[];
  /** 本次创建的克隆体，还原时依次 dispose */
  clones: THREE.Material[];
}

function canHighlight(material: THREE.Material): boolean {
  return 'emissive' in (material as THREE.MeshStandardMaterial);
}

/**
 * 给单个网格加高亮。
 * @returns 还原所需的状态；若该网格的材质没有 emissive 通道则返回 null（不改动任何东西）。
 */
export function applyHighlight(mesh: THREE.Mesh): HighlightState | null {
  const source = mesh.material;
  if (!source) return null;

  const list = Array.isArray(source) ? source : [source];
  if (!list.some((m) => m && canHighlight(m))) return null;

  const clones = list.map((m) => {
    const clone = m.clone();
    clone.name = m.name ? `${m.name}__highlight` : 'highlight';
    const std = clone as THREE.MeshStandardMaterial;
    if (canHighlight(clone)) {
      std.emissive.setHex(HIGHLIGHT_COLOR);
      std.emissiveIntensity = HIGHLIGHT_INTENSITY;
    }
    return clone;
  });

  mesh.material = Array.isArray(source) ? clones : clones[0];
  return { mesh, original: source, clones };
}

/** 还原材质并释放克隆体（不动共享贴图） */
export function clearHighlightState(state: HighlightState): void {
  state.mesh.material = state.original;
  for (const clone of state.clones) clone.dispose();
  state.clones.length = 0;
}
