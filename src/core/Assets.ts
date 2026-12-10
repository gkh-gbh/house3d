import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { bus } from './EventBus';
import type { SceneManifest } from './types';

/* ============================================================
 * 资产加载与规范化
 *
 * 术语：
 *   glTF（GL Transmission Format）= 3D 界的 JPEG，
 *       一个 JSON 描述文件 + 一个二进制 buffer，打包成 .glb 单文件。
 *   Draco  = 几何压缩，顶点/法线/UV 通常能压到 10%~20%。
 *   KTX2   = GPU 原生压缩纹理（Basis Universal），显存约为 PNG 解码后的 1/6。
 * ============================================================ */

export function createGLTFLoader(renderer: THREE.WebGLRenderer): GLTFLoader {
  const manager = new THREE.LoadingManager();
  manager.onProgress = (url, loaded, total) => {
    bus.emit('asset:progress', { url, loaded, total });
  };

  // 解码器放在 public/draco、public/basis，构建后会原样拷进 dist
  const draco = new DRACOLoader(manager).setDecoderPath('./draco/');
  const ktx2 = new KTX2Loader(manager)
    .setTranscoderPath('./basis/')
    .detectSupport(renderer);

  return new GLTFLoader(manager).setDRACOLoader(draco).setKTX2Loader(ktx2);
}

/**
 * 模型规范化：把美术/建模同学交付的资产，统一成渲染管线能吃的状态。
 * 这一步不做，后面所有"材质不对齐""阴影不对"的问题都找不出原因。
 */
export function normalizeModel(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj.name.startsWith('COL_')) {
      obj.visible = false;
      obj.userData.ignoreBounds = true;
      return;
    }
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    // 阴影：默认全部投影 + 接收，只有显式标了 false 的才关
    mesh.castShadow = mesh.userData.castShadow !== false;
    mesh.receiveShadow = mesh.userData.receiveShadow !== false;

    // 视锥剔除依赖包围球，glTF 里不一定有，补一个
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats as THREE.MeshStandardMaterial[]) {
      if (!m) continue;

      // ★ 颜色空间规则（最常见的错误来源）：
      //   颜色类贴图（map / emissiveMap）→ sRGB
      //   数据类贴图（normal / roughness / metalness / ao）→ Linear
      // 全设成 sRGB 会让法线方向出错、粗糙度失真。
      if (m.map) {
        m.map.colorSpace = THREE.SRGBColorSpace;
        m.map.anisotropy = 8; // 地板/墙面斜视时避免远处糊成一片
      }
      if (m.emissiveMap) m.emissiveMap.colorSpace = THREE.SRGBColorSpace;

      m.needsUpdate = true;
    }
  });
}

/**
 * 按 manifest 加载所有模型，合并成一个 Group。
 * 单个模型失败不应该炸掉整个场景 —— 缺一个家具也要能演示。
 */
export async function loadSceneFromManifest(
  manifest: SceneManifest,
  renderer: THREE.WebGLRenderer,
): Promise<{ root: THREE.Group; updateAnimations(dt: number): void }> {
  if (!manifest.models || manifest.models.length === 0) {
    throw new Error('manifest.models 为空，没有可加载的模型');
  }

  const loader = createGLTFLoader(renderer);
  const group = new THREE.Group();
  group.name = 'LoadedScene';
  const mixers: THREE.AnimationMixer[] = [];

  for (const entry of manifest.models) {
    try {
      const gltf = await loader.loadAsync(entry.url);
      normalizeModel(gltf.scene);
      gltf.scene.name = entry.id;
      group.add(gltf.scene);
      const idle = entry.animated && THREE.AnimationClip.findByName(gltf.animations, 'Idle');
      if (idle) {
        const mixer = new THREE.AnimationMixer(gltf.scene);
        mixer.clipAction(idle).play();
        mixers.push(mixer);
      }
    } catch (err) {
      console.error(`[Assets] 模型加载失败：${entry.id} (${entry.url})`, err);
    }
  }

  if (group.children.length === 0) {
    throw new Error('所有模型都加载失败，回退到占位场景');
  }
  return {
    root: group,
    updateAnimations(dt) {
      for (const mixer of mixers) mixer.update(dt);
    },
  };
}

/** 读取 manifest；文件不存在时返回 null，由调用方决定回退策略 */
export async function loadManifest(url = './assets/manifest.json'): Promise<SceneManifest | null> {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return null;
    return (await res.json()) as SceneManifest;
  } catch {
    return null;
  }
}

/**
 * 计算“关注区域”包围盒 —— 用于拟合阴影相机与限制漫游范围。
 * 实现见 core/Bounds.ts（单独成文件，便于在 Node 里做无浏览器自检）。
 */
export { computeBounds } from './Bounds';

/** 释放整棵子树的 GPU 资源（热重载 / 切场景时必须调用） */export function disposeObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      std?.map?.dispose();
      std?.normalMap?.dispose();
      std?.roughnessMap?.dispose();
      std?.metalnessMap?.dispose();
      std?.emissiveMap?.dispose();
      std?.dispose();
    }
  });
}
