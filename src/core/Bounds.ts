import * as THREE from 'three';

/* ============================================================
 * 关注区域包围盒
 *
 * 为什么不能用 Box3.setFromObject：
 *   它会把 90×90 米的地面、行道树、远景山体全部算进去，
 *   包围盒从 12 米变成 90 米。阴影贴图是固定分辨率（2048²），
 *   像素密度直接差 7 倍，阴影边缘会糊成马赛克。
 *
 * 约定：地面/树木/远景这类超大物体，在资产里打
 *   userData.ignoreBounds = true
 * 本函数会跳过整棵子树。
 * ============================================================ */

export function computeBounds(root: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();

  const walk = (obj: THREE.Object3D): void => {
    if (obj.userData?.ignoreBounds === true) return; // 整棵子树跳过

    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      if (mesh.geometry.boundingBox) {
        tmp.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
        box.union(tmp);
      }
    }
    for (const child of obj.children) walk(child);
  };

  root.updateWorldMatrix(true, true);
  walk(root);

  // 兜底：万一所有对象都被排除了，给一个合理默认值
  if (box.isEmpty()) {
    box.set(new THREE.Vector3(-6, 0, -5), new THREE.Vector3(6, 3, 5));
  }
  return box;
}

/**
 * 所有「会投影」的网格，相对于 center 的最大水平半径。
 *
 * 为什么需要它：阴影相机只把**落在视锥内**的物体画进阴影贴图。
 * 如果某个投影物一半在视锥内、一半在外，地面就会得到"半截影子"
 * （表现为一团和本体断开的浮空阴影，违反物理直觉）。
 * 所以覆盖范围必须 >= 所有投影物的半径。
 */
export function computeCasterRadius(root: THREE.Object3D, center: THREE.Vector3): number {
  let maxRadius = 0;
  const tmp = new THREE.Box3();

  root.updateWorldMatrix(true, true);
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.castShadow) return;

    tmp.setFromObject(mesh);
    if (tmp.isEmpty()) return;

    for (const x of [tmp.min.x, tmp.max.x]) {
      for (const z of [tmp.min.z, tmp.max.z]) {
        const r = Math.hypot(x - center.x, z - center.z);
        if (r > maxRadius) maxRadius = r;
      }
    }
  });

  return maxRadius;
}
