import * as THREE from 'three';

/* ============================================================
 * 程序化占位场景：单层两室一厅（12m × 10m，层高 3.0m）
 *
 * 为什么要有这个文件：
 *   岗位 2 的 Blender 资产不可能在第 1 天就位。没有占位场景，
 *   岗位 3/4/5 全部无法开工，整组会被"等资产"堵死。
 *   有了它，所有链路（加载、相机、阴影、剖面、拾取、模块挂载）
 *   当天就能跑通；2 号的 glb 到了，只换 manifest 就行，代码零改动。
 *
 * 几何尺寸刻意用真实米制，方便和最终资产对齐。
 * ============================================================ */

const W = 12;   // X 方向总宽
const D = 10;   // Z 方向总深
const H = 3.0;  // 层高
const T = 0.2;  // 墙体厚度

interface Ctx {
  house: THREE.Group;
  pickId: number;
}

function makeMaterials() {
  return {
    wall: new THREE.MeshStandardMaterial({ color: 0xf1ece4, roughness: 0.92, metalness: 0.0 }),
    floor: new THREE.MeshStandardMaterial({ color: 0xd8cdbd, roughness: 0.82, metalness: 0.0 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x8f959c, roughness: 0.78, metalness: 0.05 }),
    wood: new THREE.MeshStandardMaterial({ color: 0xb1855a, roughness: 0.65, metalness: 0.0 }),
    darkWood: new THREE.MeshStandardMaterial({ color: 0x7a5636, roughness: 0.7, metalness: 0.0 }),
    fabric: new THREE.MeshStandardMaterial({ color: 0x5a7ea8, roughness: 0.95, metalness: 0.0 }),
    fabric2: new THREE.MeshStandardMaterial({ color: 0xc9b18c, roughness: 0.95, metalness: 0.0 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.35, metalness: 0.85 }),
    screen: new THREE.MeshStandardMaterial({
      color: 0x0b0f14,
      roughness: 0.25,
      metalness: 0.1,
      emissive: new THREE.Color(0x1a3550),
      emissiveIntensity: 0.6,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xbfe4f5,
      roughness: 0.08,
      metalness: 0.0,
      transparent: true,
      opacity: 0.28,
    }),
    ground: new THREE.MeshStandardMaterial({ color: 0x7c9a68, roughness: 1.0, metalness: 0.0 }),
    path: new THREE.MeshStandardMaterial({ color: 0xb9b3a8, roughness: 0.95, metalness: 0.0 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xd3a07c, roughness: 0.7, metalness: 0.0 }),
    cloth: new THREE.MeshStandardMaterial({ color: 0x3f5568, roughness: 0.9, metalness: 0.0 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x6b4f38, roughness: 0.95, metalness: 0.0 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x4a7a45, roughness: 0.95, metalness: 0.0 }),
  };
}

type Mats = ReturnType<typeof makeMaterials>;

