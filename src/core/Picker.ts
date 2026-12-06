import * as THREE from 'three';
import { bus } from './EventBus';

/* ============================================================
 * 对象拾取（Raycast）
 *
 * 两个必须处理的工程细节：
 *  1. 区分"点击"和"拖拽"：鼠标拖拽旋转视角时不该触发拾取。
 *     判据：pointerdown → pointerup 之间位移超过 5px 就当作拖拽。
 *  2. NDC 换算：Raycaster 用的是标准化设备坐标 [-1,1]，
 *     需要用 canvas 的 getBoundingClientRect 做归一化。
 * ============================================================ */

const DRAG_THRESHOLD_PX = 5;
const HIGHLIGHT_COLOR = 0x3b82f6;
const HIGHLIGHT_INTENSITY = 0.55;

export class Picker {
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private downAt: { x: number; y: number } | null = null;
  private selected: THREE.Mesh | null = null;
  private originalEmissive = new THREE.Color();
  private originalIntensity = 0;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private camera: THREE.PerspectiveCamera,
    private scene: THREE.Scene,
  ) {
    const el = renderer.domElement;
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointerup', this.onUp);
  }

  dispose(): void {
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onDown);
    el.removeEventListener('pointerup', this.onUp);
    this.clearHighlight();
  }

  private onDown = (e: PointerEvent): void => {
    this.downAt = { x: e.clientX, y: e.clientY };
  };

  private onUp = (e: PointerEvent): void => {
    const down = this.downAt;
    this.downAt = null;
    if (!down) return;

    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (moved > DRAG_THRESHOLD_PX) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );

    this.raycaster.setFromCamera(this.ndc, this.camera);
    // recursive=true 才能命中 Group 内部的子网格
    const hits = this.raycaster
      .intersectObjects(this.scene.children, true)
      .filter((h) => h.object.userData.pickable === true);

    const hit = hits[0]?.object as THREE.Mesh | undefined;

    if (!hit) {
      this.clearHighlight();
      bus.emit('pick:object', { name: null, userData: {} });
      return;
    }

    this.highlight(hit);
    bus.emit('pick:object', {
      name: hit.name,
      userData: hit.userData as Record<string, unknown>,
    });
  };

  private highlight(mesh: THREE.Mesh): void {
    this.clearHighlight();
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as
      | THREE.MeshStandardMaterial
      | undefined;
    if (!mat || !('emissive' in mat)) return;

    this.selected = mesh;
    this.originalEmissive.copy(mat.emissive);
    this.originalIntensity = mat.emissiveIntensity ?? 1;

    mat.emissive.setHex(HIGHLIGHT_COLOR);
    mat.emissiveIntensity = HIGHLIGHT_INTENSITY;
    mat.needsUpdate = true;
  }

  private clearHighlight(): void {
    if (!this.selected) return;
    const mat = (
      Array.isArray(this.selected.material) ? this.selected.material[0] : this.selected.material
    ) as THREE.MeshStandardMaterial | undefined;
    if (mat && 'emissive' in mat) {
      mat.emissive.copy(this.originalEmissive);
      mat.emissiveIntensity = this.originalIntensity;
      mat.needsUpdate = true;
    }
    this.selected = null;
  }
}
