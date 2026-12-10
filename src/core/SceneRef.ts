import type * as THREE from 'three';

/* ============================================================
 * 场景引用（过渡方案）
 *
 * 背景：CameraRig 需要拿到 scene 才能做「内墙隐藏」和「墙体碰撞」，
 * 但 main.ts 的构造签名是 `new CameraRig(camera, canvas, presets, bounds)`，
 * 而 main.ts 不在岗位 1 的可改范围内（见 AGENTS.md）。
 *
 * 做法：setupEnvironment(renderer, scene, hdri) 本来就拿得到 scene，
 * 在那里登记一次；CameraRig 在需要时惰性取用。
 *
 * ⚠️ 这是**临时桥接**，不是一个好设计（隐式全局）。
 * 一旦 main.ts 可改，应改为显式注入：`new CameraRig(..., { scene })`。
 * ============================================================ */

let sceneRef: THREE.Scene | null = null;

export function bindScene(scene: THREE.Scene): void {
  sceneRef = scene;
}

export function getBoundScene(): THREE.Scene | null {
  return sceneRef;
}
