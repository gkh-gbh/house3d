# 渲染底座更新说明（1 号 · 岗位 core）

> 基线：GitHub `main` @ `e098fa7`（PR #2「阶段二业务面板与 ECharts」之后）
> 改动范围：**18 个文件**（13 修改 + 5 新增），全部在 `src/core/`、`src/scene/`、`scripts/`、`CONTRACT.md`
> **未改动**：`src/ui/**`、`docs/**`、`src/main.ts`、`src/interactions/**`、`public/**`

---

## 1. 改动清单

### 修改（13）

| 文件 | 内容 |
|---|---|
| `src/core/EventBus.ts` | 新增 9 个反向控制事件，按「请求 / 通知」分组 |
| `src/core/types.ts` | 新增 `CameraMode`、`InteractionModuleKey`；`InteractionModule.onAction`（可选） |
| `src/core/Bounds.ts` | 新增 `computeCasterRadius()`：算所有投影物的最大半径 |
| `src/core/Environment.ts` | 太阳示意圆盘、阴影覆盖范围动态计算、IBL 联动、事件订阅 |
| `src/core/CameraRig.ts` | 三档相机、键位重映射、碰撞、内墙隐藏、轨道限制、落地过渡 |
| `src/core/Engine.ts` | 订阅 `quality:set`，负责 `applyQuality` + `resize` |
| `src/core/Section.ts` | 订阅 `section:request` |
| `src/core/ModuleHost.ts` | 订阅 `interaction:trigger`，新增 `trigger()` 路由 |
| `src/core/Picker.ts` | 改为写时复制高亮（不再污染共享材质） |
| `src/core/Renderer.ts` | 像素比上限 1.75 → **1.25** |
| `src/scene/PlaceholderHouse.ts` | 地面 90×90 → **300×300** |
| `scripts/smoke.mjs` | 回归测试扩到 **43 项** |
| `CONTRACT.md` | 升到 v0.5：事件表、键位、冲突 1/6/7 |

### 新增（5）

| 文件 | 作用 |
|---|---|
| `src/core/highlight.ts` | 高亮纯逻辑（写时复制），可单测 |
| `src/core/SunLighting.ts` | 太阳高度角 → 光照参数（纯函数，可单测） |
| `src/core/collision.ts` | 圆 vs 轴对齐盒的碰撞推出（纯函数，可单测） |
| `src/core/SceneRef.ts` | 场景引用桥接（**临时方案**，见 §6） |
| `CORE-UPDATE.md` | 本文档 |

---

## 2. 修复项逐条

### 2.1 拾取高亮串到同材质物体

- **现象**：点枕头，所有共用 `mats.wall` 的墙一起变蓝；两张床一起亮。
- **根因**：`Picker` 直接改 `mesh.material.emissive`，而材质是共享实例。
- **改法**：写时复制——clone 材质挂到当前网格，只改克隆体；还原时放回原材质并 `dispose()` 克隆体。
- **注意**：**只 dispose 材质，绝不 dispose 贴图**（贴图共享，dispose 会让所有物体变黑）。
- **验证**：`smoke` 中 9 项断言，含"共用材质的另一个网格不受影响"。

### 2.2 拖动太阳时阴影冻结 / 低角度阴影过淡

- **现象**：拖动滑块强度在变、阴影不变，松手才突变；5° 时几乎看不见影子。
- **根因**：① `shadowMap.autoUpdate=false` 彻底冻结；② 环境贴图（IBL）亮度恒定，太阳一弱就把阴影"填亮"。
- **改法**：
  - 拖动时阴影贴图降到 **1024²** 但**继续每帧更新**（跟手），松手恢复 2048²；
  - 新增 `scene.environmentIntensity` 随高度角 0.55 → 1.0；
  - 太阳强度下限 0.5 → **1.0**（5° 时由 0.69 提到 1.03）。
- **验证**：`smoke` 中 8 项光照曲线断言。

### 2.3 树影在 47°–67° 断开、高温消失

