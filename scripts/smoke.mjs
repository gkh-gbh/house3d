// 运行时自检：不依赖打包器，直接用 Node 跑 three 的场景构建逻辑。
// 用途：在没有浏览器/构建环境时，验证占位场景能正确构建、节点命名齐全。
// 运行：node scripts/smoke.mjs
import * as THREE from 'three';
import { buildPlaceholderHouse } from '../src/scene/PlaceholderHouse.ts';
import { computeBounds } from '../src/core/Bounds.ts';

const root = buildPlaceholderHouse();
const box = new THREE.Box3().setFromObject(root);
const focus = computeBounds(root);

let meshes = 0;
let lights = 0;
const names = [];
root.traverse((o) => {
  if (o.isMesh) meshes++;
  if (o.isLight) lights++;
  if (o.name) names.push(o.name);
});

console.log('=== 场景图自检 ===');
console.log('根节点子对象:', root.children.length);
console.log('网格数:', meshes, '| 灯光数:', lights);
console.log('包围盒 min:', box.min.toArray().map((v) => +v.toFixed(2)));
console.log('包围盒 max:', box.max.toArray().map((v) => +v.toFixed(2)));

const required = ['SEC_Roof', 'SEC_Wall_South', 'SEC_Wall_Exterior', 'SK_Resident_Male', 'SM_Sofa'];
let ok = true;
for (const n of required) {
  const found = !!root.getObjectByName(n);
  if (!found) ok = false;
  console.log(`节点 ${n}: ${found ? 'OK' : 'MISSING'}`);
}

const pickable = [];
root.traverse((o) => {
  if (o.userData?.pickable) pickable.push(o.name || o.type);
});

console.log('可拾取对象:', pickable.length);
const secPrefix = names.filter((n) => n.startsWith('SEC_'));
console.log('剖面分组:', secPrefix.join(', '));

// 断言：房子尺寸应在 10~20 米量级（含室外树木/地面，包围盒会更大）
const size = new THREE.Vector3();
box.getSize(size);
console.log('整体尺寸(米):', size.toArray().map((v) => +v.toFixed(2)));

// 关注区域（排除地面/树木），决定阴影贴图像素密度
const focusSize = new THREE.Vector3();
focus.getSize(focusSize);
console.log('关注区尺寸(米):', focusSize.toArray().map((v) => +v.toFixed(2)));
const focusOk = focusSize.x > 10 && focusSize.x < 20 && focusSize.y > 3 && focusSize.y < 8;
if (!focusOk) {
  console.error('❌ 关注区域包围盒异常：地面/树木可能没被 ignoreBounds 排除');
  process.exit(1);
}

if (!ok || meshes < 30 || pickable.length < 8) {
  console.error('\n❌ 自检未通过');
  process.exit(1);
}
console.log('\n✅ 自检通过');
