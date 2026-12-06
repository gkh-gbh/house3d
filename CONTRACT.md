# 接口契约 v0.1

---

## 一、岗位边界

| 目录 | 归属 | 其他人 |
|---|---|---|
| `src/core/` | **岗位 1** | 只读，不许改 |
| `src/scene/` | 岗位 2 提需求，岗位 1 改 | 只读 |
| `src/interactions/` | **岗位 3 / 4** | 各自只改自己的文件 |
| `src/ui/` | **岗位 5** | 岗位 1 只提供占位 |
| `public/assets/` | **岗位 2** | 岗位 1 读，岗位 3/4 读 |
| `CONTRACT.md` | 岗位 1 | 提意见走群 |

`interactions/` 与 `ui/` 里 **禁止 import `../core/` 内部实现**。
只允许：

```ts
import * as THREE from 'three';
import type { InteractionModule, ModuleContext, SceneMode } from '../core/types';
import { bus } from '../core/EventBus';
```


---

## 二、节点命名规范

### 2.1 前缀

| 前缀 | 含义 | 示例 | 谁用 |
|---|---|---|---|
| `SM_` | 静态网格 Static Mesh | `SM_Sofa_01` | 所有人 |
| `SK_` | 骨骼网格 Skeletal Mesh | `SK_Resident_Male` | 岗位 3 |
| `COL_` | 碰撞体（不渲染，只给射线用） | `COL_Wall_Living` | 岗位 1 |
| `LGT_` | 灯光锚点（空物体） | `LGT_Ceiling_Living` | 岗位 3 |
| `SEC_` | **剖面分组** | `SEC_Roof`、`SEC_Wall_South` | **岗位 1** |
| `FX_` | 特效挂点（空物体） | `FX_Chimney_Smoke` | 岗位 4 |
| `M_` | 材质 | `M_Wood_Oak` | 岗位 2 |

> `SEC_` 是唯一被代码"按名字直接找"的前缀，改名前必须通知岗位 1。

### 2.2 层级

```
Scene
├─ House
│  ├─ SEC_Roof            ← 剖面一级：整组隐藏
│  ├─ SEC_Wall_Exterior
│  ├─ SEC_Wall_South      ← 剖面二级：整组隐藏
│  ├─ SEC_Wall_Interior
│  └─ SEC_Floor
├─ Furniture
│  ├─ SM_Sofa_01
│  ├─ SM_CoffeeTable_01
│  └─ ...
├─ Characters
│  └─ SK_Resident_Male
└─ Environment
   ├─ SM_Tree_01
   └─ FX_...
```

### 2.3 单位与坐标（三条，写死不许改）

| 项 | 约定 | 为什么 |
|---|---|---|
| 单位 | **1 单位 = 1 米**，Blender 场景 Unit Scale 保持 1.0 | 阴影相机拟合、第一人称视高、FOV 计算全部基于米 |
| 朝向 | **+Y 向上**（glTF 导出时保持默认的 `+Y Up` 勾选） | Three.js 相机 up 是 +Y，改了就整个场景躺着 |
| 原点 | 物体 **底面中心**；缩放必须 `Ctrl+A → Scale` 应用掉 | 未应用的缩放会让包围盒和碰撞体全错 |

### 2.4 userData（会写进 glTF 的 `extras`，Three.js 加载后自动变 `mesh.userData`）

```json
{
  "pickable": true,
  "category": "furniture",
  "label": "布艺沙发",
  "castShadow": true,
  "receiveShadow": true
}
```

- `pickable: true` → 可被鼠标拾取。**不给就不响应点击**，这是"哪些该点"的唯一开关。
- `label` → 点击后在 UI 上显示的中文名（岗位 5 直接用）。
- `castShadow: false` → 小物件（书本、杯子）别投影，省阴影贴图开销。

---

## 三、资产清单 `manifest.json`

路径：`public/assets/manifest.json`。**这是加载器唯一读的文件**，代码零硬编码。