- **现象**：地面出现与树断开的一团影子；角度再高影子完全消失；房子阴影正常。
- **根因**：阴影相机只覆盖房子（±11.4m），树在 **15–20.5m**，处于边界上被"裁一半"。
  阴影贴图只记录视锥内物体，半个物体会投出半截影子。
- **改法**：覆盖范围改为动态计算
  ```
  extent = min( max(房子半径×1.35, 投影物半径×1.05), 房子半径×4 )
  ```
  本项目实测：房子 8.47m、投影物 22.59m → **±23.72m**，texel **2.32cm**（原 1.12cm）。
- **代价**：房子阴影锐度略降（这是消除"半截影子"的必要代价）。
- **验证**：探针逐角度扫描 2°–88°，确认无"部分裁剪"的物体；`smoke` 断言覆盖范围 ≥ 投影物半径。

### 2.4 天空缺少太阳示意

- **改法**：新增 `FX_SunDisk`（Sprite + 径向渐变贴图，1 次 draw call），位置跟随太阳方向，
  颜色随高度角由橙变白，`depthTest` 开启所以能被房子正确遮挡。
- **提示**：若以后接入自带太阳的 HDRI，可 `env.sunDisk.visible = false` 关闭。

### 2.5 第三人称透到地底 / 无法 WASD / 第一人称被关在屋里

| 问题 | 改法 |
|---|---|
| 透视到地底 | `target.y` 夹到 [0.25, 12]、`camera.y ≥ 0.4`、`maxPolarAngle` 86.4°、地面扩到 300×300 |
| 第三人称无 WASD | 新增 `stepOrbitPan()`：平移相机 + 轨道中心，Ctrl 加速 |
| 第一人称被关在屋内 | 活动范围由"房屋包围盒"改为 `WORLD_LIMIT = ±60m` |

> 第 3 项同时消除了 `docs/handoff-core-issues.md` 里记录的「第一人称室外瞬移进屋」问题。

### 2.6 参观模式 + 隐藏内墙（新增功能）

- **三档相机**：`orbit`（第三人称）/ `free`（自由漫游，可穿墙）/ `visit`（参观，有碰撞）。
- **参观模式**：固定视高 **1.60m**、半径 0.3m 的圆 vs 墙体包围盒逐帧推出，门洞可正常通行。
- **隐藏内墙**：`H` 键隐藏 `SEC_Wall_Interior`，原位保留半透明蓝色线框标位置；外墙保留。
- **碰撞数据**：优先 `COL_*` 节点；没有则按 `SM_Wall*` 自动算包围盒。

### 2.7 键位重映射

| 键 | 作用 |
|---|---|
| `Esc` | 第一人称 ↔ 第三人称 |
| `V` | 第一人称内部：自由漫游 ↔ 参观模式 |
| `空格` | 视角上升 |
| 左 `Shift` | 视角下降 |
| `WASD` / 方向键 | 水平移动 |
| `Ctrl` | 加速 |
| `H` | 隐藏 / 显示内墙 |

> 原「按住 Alt 释放鼠标」已**删除**：改用浏览器原生 `Esc` 释放指针锁。
> 代价：`Esc` 退出后约 1.25s 内浏览器可能拒绝重新加锁，点一下画布即可恢复。

### 2.8 性能

- 像素比上限 **1.75 → 1.25**：1080p 下渲染像素 635 万 → 约 324 万（**少 49%**）。
- 实测场景规模：**51 网格 / 1,698 三角面 / 44 投影物 / 95 draw call（主 51 + 阴影 44）**。
  瓶颈在**像素填充**而非面数。

---

## 3. 事件契约（新增 9 个）

| 事件 | 方向 | payload |
|---|---|---|
| `section:request` | UI → core | `{ level }`（`section:set` 仍为完成回执） |
| `fpv:set` | UI → core | `{ enabled }` |
| `camera:mode` | UI → core | `{ mode: 'orbit' \| 'free' \| 'visit' }` |
| `view:interior-walls` | UI → core | `{ hidden: boolean }` |
| `env:sun-elevation` | UI → core | `{ deg }` |
| `env:interaction` | UI → core | `{ active }`（必须成对） |
| `quality:set` | UI → core | `{ quality: 'high' \| 'low' }` |
| `interaction:trigger` | UI → 3/4 | `{ module, action, data? }` |
| `ui:panel` | 3/4 → UI | `{ tab, open }` |

