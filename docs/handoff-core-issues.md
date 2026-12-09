# 交给 1 号的核心问题与事件契约清单

> 来源：5 号 UI 阶段一验收
>
> 分支：`feat/ui`
>
> 当前状态：`public/assets/manifest.json` 的 `models` 为空，页面回退到 `src/scene/PlaceholderHouse.ts` 的程序化占位场景。

---

## 一、需要 1 号修复的渲染 / 场景问题

### 1. 占位场景衣柜与床穿模

**归属：** 1 号（`src/scene/PlaceholderHouse.ts`）；真实 glb 接入后同类问题归 2 号在 Blender 内修正。

**现象：**

- 主卧 `SM_Wardrobe_1` 与 `SM_Bed_1` 相交；
- 次卧 `SM_Wardrobe_2` 与 `SM_Bed_2` 相交。

**数据定位：**

| 物体 | 中心 | 尺寸 | 实际 X 范围 |
|---|---|---|---|
| `SM_Bed_1` | `x=3.5` | 宽 `1.9` | `2.55 ~ 4.45` |
| `SM_Wardrobe_1` | `x=4.9` | 宽 `1.7` | `4.05 ~ 5.75` |

两者在 `x=4.05 ~ 4.45` 重叠 **0.4m**，且 `z` 中心同为 `-3.3`，深度方向也包含；次卧 `z=3.3` 同理。

**建议：**

- 将主卧衣柜改到 `z ≈ -1.8`，次卧衣柜改到 `z ≈ +1.8`，与床的 `z` 范围留出约 0.15m 间隙；
- 或重新排布家具，保证家具 AABB 不相交。

---

### 2. 拾取高亮串到同材质物体

**归属：** 1 号（`src/core/Picker.ts`）。

**现象：**

- 选中枕头时，所有使用 `mats.wall` 的墙体一起变淡蓝；
- 选中一张床时，两张床一起变蓝；
- 选中木家具时，茶几/椅子等同材质物体一起变蓝；
- UI 标签仍显示最近点击的物体，说明 `pick:object` 事件本身正常。

**根因：**

`Picker.highlight()` 直接修改 `mesh.material` 的 `emissive`：

```ts
mat.emissive.setHex(HIGHLIGHT_COLOR);
mat.emissiveIntensity = HIGHLIGHT_INTENSITY;
```

而占位场景的材质是共享实例：

- 枕头与墙体共用 `mats.wall`；
- 两张床共用 `mats.fabric2`；
- 茶几、椅子共用 `mats.wood`；
- 沙发与靠背共用 `mats.fabric`。

**建议：**

高亮时做材质写时复制，只改当前网格：

```ts
this.originalMaterial = mesh.material;
this.highlightMaterial = Array.isArray(mesh.material)
  ? mesh.material.map((m) => m.clone())
  : mesh.material.clone();
mesh.material = this.highlightMaterial;
// 对 clone 材质设置 emissive
```

清除高亮时还原原始材质并 dispose clone（不要 dispose 共享贴图）。也可以改用 `OutlinePass` / `BoxHelper`。

> 仅给枕头换独立材质不能根治；真实 glb 中只要存在共享材质仍会复现。

---

### 3. 太阳高度角拖动时阴影冻结 / 低角度阴影过弱

**归属：** 1 号（`src/core/Environment.ts`）；4 号后续做时间滑块时复用同一套 API，需要一起约定。

**现象：**

- 拖动滑块时强度/颜色实时变化，但阴影形状保持不变；
- 从低角度拉到高角度不松手，会保留低角度时的狭长影子，同时强度变强；
- 松手瞬间阴影按新太阳位置重算，长影子突然消失，造成“角度松手才变”的错觉；
- 低角度时 `sun.intensity` 约 `0.69`（5°），阴影很淡，进一步加重误判。

**根因：**

- `beginInteraction()` 执行 `renderer.shadowMap.autoUpdate = false`；
- `setSunElevation()` 实时修改太阳位置、颜色、强度；
- `endInteraction()` 才恢复 `autoUpdate` 并补算阴影。

**建议方案（三选一，推荐 A）：**

- **A. 拖动期间低分辨率实时阴影**：`beginInteraction()` 将 `sun.shadow.mapSize` 临时降到 512/1024，允许阴影每帧更新；松手恢复 2048 并 `needsUpdate = true`。
- **B. 节流更新**：拖动期间每 80–120ms 手动 `renderer.shadowMap.needsUpdate = true`；`?quality=low` 时仍完全冻结。
- **C. 冻结期间不改变强度/颜色**：只做方向预览，松手统一更新；交互响应较差。

同时建议提高低角度太阳强度下限（当前 `0.5 + 2.3 * (deg / 60)`，5° 仅 0.69），或降低低角度时的环境光占比，保证长阴影可辨认。

**契约同步：** 修改后需更新 `CONTRACT.md` 冲突 1，并通知 4 号。