/** 造一个盒子网格并设置好名字、阴影开关 */
function box(
  w: number, h: number, d: number,
  mat: THREE.Material,
  name: string,
  x = 0, y = 0, z = 0,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 家具：标记为可拾取，供 Picker 使用 */
function furniture(mesh: THREE.Mesh, ctx: Ctx, category = 'furniture'): THREE.Mesh {
  mesh.userData = {
    pickable: true,
    category,
    id: `${mesh.name}_${ctx.pickId++}`,
    label: mesh.name.replace(/^SM_/, '').replace(/_/g, ' '),
  };
  return mesh;
}

export function buildPlaceholderHouse(): THREE.Group {
  const mats = makeMaterials();
  const root = new THREE.Group();
  root.name = 'PlaceholderHouse';

  const ctx: Ctx = { house: root, pickId: 1 };

  /* ---------------- 地面与室外环境 ---------------- */
  // 300×300：相机在第三人称低角度时，地面边缘不会露出"世界尽头"
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), mats.ground);
  ground.name = 'SM_Ground';
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.21;
  ground.receiveShadow = true;
  // 标记为“不参与包围盒计算”：否则 90×90 的地面会把阴影相机撑爆
  ground.userData = { ignoreBounds: true };
  root.add(ground);

  // 入户小径
  const path = box(2.0, 0.06, 7, mats.path, 'SM_Path', 0, -0.18, 8.5);
  path.userData = { ignoreBounds: true };
  root.add(path);

  // 行道树（重复几何 → 后面可以换成 InstancedMesh，见 README 优化清单）
  const treePositions: Array<[number, number]> = [
    [-14, 6], [-16, -4], [15, 7], [16, -6], [-15, -14], [14, 15],
  ];
  for (let i = 0; i < treePositions.length; i++) {
    const [tx, tz] = treePositions[i];
    const tree = new THREE.Group();
    tree.name = `SM_Tree_${i + 1}`;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 2.2, 8), mats.trunk);
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.4, 10), mats.leaf);
    crown.position.y = 3.6;
    crown.castShadow = true;
    tree.add(trunk, crown);
    tree.position.set(tx, -0.2, tz);
    tree.userData = { ignoreBounds: true };
    root.add(tree);
  }

  /* ---------------- 楼板 ---------------- */
  const floorGroup = new THREE.Group();
  floorGroup.name = 'SEC_Floor';
  floorGroup.add(box(W + 0.4, 0.2, D + 0.4, mats.floor, 'SM_Floor_Slab', 0, -0.1, 0));
  root.add(floorGroup);

  /* ---------------- 外墙（北/西/东）---------------- */
  const extWalls = new THREE.Group();
  extWalls.name = 'SEC_Wall_Exterior';
  extWalls.add(box(W, H, T, mats.wall, 'SM_Wall_North', 0, H / 2, -D / 2));
  extWalls.add(box(T, H, D, mats.wall, 'SM_Wall_West', -W / 2, H / 2, 0));
  extWalls.add(box(T, H, D, mats.wall, 'SM_Wall_East', W / 2, H / 2, 0));
  root.add(extWalls);

  /* ---------------- 南墙（带入户门洞，独立分组便于剖面隐藏）---------------- */
  const southWall = new THREE.Group();
  southWall.name = 'SEC_Wall_South';
  const doorHalf = 0.7;
  const sideWidth = (W - doorHalf * 2) / 2;
  southWall.add(
    box(sideWidth, H, T, mats.wall, 'SM_Wall_South_Left', -(doorHalf + sideWidth / 2), H / 2, D / 2),
  );
  southWall.add(
    box(sideWidth, H, T, mats.wall, 'SM_Wall_South_Right', doorHalf + sideWidth / 2, H / 2, D / 2),
  );
  // 门洞上方的过梁
  southWall.add(
    box(doorHalf * 2, 0.9, T, mats.wall, 'SM_Wall_South_Lintel', 0, H - 0.45, D / 2),
  );
  root.add(southWall);

  /* ---------------- 内墙：分出两室一厅 ---------------- */
  const innerWalls = new THREE.Group();
  innerWalls.name = 'SEC_Wall_Interior';

  // 纵向墙 X = 0.5，把房子分成"西侧客厅 / 东侧两间卧室"，中间留 1.2m 门洞
  const wallX = 0.5;
  innerWalls.add(box(0.15, H, 4.4, mats.wall, 'SM_Wall_Inner_V_North', wallX, H / 2, -2.8));
  innerWalls.add(box(0.15, H, 4.4, mats.wall, 'SM_Wall_Inner_V_South', wallX, H / 2, 2.8));

  // 横向墙 Z = 0，把东侧分成两间卧室，中间留 1m 门洞
  innerWalls.add(box(2.3, H, 0.15, mats.wall, 'SM_Wall_Inner_H_West', 1.65, H / 2, 0));
  innerWalls.add(box(2.2, H, 0.15, mats.wall, 'SM_Wall_Inner_H_East', 4.9, H / 2, 0));
  root.add(innerWalls);

  /* ---------------- 屋顶（剖面切换的主要对象）---------------- */
  const roof = new THREE.Group();
  roof.name = 'SEC_Roof';
  roof.add(box(W + 0.6, 0.3, D + 0.6, mats.roof, 'SM_Roof_Slab', 0, H + 0.15, 0));

  const pH = 0.45; // 女儿墙高
  const pY = H + 0.3 + pH / 2;
  roof.add(box(W + 0.6, pH, 0.2, mats.roof, 'SM_Parapet_N', 0, pY, -(D / 2 + 0.2)));
  roof.add(box(W + 0.6, pH, 0.2, mats.roof, 'SM_Parapet_S', 0, pY, D / 2 + 0.2));
  roof.add(box(0.2, pH, D + 0.6, mats.roof, 'SM_Parapet_W', -(W / 2 + 0.2), pY, 0));
  roof.add(box(0.2, pH, D + 0.6, mats.roof, 'SM_Parapet_E', W / 2 + 0.2, pY, 0));
  root.add(roof);

  /* ---------------- 窗户（贴在墙面外侧，占位用）---------------- */
  const winY = 1.65;
  const panes: Array<[number, number, number]> = [
    [-4.0, -D / 2 - 0.01, 0], // 北墙
    [4.0, -D / 2 - 0.01, 0],
    [-W / 2 - 0.01, 1.0, 1],  // 西墙
    [-W / 2 - 0.01, -2.6, 1],
    [W / 2 + 0.01, 2.0, 1],   // 东墙
    [W / 2 + 0.01, -2.0, 1],
  ];
  for (let i = 0; i < panes.length; i++) {
    const [a, b, rot] = panes[i];
    // rot=0 是南北向的墙（法线沿 Z），rot=1 是东西向的墙（法线沿 X）
    const pw = rot === 0 ? 1.6 : 0.08;
    const pd = rot === 0 ? 0.08 : 1.6;
    const pane = new THREE.Mesh(new THREE.BoxGeometry(pw, 1.25, pd), mats.glass);
    pane.name = `SM_Window_${i + 1}`;
    pane.position.set(a, winY, b);
    root.add(pane);
  }

  /* ---------------- 家具（5 类以上独立物体）---------------- */
  const furnitureGroup = new THREE.Group();
  furnitureGroup.name = 'Furniture';

  // 客厅：沙发 + 茶几 + 电视 + 餐桌椅
  const sofa = box(2.6, 0.75, 0.95, mats.fabric, 'SM_Sofa', -3.8, 0.375, 3.4);
  const sofaBack = box(2.6, 0.55, 0.22, mats.fabric, 'SM_Sofa_Back', -3.8, 0.95, 3.82);
  const coffee = box(1.25, 0.42, 0.72, mats.wood, 'SM_CoffeeTable', -3.8, 0.21, 2.0);
  const tv = box(0.12, 0.78, 1.4, mats.screen, 'SM_TV', -5.75, 1.15, 3.4);
  const dining = box(1.7, 0.75, 0.95, mats.darkWood, 'SM_DiningTable', -2.2, 0.375, -3.2);
  furnitureGroup.add(
    furniture(sofa, ctx), furniture(sofaBack, ctx), furniture(coffee, ctx),
    furniture(tv, ctx, 'appliance'), furniture(dining, ctx),
  );

  for (let i = 0; i < 2; i++) {
    const chair = box(0.46, 0.9, 0.46, mats.wood, `SM_Chair_${i + 1}`,
      -2.2 + (i === 0 ? -0.95 : 0.95), 0.45, -3.2);
    furnitureGroup.add(furniture(chair, ctx));
  }

  // 主卧（Z < 0）
  const bed1 = box(1.9, 0.45, 2.1, mats.fabric2, 'SM_Bed_1', 3.5, 0.225, -3.3);
  const pillow1 = box(1.5, 0.16, 0.5, mats.wall, 'SM_Pillow_1', 3.5, 0.53, -4.15);
  const wardrobe1 = box(1.7, 2.1, 0.6, mats.wood, 'SM_Wardrobe_1', 4.9, 1.05, -3.3);
  furnitureGroup.add(furniture(bed1, ctx), furniture(pillow1, ctx), furniture(wardrobe1, ctx));

  // 次卧（Z > 0）
  const bed2 = box(1.9, 0.45, 2.1, mats.fabric2, 'SM_Bed_2', 3.5, 0.225, 3.3);
  const pillow2 = box(1.5, 0.16, 0.5, mats.wall, 'SM_Pillow_2', 3.5, 0.53, 4.15);
  const wardrobe2 = box(1.7, 2.1, 0.6, mats.wood, 'SM_Wardrobe_2', 4.9, 1.05, 3.3);
  furnitureGroup.add(furniture(bed2, ctx), furniture(pillow2, ctx), furniture(wardrobe2, ctx));

  root.add(furnitureGroup);

  /* ---------------- 真人角色（占位：最终必须换成 Mixamo 真人模型）---------------- */
  const character = new THREE.Group();
  character.name = 'SK_Resident_Male';
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.85, 6, 12), mats.cloth);
  body.position.y = 0.705;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), mats.skin);
  head.position.y = 1.5;
  head.castShadow = true;
  character.add(body, head);
  character.position.set(-1.2, 0, 0.8);
  character.rotation.y = Math.PI * 0.85;
  character.userData = { pickable: true, category: 'character', label: 'resident' };
  root.add(character);

  /* ---------------- 室内补光（不投影，成本很低）---------------- */
  const lampA = new THREE.PointLight(0xffe6c4, 12, 14, 2);
  lampA.position.set(-3.0, 2.7, 0);
  const lampB = new THREE.PointLight(0xffe6c4, 10, 12, 2);
  lampB.position.set(3.2, 2.7, 2.2);
  root.add(lampA, lampB);

  return root;
}
