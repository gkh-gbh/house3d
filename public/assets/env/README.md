# 环境贴图放这里

## 需要下载的文件

| 文件名 | 用途 | 建议规格 |
|---|---|---|
| `sky_2k.hdr` | 室外主环境光 + 天空背景 | 2k 等距柱状投影（equirectangular） |
| `interior_2k.hdr` | 室内漫游时的环境光（可选） | 2k |

## 去哪下（全部 CC0，可商用、可答辩公开）

- **Poly Haven**（原 HDRI Haven）：https://polyhaven.com/hdris
  - 搜 "kloppenheim" / "studio" / "venice sunset" 这类，选 **2K HDR** 下载
- **ambientCG**：https://ambientcg.com/

> 别下 4k/8k。2k 已经足够课程演示，4k 会让首屏加载时间和显存翻 4 倍。

## 命名与路径约定

下载后重命名为 `sky_2k.hdr`，放到本目录，然后在 `public/assets/manifest.json` 里写：

```json
"env": { "hdri": "./assets/env/sky_2k.hdr" }
```

## 没有 HDR 文件会怎样？

不会报错。`src/core/Environment.ts` 会回退到 three 自带的
`RoomEnvironment`（程序化摄影棚环境）+ 渐变天空色贴图，
PBR 材质依然有正确的环境反射，只是没有真实天空的观感。

**建议**：先不纠结 HDR，把链路跑通；12/10 前补上即可。
