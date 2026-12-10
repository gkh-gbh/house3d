# 接口契约 v0.4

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
| `COL_` | 参观模式的不可见碰撞体 | `COL_EntryLeft` | 岗位 1 / 2 |
| `LGT_` | 灯光锚点（空物体） | `LGT_Ceiling_Living` | 岗位 3 |
| `SEC_` | **剖面分组** | `SEC_Roof`、`SEC_Wall_South` | **岗位 1** |
| `FX_` | 特效挂点（空物体） | `FX_Chimney_Smoke` | 岗位 4 |
| `M_` | 材质 | `M_Wood_Oak` | 岗位 2 |

> `SEC_` 是唯一被代码"按名字直接找"的前缀，改名前必须通知岗位 1。

### 2.2 层级

```
Scene
├─ House
│  ├─ SEC_Roof            ← 屋顶开关
│  ├─ SEC_Wall_Exterior
│  ├─ SEC_Wall_South      ← 南墙开关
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
| 原点 | 场景地坪中心为 `[0, 0, 0]`，地基和室外地面可低于地坪。物件以底面中心为原点，几何缩放需在导出前应用 | 原点和单位用于对齐预设、碰撞盒与交互挂点 |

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
    { "name": "living", "pos": [0, 1.75, -0.5], "target": [-5.4, 1.25, -2.75] },
    { "name": "cutaway", "pos": [6, 15, -12], "target": [-1, 0, 0] }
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
| `models[].animated` | 建议 | 需要自动播放待机动画的填 true，内嵌循环片段命名为 `Idle` |
| `presets` | ✔ | 至少 4 个；`name` 与 UI 按钮一一对应 |
| `rooms` | 建议 | 岗位 4 做温湿度热力图时按房间包围盒铺 shader |

**兼容性要求**：单个模型加载失败不能炸整个场景（`Assets.ts` 已做 try/catch），
所以 `models` 可分别列住宅、人物和独立资产。若住宅主体加载失败，保留已加载的资产并补上占位建筑。

---

## 四、事件总线

```ts
import { bus } from './core/EventBus';
bus.emit('section:request', { level: 'no-roof' });
bus.on('pick:object', ({ name, userData }) => { /* ... */ });
```

### 4.1 方向规则（v0.2 新增，最容易出错的地方）

事件分两类，**方向不能混**：

| 类别 | 方向 | 语义 | 例子 |
|---|---|---|---|
| **请求** | UI / 模块 → core | "我想要……"，由 core 执行 | `section:request`、`fpv:set`、`quality:set` |
| **通知** | core → UI | "已经做完了"，UI 只更新界面 | `section:set`、`scene:ready`、`pick:object` |

> **典型错误**：UI 直接 `emit('section:set')` 只会让按钮样式变化，`Section` 根本不会动。
> 因为它发的是"完成回执"而不是"请求"。要切剖面必须发 `section:request`。

### 4.2 事件表

| 事件 | 方向 | payload | 谁发 | 谁收 |
|---|---|---|---|---|
| `asset:progress` | core → UI | `{ url, loaded, total }` | 岗位 1 | 岗位 5 |
| `scene:ready` | core → all | `{ manifest }` | 岗位 1 | 3 / 4 / 5 |
| `section:set` | core → UI | `{ level }`（**完成回执**） | 岗位 1 | 岗位 5 |
| `pick:object` | core → UI | `{ name, userData }`（取消时 name=null） | 岗位 1 | 岗位 5 |
| `perf:stats` | core → UI | `{ fps, low1, calls, triangles }` | 岗位 1 | 岗位 5 |
| `metrics:update` | 4 → UI | `{ key, value, unit? }` | 岗位 4 | 岗位 5 |
| `camera:preset` | UI → core | `{ name }` | 岗位 5 | 岗位 1（CameraRig） |
| **`camera:mode`** | UI → core | `{ mode: 'orbit' \| 'visit' }` | 岗位 5 | 岗位 1（CameraRig） |
| **`view:interior-walls`** | UI → core | `{ hidden: boolean }` | 岗位 5 | 岗位 1（CameraRig） |
| **`section:request`** | UI → core | `{ level }` | 岗位 5 | 岗位 1（Section） |
| **`fpv:set`** | UI → core | `{ enabled: boolean }` | 岗位 5 | 岗位 1（CameraRig） |
| **`env:sun-elevation`** | UI → core | `{ deg: number }` | 岗位 5 | 岗位 1（Environment） |
| **`env:interaction`** | UI → core | `{ active: boolean }`（必须成对） | 岗位 5 | 岗位 1（Environment） |
| **`quality:set`** | UI → core | `{ quality: 'high' \| 'low' }` | 岗位 5 | 岗位 1（Engine + Environment） |
| `mode:set` | 3 → all | `{ mode: 'home'\|'movie'\|'sleep'\|'away' }` | 岗位 3 | 1 / 4 / 5 |
| **`interaction:trigger`** | UI → 3/4 | `{ module, action, data? }` | 岗位 5 | 岗位 1 转发给 3/4 模块 |
| **`ui:panel`** | 3/4 → UI | `{ tab, open: boolean }` | 岗位 3/4 | 岗位 5 |

加粗的 9 条是反向控制事件，均已登记进 `src/core/EventBus.ts`，
并在对应 core 类内部完成订阅（不经过 `main.ts`）：

| 事件 | 接收方 | 落地位置 |
|---|---|---|
| `section:request` | `Section` 构造函数 | `core/Section.ts` |
| `fpv:set` | `CameraRig` 构造函数 | `core/CameraRig.ts` |
| `env:sun-elevation` / `env:interaction` / `quality:set` | `setupEnvironment` 返回值内 | `core/Environment.ts` |
| `quality:set` | `Engine` 构造函数 | `core/Engine.ts` |
| `interaction:trigger` | `ModuleHost` 构造函数 | `core/ModuleHost.ts` |
| `camera:mode` / `view:interior-walls` | `CameraRig` 构造函数 | `core/CameraRig.ts` |

> `ui:panel` 只登记、core 内无订阅者 —— 它的收发双方都是 UI 侧，core 只负责让类型检查通过。

### 4.3 相机模式与快捷键

| 模式 | 进入方式 | 特点 | 墙体碰撞 |
|---|---|---|---|
| `orbit` | 默认 / `Esc` 退出参观 | 鼠标绕焦点旋转、平移，滚轮缩放 | 无 |
| `visit` | 顶栏「第一人称」/ `V` | 第一人称地面参观，固定视高 1.60 m | 有 |

| 快捷键 | 作用 |
|---|---|
| `Esc` | 退出参观并释放鼠标 |
| `V` | 进入 / 退出参观 |
| `WASD` / 方向键 | 参观时沿地面移动 |
| `Ctrl` | 参观时加速 |
| `H` | 隐藏 / 显示内墙（隐藏时保留半透明线框标位） |

轨道模式由鼠标控制。参观模式以鼠标转向，`空格` 和 `Shift` 不改变高度。

正式住宅使用 `COL_` 节点。空物体的 `extras.halfExtents` 数组按 glTF 的 X、Y、Z 依次记录三个半长（米），以节点局部原点为中心。也可导出 `COL_` 网格并使用它的世界包围盒。碰撞体归入对应墙组，门洞两侧分别设盒，墙组隐藏时停用其碰撞。缺少碰撞体时，使用各段 `SM_Wall*` 网格的世界包围盒。

浏览器释放指针锁时通过 `document.pointerlockchange` 回到轨道。若浏览器拒绝刚退出后的重新锁定，点击画布可再次请求。

**新增事件必须同时改这个表和 `src/core/EventBus.ts`**，否则 TS 编译不过（这是故意的）。

### 4.4 剖面状态

| `SectionLevel` | 屋顶 | 南墙 |
|---|---|---|
| `full` | 显示 | 显示 |
| `no-roof` | 隐藏 | 显示 |
| `no-wall` | 显示 | 隐藏 |
| `no-roof-no-wall` | 隐藏 | 隐藏 |

`section:request` 同步设置两个构件组的可见性，随后发出 `section:set`。UI 按回执显示两个开关的状态。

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

    // v0.2 新增（可选）：UI 抽屉按钮触发的一次性动作
    onAction(action, data) {
      // 例：action === 'start-smoke' → 打开烟雾粒子
      console.log('收到动作', action, data);
    },

    onTick(dt, elapsed) { /* 每帧，dt 单位秒 */ },

    dispose() { /* ★ 必须释放自己创建的 geometry/material/texture */ },
  };
}
```

