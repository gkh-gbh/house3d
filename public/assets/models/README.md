# 3D 模型说明

## `house.glb`

- 由 `art_source/house.blend` 导出。
- 单层两室一厅住宅、家具、室外环境与交互锚点。
- 含 12 组可平铺 PBR 表面，36 张纹理已嵌入 GLB。
- 使用 Draco 压缩几何，保留内嵌 JPEG / PNG 贴图。
- 可拾取构件通过 glTF `extras` 提供 `pickable: true` 和中文 `label`。
- 当前文件约 16.1 MB，包含 113 个网格、9,592 个三角面、16 个材质与 10 个墙体碰撞节点。
- 在 Blender 5.3 打开工程后，用 `blender -b art_source/house.blend -P art_source/export_house.py` 可重导出。

## `resident.glb`

- 人形骨骼角色，根节点为 `SK_Resident_Male`。
- 原始模型来源：Three.js r169 官方示例 `examples/models/gltf/Soldier.glb`。
- Three.js 官方动画示例注明该角色模型来自 [Mixamo](https://www.mixamo.com/)。
- 本项目中的处理：重命名根节点、调整站位与朝向、增加拾取信息，并将 `Idle` 动画首帧烘焙为默认姿态。
- 内嵌动画：`Idle`、`Run`、`TPose`、`Walk`。
- 未使用 Draco / KTX2 压缩。
- 默认位置在客厅通道，加载后循环播放 `Idle`。

## 加载约定

模型及 HDRI 使用 `./assets/...` 相对路径。房屋使用 `public/draco/` 中的解码器，`public/basis/` 为 KTX2 转码器。构建时维持这两个目录和 `assets/` 同级。
