# 好房子 · 三维可视化底座（岗位 1）

计算机图形学课程大作业二的**渲染底座与架构**代码。
目标：让岗位 2/3/4/5 能在同一套骨架上并行开发，不用互相等。

---

## 一、30 秒跑起来

```bash
cd house3d
npm install
npm run dev          # 打开 http://localhost:5173
```

**第一次打开就能看到完整的单层两室一厅**，不需要任何外部资产 ——
场景是 `src/scene/PlaceholderHouse.ts` 用代码程序化生成的。

> 如果 `npm install` 因为网络/权限失败，先单独执行
> `npm i three mitt` 和 `npm i -D vite typescript @types/three`。

### 演示/答辩用

```bash
npm run build
npm run serve        # 起在 8080 端口，可离线演示
```

**绝对不要双击 `dist/index.html` 打开**。`file://` 协议下浏览器会拦截
`fetch`，glb / hdr 全部加载失败（控制台报 CORS）。必须走 HTTP 服务。

---

## 二、现在能做什么（对照评分点）

| 评分要求 | 状态 | 代码位置 |
|---|---|---|
| 场景加载与解析（glTF/Draco/KTX2） | ✅ | `core/Assets.ts` |
| 漫游（第一人称 WASD） | ✅ | `core/CameraRig.ts` |
| 旋转 / 缩放 / 平移 | ✅ | OrbitControls |
| 预设视点（5 个，平滑补间） | ✅ | `core/CameraRig.ts` |
| 对象拾取 + 高亮 | ✅ | `core/Picker.ts` |
| HDRI 环境光（IBL） | ✅ | `core/Environment.ts` |
| 主光 + 阴影层次 | ✅ | `core/Environment.ts` |
| 屋顶/外墙分层剖面切换 | ✅ | `core/Section.ts` |
| 帧率/绘制调用实时监控 | ✅ | `core/Perf.ts` |
| 画质降档（现场保命） | ✅ | `?quality=low` 或面板按钮 |
| 四大交互模块挂载 | ✅ 接口就绪 | `core/ModuleHost.ts` + `interactions/_template.ts` |

### 快捷键

| 操作 | 效果 |
|---|---|
| `空格` | 进出第一人称 |
| `W A S D` / 方向键 | 第一人称移动 |
| `Shift` | 加速 |
| 鼠标 | 转视角 / 轨道旋转 / 滚轮缩放 |
| `Esc` | 退出第一人称 |
| 左键点击物体 | 拾取并高亮，右上角显示名称 |

### URL 参数

| 参数 | 作用 |
|---|---|
| `?quality=low` | 强制低画质（像素比 1），现场救急用 |

---

## 三、目录结构

```
house3d/
├─ CONTRACT.md              ★ 接口契约（发给全组，冻结前随便改）
├─ PAPERS.md                ★ 大作业一：4 篇文献 + 笔记模板
├─ public/
│  ├─ assets/
│  │  ├─ manifest.json      资产清单：加载器唯一输入
│  │  ├─ models/            岗位 2 导出的 glb 放这里
│  │  └─ env/               HDRI（含下载指引 README）
│  ├─ draco/                Draco 解码器（从 node_modules 拷）
│  └─ basis/                KTX2 转码器
├─ scripts/smoke.mjs        无浏览器自检（node scripts/smoke.mjs）
└─ src/
   ├─ core/                 ★ 岗位 1 的地盘
   │  ├─ Renderer.ts        渲染器与全局渲染参数
   │  ├─ Engine.ts          生命周期与主循环
   │  ├─ Assets.ts          加载 + 规范化 + 释放
   │  ├─ Bounds.ts          关注区域包围盒（排除地面）
   │  ├─ Environment.ts     HDRI/PMREM + 太阳 + 阴影拟合
   │  ├─ CameraRig.ts       Orbit + 第一人称 + 预设视点
   │  ├─ Section.ts         剖面切换
   │  ├─ Picker.ts          射线拾取
   │  ├─ Perf.ts            FPS / 1% low / draw call
   │  ├─ ModuleHost.ts      交互模块宿主
   │  ├─ EventBus.ts        跨岗位事件
   │  ├─ types.ts           契约类型
   │  └─ tween.ts           补间
   ├─ scene/PlaceholderHouse.ts   程序化占位场景
   ├─ interactions/                ★ 岗位 3/4 的地盘
   ├─ ui/Hud.ts                    ★ 岗位 5 的地盘（占位）
   └─ main.ts                      装配（保持薄）
```

---

## 四、换成真实资产：只要 3 步

1. 岗位 2 按 `CONTRACT.md` 的命名规范导出 `house.glb` 等，放到 `public/assets/models/`。
2. 改 `public/assets/manifest.json` 的 `models` 数组（把 `[]` 换成实际条目）。
3. 刷新页面。**代码一行都不用改** —— `main.ts` 发现 manifest 有模型就走真实资产，
   没有就回退程序化场景。

想强制用占位场景调试：把 `models` 改回 `[]` 即可。

### 拷贝 Draco / KTX2 解码器（用压缩资产时必须做）

```bash
cp -r node_modules/three/examples/jsm/libs/draco public/draco
cp -r node_modules/three/examples/jsm/libs/basis public/basis
```

不做这一步，压缩过的 glb 会报 `THREE.DRACOLoader: No DRACOLoader instance provided`。

---

## 五、性能优化清单（按性价比排序）

| 优先级 | 手段 | 现状 | 预期收益 |
|---|---|---|---|
| ① | 像素比上限 1.75 | ✅ 已做 | 4K 屏提速 2–4 倍 |
| ② | 只保留 1 盏投影灯 | ✅ 已做 | 省 3–8 ms |
| ③ | 阴影相机拟合包围盒 | ✅ 已做 | 阴影清晰度 ×7，成本相近 |
| ④ | 拖动时冻结阴影重算 | ✅ 已做 | 拖滑块不掉帧 |
| ⑤ | 合并静态几何（`mergeGeometries`） | ⬜ 待做 | draw call 300→80 |
| ⑥ | 树木/栏杆用 `InstancedMesh` | ⬜ 待做 | 100 物体 1 次调用 |
| ⑦ | KTX2 压缩贴图 | ⬜ 待岗位 2 | 显存降 6 倍 |
| ⑧ | 静态物体 `matrixAutoUpdate = false` | ⬜ 待做 | 省 CPU |
| ⑨ | LOD | ⬜ 待岗位 2 出多级模型 | 省三角面 |

**不要做的**：Bloom（泛光）、SSAO（屏幕空间环境光遮蔽）、实时反射探针。
这三样在核显上都是 5–15 ms 级的开销，课程作业完全不需要，
"光影层次"靠 HDRI + 一盏方向光 + ACES 色调映射就够。

### 怎么证明你达到了 25 fps

右上角 HUD 实时显示 **FPS / 1% low / draw calls / triangles**。

- **平均 fps** 会被"大部分时间流畅"拉高，掩盖卡顿。
- **1% low** 取最慢 1% 帧的平均帧率，才暴露真实体验。
- 答辩时同时报这两个数字，比只说"我们优化得很好"有说服力得多。

---

## 八、自检命令

```bash
node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json   # 类型检查
node scripts/smoke.mjs                                            # 场景图自检
```