`onAction` 的路由规则（v0.2 新增）：

- UI 发 `bus.emit('interaction:trigger', { module: 'safety', action: 'start-smoke', data: {...} })`
- `ModuleHost` 按 `module` 找到已注册模块，调用它的 `onAction(action, data)`
- **可选实现**：模块不实现 `onAction` 时，`ModuleHost` 只打一条 `warn` 并返回 `false`，不会崩
- `action` 字符串由 3/4 号自己定义，**必须写进各自模块文件顶部的注释里**，方便 5 号对接

`ModuleContext` 提供的能力（**只给这些，不给更多**）：

```ts
interface ModuleContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  getNode(name: string): THREE.Object3D | undefined;
  setSection(level: SectionLevel): void;
  flyTo(preset: string): void;
}
```

注册方式（`main.ts` 里已经有一行示例）：

```ts
await host.register(createSmartDemoModule());
```

---

## 六、已知冲突点与提前约定（★ 这几条最容易炸）

### 冲突 1：时间滑块动态采光 × 阴影性能（v0.2 已修复）

**现象**：岗位 4 的"时间滑块"会让太阳角度每帧变，太阳一动阴影贴图就要重算。
2048² 阴影图在核显上重算一次 3–6 ms，加上主场景渲染容易跌破 25 fps。

