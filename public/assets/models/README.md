# 3D 模型说明

## `house.glb`

- 由 `art_source/house.blend` 导出。
- 单层两室一厅住宅、家具、室外环境与交互锚点。
- 含 12 组可平铺 PBR 表面，36 张纹理已嵌入 GLB。
- 未使用 Draco / KTX2 压缩。
- 可拾取构件通过 glTF `extras` 提供 `pickable: true` 和中文 `label`。
- 当前文件约 16.2 MB，低于单文件 30 MB 建议线和 GitHub 100 MB 硬限制。

## `resident.glb`

- 人形骨骼角色，根节点为 `SK_Resident_Male`。
- 原始模型来源：Three.js r169 官方示例 `examples/models/gltf/Soldier.glb`。
- Three.js 官方动画示例注明该角色模型来自 [Mixamo](https://www.mixamo.com/)。
- 本项目中的处理：重命名根节点、调整站位与朝向、增加拾取信息，并将 `Idle` 动画首帧烘焙为默认姿态。
- 内嵌动画：`Idle`、`Run`、`TPose`、`Walk`。
- 未使用 Draco / KTX2 压缩。
- 默认位置：客厅通道内，脚底贴地，朝向客厅。

## 加载约定

所有模型和 HDRI 均使用 `./assets/...` 相对路径。当前资产未使用 Draco/KTX2 扩展，因此不依赖 `public/draco/` 或 `public/basis/`；若后续启用压缩，必须先补齐对应解码器目录。