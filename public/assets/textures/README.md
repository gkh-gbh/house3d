# 程序化 PBR 纹理

本目录包含由项目脚本生成的 12 组可平铺 PBR 纹理，无外部素材授权依赖。

## 命名

- `T_<surface>_BC.jpg`：基础色，sRGB；
- `T_<surface>_N.png`：OpenGL 切空间法线，Non-Color；
- `T_<surface>_R.png`：粗糙度，Non-Color。

## 使用方式

纹理已嵌入 `../models/house.glb`，网页运行时不单独请求这些文件。保留源纹理用于重新打开 Blender 工程、调整材质和再次导出。

## 平铺尺度

UV 按真实米数投影并在 glTF 中重复采样。典型尺度：

- 地板 2.0 m；
- 墙面 2.2 m；
- 草地 4.0 m；
- 家具木材 1.0 m；
- 织物 0.65 m；
- 金属 0.7 m。