**v0.1 的做法有缺陷**：拖动时直接 `shadowMap.autoUpdate = false`（彻底冻结），
表现为"拖到高角度仍保留低角度的长影子，松手才突变"，
再加上低角度太阳太暗（5° 时只有 0.69），阴影几乎看不见，观感很差。

**v0.2 约定**（已实现，岗位 4 直接用，不要自己再写一套）：

```ts
bus.emit('env:interaction', { active: true });   // 拖动开始
bus.emit('env:sun-elevation', { deg });          // 拖动过程中，可以每帧发
bus.emit('env:interaction', { active: false });  // 拖动结束
```

- 拖动开始时阴影贴图降到 **1024²**，但**继续每帧更新** → 阴影跟着滑块走；
- 松手恢复到 **2048²**，并强制重算一次；
- `quality:set` 为 `low` 时，稳态分辨率也降到 1024²（现场保命）；
- 低角度强度下限从 0.5 抬到 **1.0**，环境光同步压暗，长阴影可辨认。

> 实现细节（面试/答辩可能会问）：只改 `shadow.mapSize` 不会生效，
> three 只在 `shadow.map === null` 时才按新尺寸重建渲染目标，
> 所以必须先 `dispose()` 旧贴图并置空。见 `core/Environment.ts` 的 `setShadowMapSize`。

### 冲突 2：剖面切换 × 阴影

**现象**：Three.js 的 `clippingPlanes` 只作用于片元着色器的颜色输出，
**阴影贴图仍然按完整几何计算**，所以裁剪掉的屋顶还会投影。

**约定**。剖面使用 `Section.ts` 的分组显隐，绘制、投影和墙体碰撞按组更新。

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

### 冲突 6：共享材质 × 任何"只改单个物体外观"的需求（v0.2 新增）

**现象**：占位场景里枕头和墙体共用 `mats.wall`、两张床共用 `mats.fabric2`、
茶几和椅子共用 `mats.wood`。如果直接改 `mesh.material.emissive` 做高亮，
所有共用该材质的物体一起变蓝。

**规则（全员适用，不只是拾取）**：

> **任何"只改某一个物体外观"的需求，都必须先 clone 材质再改，绝不能在共享材质上原地改。**

现成工具：`core/highlight.ts` 的 `applyHighlight()` / `clearHighlightState()`。
还原时**只 dispose 克隆出来的材质，绝不 dispose 贴图** ——
贴图是共享的，dispose 会让所有引用它的物体一起变黑。

### 冲突 7：阴影相机覆盖范围 × 室外物体（v0.3 新增）

**现象**：树有一半落在阴影相机视锥外时，地面会出现**与本体断开的浮空影子**；
角度再高一点，影子又整体消失。看起来像"物理错误"，其实是**几何被裁了一半**。

**原理**：阴影贴图只把落在灯光视锥内的物体画进深度图。
半个物体在里、半个在外 → 只投出半个影子。

**规则**：

> **阴影相机的覆盖半径必须 ≥ 所有投影物的半径**，
> 且要保证"要么整棵进、要么整棵不进"，不能卡在边界上。

`Environment.fitTo()` 现在取：

```
extent = min( max(房子半径 × 1.35, 投影物半径 × 1.05), 房子半径 × 4 )
```

- 房子半径决定主体阴影清晰度；
- `投影物半径` 由 `computeCasterRadius()` 遍历所有 `castShadow` 网格算出；
- 上限 `房子半径 × 4` 防止远处一根杆子把整张阴影图摊薄。

**代价**：本项目从 ±11.4m 扩到 ±23.7m，texel 由 1.12cm 变 2.3cm。
房子阴影锐度略降，但彻底消除"半截影子"。
如果以后要两者兼得，需要上 CSM（级联阴影），成本高，课程作业不建议。

---

## 七、变更记录

| 版本 | 日期 | 变更 |
|---|---|---|
| v0.1 | 12/06 | 初稿：命名规范、manifest、事件表、模块接口、5 个冲突约定 |
| v0.2 | 12/09 | ① 新增 7 个反向控制事件；② `InteractionModule` 增加可选 `onAction`；③ 冲突 1 改为「降分辨率实时阴影」；④ 新增冲突 6（共享材质写时复制）；⑤ 补充"请求 vs 通知"的方向规则 |
| v0.3 | 12/09 | ① 新增 `camera:mode` / `view:interior-walls`；② 三档相机模式（orbit / free / visit）与快捷键；③ 冲突 7（阴影覆盖范围）；④ 太阳光照曲线加入 `environmentIntensity`；⑤ 天空太阳示意圆盘 |
| v0.4 | 12/10 | 即时四态剖面、轨道和地面参观两种相机、门洞碰撞、正式资产的 `Idle` 动画与户型剖视预设 |

---

