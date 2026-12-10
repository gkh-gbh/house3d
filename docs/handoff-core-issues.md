# 交给 1 号的核心问题与事件契约清单

> 来源：5 号 UI 阶段一验收
>
> 分支：`feat/ui`
>
> 当前状态：`public/assets/manifest.json` 的 `models` 为空，页面回退到 `src/scene/PlaceholderHouse.ts` 的程序化占位场景。
>
> **2026-12-09 更新：** 1 号 `feat/core` @ `4677791` 已修复本文第一~四节的全部问题，并把 9 个反向控制事件补进 `CONTRACT.md` v0.5 与 `src/core/EventBus.ts`。本文保留为问题档案，复验方法见 `CORE-UPDATE.md` §4。
>
> **2026-12-10 更新：** 新增第五节，记录用户实测发现的剖面联动与第一人称指针锁问题，均归 1 号处理；5 号只完成了 UI 状态灯移除与文案提示。

---

## 一、渲染 / 场景问题（已全部修复）

> 状态：1 号 @ `4677791` 已按本清单修复，`scripts/smoke.mjs` 43 项断言通过。以下保留原始分析与建议，便于 2 号接入真实 glb 后对照复验。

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

## 二、EventBus 反向控制事件（已全部登记，CONTRACT v0.5）

1 号 @ `4677791` 已在 `src/core/EventBus.ts` 登记下列全部事件，`uiBridge.ts` 已切换为「总线优先」：已登记事件直接 `bus.emit`，`main.ts` 注入的本地回调仅保留用于 UI 状态同步（重复调用在 core 侧均有幂等早退）。

- `camera:preset`（UI → core）✅
- `mode:set`（3 → all）✅
- `section:set` 仍是 core → UI 的完成通知，UI 发起切换用 `section:request` ✅

| 事件 | payload | 用途 | 消费方 |
|---|---|---|---|
| `section:request` | `{ level: SectionLevel }` | 请求切换剖面；`section:set` 为完成回执 | `Section` |
| `fpv:set` | `{ enabled: boolean }` | 第一人称开关 | `CameraRig` |
| `camera:mode` | `{ mode: 'orbit' \| 'free' \| 'visit' }` | 三档相机（轨道 / 自由漫游 / 参观） | `CameraRig` |
| `view:interior-walls` | `{ hidden: boolean }` | 隐藏内墙（参观模式） | `CameraRig` |
| `env:sun-elevation` | `{ deg: number }` | 太阳高度角 | `Environment` |
| `env:interaction` | `{ active: boolean }` | 拖动开始/结束（成对，阴影降分辨率实时跟手） | `Environment` |
| `quality:set` | `{ quality: 'high' \| 'low' }` | 现场画质降档 | `Engine` + `Environment` |
| `interaction:trigger` | `{ module, action, data? }` | 抽屉按钮触发 3/4 号模块 | `ModuleHost` |
| `ui:panel` | `{ tab, open }` | 3/4 号触发交互后自动打开对应 Tab | `Hud`（`bus.on`） |

> 3/4 号模块实现 `onAction(action, data)` 后，`interaction:trigger` 即可直接驱动；未注册模块时 `ModuleHost` 只打印一条 warn。

---

## 三、需要 2 号注意的资产问题

- 真实 glb 接入前，在 Blender 里检查家具 AABB 是否相交，尤其是床/衣柜、沙发/茶几；
- `manifest.json` 自动校验只能检查文件体积、JSON 合法性、相对路径和文件存在性，**查不出穿模**；
- 导出后建议用「主卧 / 次卧」预设视点做一次肉眼验收；
- 预设视点的中文显示名已由 5 号在 `src/ui/Hud.ts` 内做映射（`overview → 整体鸟瞰`、`bedroom1 → 主卧`…），**`manifest.json` 不需要新增 `label` 字段**；若后续结构大改新增 `bedroom3`、`kitchen` 等 name，UI 会按词根自动拼出「卧室 3」「厨房」，未知 name 原样显示。

---

## 四、验收标准（1 号侧 2~5 项已完成，等待 2 号 glb 接入后复验）

1. 两个卧室的衣柜与床不再相交（真实 glb 接入后由 2 号保证）；
2. 选中任意可拾取物体时，只有当前物体高亮，其他物体颜色不变；✅（写时复制，smoke 9 项）
3. 拖动太阳滑块时阴影实时跟手，低角度阴影清晰；✅（1024² 实时更新 + IBL 联动）
4. `uiBridge.ts` 已改为总线优先，本地回调只用于 UI 状态同步；✅
5. `npx tsc --noEmit` 与 `npm run build` 零报错；✅（2026-12-10 合并后复验）

---

## 五、2026-12-10 用户实测新增问题（待 1 号处理）

### 1. 剖面「隐藏南墙」会连带隐藏屋顶

**归属：** 1 号（`src/core/Section.ts`）。

**现象：**

- 顶栏点「隐藏南墙」后，屋顶和南墙同时消失；
- UI 按钮本身只请求 `section:request { level: 'no-wall' }`，没有额外操作屋顶。

**根因：**

`Section.setLevel()` 把 `no-wall` 当作「非 full 状态」处理：

