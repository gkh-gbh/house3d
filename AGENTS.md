# AGENTS.md — 「好房子」三维可视化系统协作规范

## 阶段入口

先读本仓库的 `CONTRACT.md`，再运行 `git branch --show-current`。下文的成员、分支、路径和接口约定继续适用于第一阶段原工程。

第二阶段镜庭别墅独立放在 [phase2/](phase2/)，其代码、模型和审查资料（`docs/atrium-review/`）使用 [第二阶段协作规范](phase2/AGENTS.md)。仅处理第二阶段时按任务分工，可在专用分支跨模块联调，无需重复询问原岗位。不得借此修改第一阶段实现。

本项目为 Vite + TypeScript + Three.js 课程工程。执行任何编码、资源修改或 Git 操作前，**必须先阅读根目录的 `CONTRACT.md`**，并严格遵守本文件规范。

## 0. 身份识别（开工第一步）

执行任务前先确定当前用户是几号成员：
1. 运行 `git branch --show-current` 检查当前分支。若已处于下方专属分支之一，按对应角色执行。
2. 若当前在 `main` 分支或无法判断角色，**先向用户确认：“请问你是几号成员（1~5）？”**，确认后再切到对应分支开工，严禁直接在 `main` 上改代码或提交。

## 1. 岗位、分支与目录边界（严禁越界修改）

| 成员 | 专属分支 | 允许修改的路径 | 职责说明 |
| :--- | :--- | :--- | :--- |
| 1 号 | `feat/core` | `src/core/`、`src/scene/`、`public/draco/`、`public/basis/`、`scripts/`、`CONTRACT.md` | 渲染底座、契约与底层修复 |
| 2 号 | `feat/assets` | `public/assets/` | 3D 模型、HDRI 与 `manifest.json` |
| 3 号 | `feat/safety-smart` | `src/interactions/` 下安全与智慧模块文件 | 安全 + 智慧交互模块 |
| 4 号 | `feat/comfort-green` | `src/interactions/` 下舒适与绿色模块文件 | 舒适 + 绿色交互模块 |
| 5 号 | `feat/ui` | `src/ui/`、`docs/`、`AGENTS.md` | UI、数据图表、文档与 PR 合并 |

* 3 号、4 号若需在 `src/interactions/index.ts` 或 `src/main.ts` 注册自己的模块，**仅允许增改自己模块对应的导入与注册行**，不得改动他人代码。
* **导入禁令**：`src/interactions/` 与 `src/ui/` 禁止 import `../core/` 内部实现文件，只允许：
  * `import * as THREE from 'three';`
  * `import type { InteractionModule, ModuleContext, SceneMode } from '../core/types';`
  * `import { bus } from '../core/EventBus';`
* 若需新增 `EventBus` 事件或修改 `SEC_` 节点命名，停止改动底层代码，提示用户在群里通知 1 号同步更新 `CONTRACT.md` 与 `src/core/EventBus.ts`。

## 2. 资产校验规则（仅 2 号 / `feat/assets` 适用）

提交 `public/assets/` 前必须自动检查以下 3 项，任一不通过则阻止提交并提示用户修正：
1. **体积红线**：检查新增或修改的每个文件大小。**严禁超过 100 MB**（GitHub 硬限制）；若单个 `.glb` 超过 30 MB，提醒用户开启 Draco 压缩或压缩贴图。
2. **清单校验**：`public/assets/manifest.json` 必须是合法 JSON；所有 `url` 和 `hdri` 必须使用 `./assets/...` 相对路径（严禁绝对路径），且指向的文件必须真实存在。
3. **规范提醒**：提醒用户确认导出符合 `CONTRACT.md`（1 单位 = 1 米、`+Y Up`、原点在底面中心、应用缩放、按 `SEC_`/`FX_`/`SM_`/`SK_`/`M_` 命名，可点击物体已写 `pickable: true` 与 `label`）。

## 3. Git 与 PR 标准执行流（全员通用）

1. **禁止直推主分支**：严禁在 `main` 上执行 `git commit` 或 `git push origin main`。
2. **开工前同步最新主分支**：
   ```bash
   git fetch origin
   # 若本地已有分支直接切换；否则从远端追踪或基于 origin/main 新建
   git checkout <专属分支> 2>/dev/null || git checkout -b <专属分支> origin/main
   git merge origin/main
   ```