`InteractionModule` 新增**可选**方法：

```ts
onAction?(action: string, data?: Record<string, unknown>): void;
```

不实现也不会报错，`ModuleHost` 只打一条 warn。

---

## 4. 验收方法

```bash
npm run dev
# 或先 npm run build 再 npm run serve
```

| 验收点 | 预期 |
|---|---|
| 点枕头 / 点一张床 | 只有当前物体变蓝 |
| 拖太阳滑块 | 影子跟手；拉到 5° 长影子清晰可辨 |
| 太阳角度 0°–88° 全程 | 树影不断开、不消失 |
| 天空 | 有太阳圆盘，位置随角度移动 |
| 第三人称 | WASD 可平移；压到最低角度不会钻到地底 |
| `Esc` | 进出第一人称（从高空平滑落到视高，0.4s） |
| `V` | 切到参观模式，走向墙壁会被挡住 |
| `H` | 内墙消失并留下蓝色线框 |
| 右上角 HUD | draw calls ≈ 95、triangles ≈ 1.7k |

自动化验证：

```bash
node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json   # 0 错误
node scripts/smoke.mjs                                            # 43 项全过
```

---

## 5. 已知限制

1. **参观模式碰撞精度**：真实 glb 需要 2 号导出 `COL_*` 碰撞体，否则退回按墙体网格自动算包围盒。
2. **`Esc` 指针锁冷却**：退出后约 1.25s 内可能无法重新进入第一人称，点画布可恢复（浏览器限制）。
3. **阴影锐度**：覆盖范围从 ±11.4m 扩到 ±23.7m，texel 由 1.12cm 变 2.32cm，房子阴影略微变软。
4. **界面文案与键位不一致**：`src/ui/Hud.ts` 与 `comfortPanel.ts` 仍写着"空格进入第一人称"、
   "拖动时阴影冻结，松手补算"，均已过期。按分工由 5 号更新（1 号未改 `src/ui/`）。
5. **`SceneRef.ts` 是临时桥接**：`CameraRig` 需要 scene 才能做内墙隐藏与碰撞，
   但 `main.ts` 不在 1 号可改范围，只能由 `setupEnvironment` 全局登记。
   若 `main.ts` 后续可改，应改为显式注入。
6. **构建未在本机验证**：`vite build` 依赖的 esbuild 需要子进程，在受限环境被拦截；
   已通过 `tsc --noEmit`（0 错误）与 43 项 Node 回归测试验证，请在本地跑一次 `npm run build`。

---

## 6. 给其他岗位的待办

| 岗位 | 事项 |
|---|---|
| **5 号** | ① 更新过期文案（空格键位、阴影策略）；② 可用 `camera:mode` / `view:interior-walls` 做模式按钮；③ `uiBridge` 里 7 处本地回调可改为 `bus.emit(...)`（事件已登记） |
| **2 号** | ① 导出 `COL_*` 碰撞体（参观模式依赖）；② 家具 AABB 不穿模（床/衣柜） |
| **3 号** | 实现 `onAction(action, data)` 以响应 `interaction:trigger` |
| **4 号** | 时间滑块改用 `env:interaction` + `env:sun-elevation`，不要自己写冻结逻辑 |

---

## 7. 变更记录

| 版本 | 要点 |
|---|---|
| v0.2 | 拾取写时复制；阴影降分辨率实时更新；7 个反向事件；`onAction` |
| v0.3 | 三档相机；参观模式与碰撞；内墙隐藏；太阳圆盘；阴影覆盖动态计算 |
| v0.4 | 键位重映射（Esc 切换、空格/Shift 升降）；删除 Alt |
| v0.5 | 参观视高 1.60m；像素比 1.25；第一人称下落过渡 |