---

### 4. 第一人称从室外进入会“瞬移”进屋

**归属：** 1 号（`src/core/CameraRig.ts`）。

**复现：**

1. 默认视点为 `overview`（相机 `[17, 11, 19]`，在屋外）；
2. 直接切换到第一人称（顶栏「第一人称」或空格键），此时画面仍停在屋外；
3. 按任意方向键（W/A/S/D/方向键），相机瞬间跳到室内边界。

**根因：**

`setFpv(true)` 只把 `camera.position.y` 设为 `EYE_HEIGHT`，不校验水平位置；随后 `stepFpv()` 每帧无条件执行：

```ts
this.camera.position.x = THREE.MathUtils.clamp(this.camera.position.x, min.x + 0.4, max.x - 0.4);
this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z, min.z + 0.4, max.z - 0.4);
```

`bounds` 是房屋包围盒（`main.ts` 中 `computeBounds(root)`，不含地面/树），所以室外坐标在第一次按键时被夹到墙边，表现为瞬移。

**建议（推荐 A）：**

- **A. 进入时先落到合法起点**：`setFpv(true)` 检测当前位置是否在 `bounds` 内；若在室外，先补间/直接落到入口或 `living` 预设的室内点，再开启移动。这样“按下方向键才跳”变成“进入第一人称时平滑到位”，不会误操作。
- **B. 放宽移动范围**：保留室外行走能力，把 clamp 范围换成“场景可行走盒”（含庭院/道路），室内碰撞交给 `COL_` 节点；`COL_` 尚未接入前至少不会瞬移。
- **C. 只在已经位于室内时 clamp**：室外不夹取，但需要接受可穿过外墙（演示时观感更差，不推荐）。

同时建议给 `setFpv` 加一行 `console.debug('[CameraRig] FPV 起点', position)`，方便后续排查。

---

## 二、需要 1 号补充的 EventBus 反向控制事件

当前 `src/core/EventBus.ts` 已登记：

- `camera:preset`（UI → core）✅
- `mode:set`（3 → all，方向正确）✅
- `section:set` 是 core → UI 的完成通知，不能作为 UI 反向请求 ❌

阶段一 `src/ui/uiBridge.ts` 暂时走本地回调，1 号补完事件后只需单点替换。

| 建议事件 | payload | 用途 | 当前临时通道 |
|---|---|---|---|
| `section:request` | `{ level: SectionLevel }` | UI 请求切换剖面；与 `section:set` 区分请求/完成 | `main.ts onSection → Section.setLevel()` |
| `fpv:set` | `{ enabled: boolean }` | 第一人称开关 | `main.ts onFpv → CameraRig.setFpv()` |
| `env:sun-elevation` | `{ deg: number }` | 太阳高度角 | `main.ts onSunElevation` |
| `env:interaction` | `{ active: boolean }` | 拖动开始/结束，冻结或降级阴影 | `main.ts onSunDrag` |
| `quality:set` | `{ quality: 'high' \| 'low' }` | 现场画质降档 | `main.ts onQuality` |
| `interaction:trigger` | `{ module: 'safety' \| 'comfort' \| 'green' \| 'smart', action: string, data?: object }` | 阶段二抽屉按钮触发 3/4 号模块 | `uiBridge.onModuleAction` |
| `ui:panel` | `{ tab: ..., open: boolean }` | 3/4 号触发交互后自动打开对应 Tab | `uiBridge.onOpenPanel` |

新增事件必须同时修改 `CONTRACT.md` 与 `src/core/EventBus.ts`，否则 TypeScript 编译不通过。

---

## 三、需要 2 号注意的资产问题

- 真实 glb 接入前，在 Blender 里检查家具 AABB 是否相交，尤其是床/衣柜、沙发/茶几；
- `manifest.json` 自动校验只能检查文件体积、JSON 合法性、相对路径和文件存在性，**查不出穿模**；
- 导出后建议用「主卧 / 次卧」预设视点做一次肉眼验收；
- 预设视点的中文显示名已由 5 号在 `src/ui/Hud.ts` 内做映射（`overview → 整体鸟瞰`、`bedroom1 → 主卧`…），**`manifest.json` 不需要新增 `label` 字段**；若后续结构大改新增 `bedroom3`、`kitchen` 等 name，UI 会按词根自动拼出「卧室 3」「厨房」，未知 name 原样显示。

---

## 四、验收标准

1. 两个卧室的衣柜与床不再相交；
2. 选中任意可拾取物体时，只有当前物体高亮，其他物体颜色不变；
3. 拖动太阳滑块时阴影跟手，或 UI 明确提示“松手更新阴影”，且低角度阴影可见；
4. 上述 EventBus 事件登记后，`uiBridge.ts` 中的本地回调可替换为 `bus.emit`，UI 无需改组件；
5. `npx tsc --noEmit` 与 `npm run build` 零报错。