```json
{
  "version": "1.0",
  "unit": "meter",
  "up": "Y",
  "models": [
    {
      "id": "house_main",
      "url": "./assets/models/house.glb",
      "bounds": { "min": [-6, 0, -5], "max": [6, 3.2, 5] },
      "animated": false
    },
    {
      "id": "resident",
      "url": "./assets/models/resident.glb",
      "animated": true
    }
  ],
  "env": { "hdri": "./assets/env/sky_2k.hdr" },
  "presets": [
    { "name": "overview", "pos": [17, 11, 19], "target": [0, 1.2, 0] },
    { "name": "living", "pos": [0.1, 1.62, 3.1], "target": [-4.6, 1.1, 3.4] }
  ],
  "rooms": [
    { "id": "living", "min": [-6, 0, -5], "max": [0.5, 3.0, 5] }
  ]
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `models[].url` | ✔ | 相对路径（`./assets/...`），**不要写绝对路径**，子路径部署会 404 |
| `models[].bounds` | 建议 | 不填就用实际包围盒算 |
| `models[].animated` | 建议 | 带骨骼动画的填 true |
| `presets` | ✔ | 至少 4 个；`name` 与 UI 按钮一一对应 |
| `rooms` | 建议 | 岗位 4 做温湿度热力图时按房间包围盒铺 shader |

**兼容性要求**：单个模型加载失败不能炸整个场景（`Assets.ts` 已做 try/catch），
所以 `models` 里可以安全地列多个文件，坏一个少一个。

---

## 四、事件总线

```ts
import { bus } from './core/EventBus';
bus.emit('mode:set', { mode: 'movie' });
bus.on('pick:object', ({ name, userData }) => { /* ... */ });
```

| 事件 | 方向 | payload | 谁发 | 谁收 |
|---|---|---|---|---|
| `asset:progress` | core → UI | `{ url, loaded, total }` | 岗位 1 | 岗位 5 |
| `scene:ready` | core → all | `{ manifest }` | 岗位 1 | 3 / 4 / 5 |
| `camera:preset` | UI → core | `{ name }` | 岗位 5 | 岗位 1 |
| `section:set` | core → UI | `{ level }` | 岗位 1 | 岗位 5 |
| `pick:object` | core → UI | `{ name, userData }`（取消时 name=null） | 岗位 1 | 岗位 5 |
| `mode:set` | 3 → all | `{ mode: 'home'\|'movie'\|'sleep'\|'away' }` | 岗位 3 | 岗位 1/4/5 |
| `metrics:update` | 4 → UI | `{ key, value, unit? }` | 岗位 4 | 岗位 5 |
| `perf:stats` | core → UI | `{ fps, low1, calls, triangles }` | 岗位 1 | 岗位 5 |

**新增事件必须同时改这个表和 `src/core/EventBus.ts`**，否则 TS 编译不过（这是故意的）。

---

## 五、交互模块接口

岗位 3/4 的每个模块实现下面的接口，在 `src/interactions/index.ts` 里导出：

```ts
import type { InteractionModule, ModuleContext, SceneMode } from '../core/types';

export function createSafetyModule(): InteractionModule {
  let ctx: ModuleContext | null = null;

  return {
    id: 'safety',                          // 唯一，重复注册会被拒绝

    init(context) {                        // 场景就绪后调用一次
      ctx = context;
      const alarm = context.getNode('SM_Alarm_01');
    },

    onMode(mode) { /* 回家/观影/睡眠/离家 */ },

    onTick(dt, elapsed) { /* 每帧，dt 单位秒 */ },

    dispose() { /* ★ 必须释放自己创建的 geometry/material/texture */ },
  };
}
```

`ModuleContext` 提供的能力（**只给这些，不给更多**）：

```ts
interface ModuleContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  getNode(name: string): THREE.Object3D | undefined;
  setSection(level: 'full' | 'no-roof' | 'no-wall'): void;
  flyTo(preset: string): void;
}
```

注册方式（`main.ts` 里已经有一行示例）：

```ts
await host.register(createSmartDemoModule());
```

---

## 六、已知冲突点与提前约定（★ 这几条最容易炸）

### 冲突 1：时间滑块动态采光 × 阴影性能

**现象**：岗位 4 的"时间滑块"会让太阳角度每帧变，太阳一动阴影贴图就要重算。
2048² 阴影图在核显上重算一次 3–6 ms，加上主场景渲染直接跌破 25 fps。

**约定**（已在 `Environment.ts` 实现好，岗位 4 直接用）：

```ts
env.beginInteraction();   // 拖动开始：冻结阴影贴图更新
env.setSunElevation(deg); // 拖动过程中：只改光方向，不重算阴影
env.endInteraction();     // 松手：补算一次阴影
```

### 冲突 2：剖面切换 × 阴影

**现象**：Three.js 的 `clippingPlanes` 只作用于片元着色器的颜色输出，
**阴影贴图仍然按完整几何计算**，所以裁剪掉的屋顶还会投影。

**约定**：剖面稳态用 **分组显隐**（`visible = false` 会同时影响阴影收集），
裁剪平面只用于 0.6 秒的过渡动画。这条已在 `Section.ts` 实现，岗位 4 别自己再写一套。

### 冲突 3：拾取 × 拖拽

**现象**：用户拖拽旋转视角时抬手，会误触发拾取，弹出莫名其妙的物体信息。

**约定**：位移 > 5px 判定为拖拽，不拾取。已在 `Picker.ts` 实现。

### 冲突 4：4K 屏像素比

**现象**：同学用 4K 显示器演示，`devicePixelRatio = 2`，渲染面积是 1080p 的 4 倍，核显掉到 12 fps。

**约定**：像素比上限 1.75，且提供 `?quality=low` 全局降档（现场保命用）。

### 冲突 5：屋顶光伏 / 通风流线的挂点

岗位 4 需要在屋顶铺光伏板、在室内画通风流线。
**约定**：岗位 2 在屋顶和每个房间放 `FX_` 空物体作为锚点，
岗位 4 用 `getNode('FX_Roof_PV_01')` 取，**不要在代码里写死坐标**。

---

