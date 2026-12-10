# 岗位 2 资产验收状态

更新日期：2026-12-09

## 已完成

- 单层两室一厅正式房屋：`models/house.glb`
- 真人骨骼角色：`models/resident.glb`
- 12 组程序化 PBR 表面，共 36 张纹理：`textures/`
- 2K CC0 HDRI：`env/sky_2k.hdr`
- `manifest.json` 全部使用 `./assets/...` 相对路径，指向文件均存在
- `SEC_` 剖面组与 `FX_` 交互挂点齐全
- 可拾取物体均配置 `pickable: true` 与中文 `label`
- 所有顶层家具组两两 AABB 无意外相交
- 床/衣柜、沙发/茶几、餐桌/四把餐椅 AABB 检查通过
- `bedroom1`、`bedroom2`、`living`、`overview` 浏览器视点已检查
- 房屋未压缩 GLB 约 16.2 MB；角色未压缩 GLB 约 2.16 MB
- `npm run build`、`node scripts/smoke.mjs` 通过

## 待跨岗位联调

- `resident.glb` 已包含 `Idle / Walk / Run` 动画，但当前加载器尚未创建 `AnimationMixer`，角色显示静态 Idle 首帧。
- `public/draco/` 与 `public/basis/` 仍由岗位 1 管理；当前资产未启用 Draco/KTX2，不阻塞加载。
- 高清演示备份视频需等四大交互模块和 UI 全量联调稳定后录制。