- 动画结束回调中无条件执行 `if (this.roof) this.roof.visible = false`；
- 如果屋顶已经不可见，早退分支也直接按 `level !== 'no-wall'` 设置南墙显隐；
- 因此当前 `no-wall` 的真实语义是「隐藏屋顶 + 南墙」，与按钮文案不一致。

**期望：**

屋顶与南墙应能独立控制。建议二选一：

- **A. 保持三档，但修正语义**：`no-wall` 只隐藏 `SEC_Wall_South`，屋顶保持可见；如需「屋顶 + 南墙」再新增第四档。
- **B. 改为独立开关**：`section:request` 载荷改为 `{ roof: boolean; southWall: boolean }`，同步更新 `SectionLevel`、`EventBus`、`CONTRACT.md` 与 UI。

**UI 侧已做：**

- 移除顶栏剖面按钮右侧的绿色状态灯；
- 当前状态只通过对应按钮的 `is-active` 高亮表达；
- 「隐藏南墙」的 tooltip 已注明当前 core 会连带隐藏屋顶，待 1 号修复后恢复为独立文案。

**2026-12-10 补充需求（用户确认）：**

- 「隐藏屋顶」和「隐藏南墙」必须是两个独立开关，可以同时生效；
- 两者同时隐藏时，两个按钮同时高亮；
- 点击已经发亮的按钮会直接反转状态：按钮变灰，并恢复对应构件；
- 两者都灰 = 完整显示，不需要额外的「完整」状态按钮。

**建议的契约扩展（4 态，改动最小）：**

```ts
export type SectionLevel = 'full' | 'no-roof' | 'no-wall' | 'no-roof-no-wall';
```

对应关系：

| 状态 | 屋顶 | 南墙 | UI |
|---|---|---|---|
| `full` | 显示 | 显示 | 两个按钮都灰 |
| `no-roof` | 隐藏 | 显示 | 只亮「隐藏屋顶」 |
| `no-wall` | 显示 | 隐藏 | 只亮「隐藏南墙」 |
| `no-roof-no-wall` | 隐藏 | 隐藏 | 两个按钮同时亮 |

`Section.setLevel()` 需要按上表分别设置 `SEC_Roof` / `SEC_Wall_South` 的可见性；`section:set` 回执仍返回同一个 `SectionLevel`。如果 1 号更倾向独立布尔载荷，也可以改成 `{ roof: boolean; southWall: boolean }`，但需要同步 `CONTRACT.md`、`EventBus.ts` 和 UI。

> 5 号当前**暂不**把 UI 改成双开关，因为向现有 core 发送不存在的 level 会导致状态不一致；等 4 态契约落地后，UI 再一次性切换为「两个独立开关 + 同时高亮 + 点击反转」。

---

### 2. 第一人称锁定鼠标后无法退出，且 FPV 定位模糊

**归属：** 1 号（`src/core/CameraRig.ts`）。

**现象：**

- 非第一人称下也能用 WASD 平移、空格上升、Shift 下降，轨道视角不再锁定焦点；
- 进入第一人称后鼠标被 Pointer Lock 锁定，移动鼠标会持续旋转视角；
- 按 `Esc` 无法稳定退出第一人称，严重时完全卡在 FPV；
- 第一人称的 `free` 模式还允许空格 / Shift 升降，与「沉浸式参观」定位冲突。

**根因（按代码定位）：**

1. **Pointer Lock 事件绑错目标**：`bindInputEvents()` 与 `dispose()` 都把 `pointerlockchange` 绑在 `this.canvas` 上，但该事件由 `document` 派发。浏览器按 `Esc` 释放指针锁后，`onPointerLockChange` 不会触发，`mode` 仍停留在 `free` / `visit`。
2. **Esc 被浏览器优先消费**：Pointer Lock 激活时 `Esc` 先用于释放鼠标锁，页面 `keydown` 不一定收到；释放后若没有 `document` 级兜底，就会表现为「视角不动但仍是第一人称」。
3. **轨道模式可自由漫游**：`stepOrbitPan()` 中 `readMoveDirection()` + `readVerticalAxis()` 会平移 `orbit.target`，空格 / Shift 直接升降，破坏了「轨道锁定焦点」的预期。
4. **FPV 有两种模式**：`free` 可用空格 / Shift 飞升，`visit` 才固定视高并启用墙体碰撞，用户无法从 UI 区分两者。

**建议修复：**

- 把 `pointerlockchange` / `pointerlockerror` 监听改到 `document`，释放锁时强制 `setMode('orbit')` 并同步 UI；
- `Esc` 处理无条件 `setMode('orbit')`，并在 `dispose` 时确保释放指针锁；
- 轨道模式移除空格 / Shift / WASD 的自由漫游，只保留围绕焦点的旋转、缩放和平移；
- 第一人称只保留一个「地面参观」模式：固定眼高约 `1.6m`，禁用空格 / Shift 升降，始终启用墙体碰撞；
- 如仍需自由飞行，建议单独做成调试开关，不要混在第一人称里。

**验收标准：**

1. 任意状态下按 `Esc` 都能退出第一人称，鼠标锁释放，视角不再跟随鼠标；
2. 非第一人称下 WASD / 空格 / Shift 不再移动相机；
3. 第一人称下无法通过空格 / Shift 改变高度，始终贴地；
4. 退出后顶栏「第一人称」按钮高亮状态与实际相机模式一致。