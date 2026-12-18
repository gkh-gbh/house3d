# 镜庭别墅 · 好房子第二阶段

[22 页新版平面图集](../docs/atrium-review/Atrium-Phase2-Plans.pdf) · [改造对比和未决事项](../docs/atrium-review/README.md) · [第二阶段协作规范](AGENTS.md)

![从泳池庭院看挑空客厅、露台和主人套房](../docs/atrium-review/phase2-overview.jpg)

从北面的入户平台进入门厅，穿过挑空客厅可到达泳池。二层连廊向西通往空中花园，向东进入主人套房。项目保留原来的七段自动漫游、住户彩蛋及四组设备联动。新增的六个机位便于近看这轮改动。

## 本地运行

使用支持 WebGL 2 的浏览器。已在 Windows、Node.js 24.15 和 Edge 上测试。从仓库根目录执行以下命令，打开终端显示的本机地址。

```sh
cd phase2
npm ci
npm run dev
```

预览正式构建时在此目录依次执行 `npm run build` 和 `npm start`。Windows 会自动打开浏览器。服务只监听本机，按 Ctrl+C 结束。第一阶段保留仓库根目录的安装、启动方式和原协作规范。

## 导览

| 想看什么 | 操作 | 预览地址的后缀 |
| --- | --- | --- |
| 入户与坡道 | 选择入户平台，切换步行漫游，按 W 走向双开门 | `#entry` |
| 客房与客卫 | 从底部视角栏切换，查看前室和门的开向 | `#guest`、`#wc` |
| 岛台、外窗与健身区 | 切换厨房、健身房，点击物件查看信息 | `#kitchen`、`#gym` |
| 花瓶支承 | 切换到露台花艺，近看桌面与瓶底 | `#flowers` |
| 两层布局 | 在分层剖视中切换楼层，拖动剖切高度 | `#plan` |
| 主人套房 | 近看床边、衣帽间和卫浴干湿区 | `#suite`、`#closet`、`#bath`、`#shower` |
| 生活场景 | 自动漫游可暂停，住户体验可指定目的地 | `#tour`、`#resident`、`#sleep` |
| 设备联动 | 依次查看求助定位、通风、光储与家庭模式 | `#safe`、`#comfort`、`#green`、`#smart` |

右上角 **建筑分析** 打开同一站点的 `analysis.html`。先保持其他条件不变，调整前方建筑高度，观察客厅玻璃被遮挡的区域。也可以关闭厨房窗、增大漏声缝隙或改变二层泡池水位，比较局部试算。导出的 JSON 记录包含假设、单位、模型数据与结果。导入时按当前模型重新计算。

![建筑分析的南立面直射采样和时间轴](../docs/atrium-review/phase2-analysis.jpg)

## 建模与导出

网页和几何测试直接使用仓库内的模型。只有重新建模和导出才需要 Blender。本次使用 Blender 4.5.18 LTS 便携版。脚本优先读取环境变量 `BLENDER`，其次查找 `E:/Blender/blender-4.5.18-windows-x64/blender.exe`，最后使用 PATH 中的 `blender`。在其他电脑可把变量指向实际可执行文件。

- [参数化建模](model/build.py) 生成 [Blender 工程](model/Atrium-Phase2.blend) 和设备目录 `model/devices.json`。
- [导出脚本](scripts/export.py) 生成 `public/villa.glb` 和 `public/index.json`。网页按索引内各批次的三角面段拾取构件。更换网格或压缩方式时必须同步验证索引。
- **先备份手工修改。** 执行 `npm run model` 将从参数脚本完整重建并覆盖上述四个产物，随后执行几何检查。只改了 Blender 文件时，先另存并核对设备数据，再单独运行导出脚本。
- 保持 1 单位等于 1 米。设备目录保留 Blender 坐标，导出坐标映射为 (X, Z, −Y)。[门窗与窗帘](motion.js)、[路线](routes.js)、[浏览器附加陈设](decor.js) 和视角需随布局同步。
- 团队提供的镜庭工程是本阶段的建模基础，原材料包名称中的阶段编号属于其内部版本。住户沿用材料包中的 Jett 模型及交互，角色权利归原权利人。第三方库许可见 [Three.js 许可](THREE-LICENSE.txt)。

## 复核命令

以下命令均在 `phase2/` 中运行。涉及浏览器的测试使用本机 Edge 和 Playwright Core。

| 命令 | 验证内容 |
| --- | --- |
| `npm run verify` | 模型与索引、物件支承、净空、开合碰撞、视线、81 组路径和分析公式 |
| `npm run thumbs` | 用当前场景重绘 17 张缩略图并重新构建 |
| `npm test` | 重跑几何检查并构建，检查机位、楼梯、门、移动端布局及试算记录导入导出 |
| `npm run test:tour` | 在构建后检查住户动作、四类设备、生活模式、自动漫游和上下床 |

浏览器联动指标为课程演示数据。建筑分析页依赖可调假设，工程验证所缺的数据和使用限制见[复核记录](../docs/atrium-review/README.md)。
