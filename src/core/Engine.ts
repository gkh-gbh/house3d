import * as THREE from 'three';
import { createRenderer, applyQuality } from './Renderer';
import { bus } from './EventBus';
import type { QualityLevel } from './types';

export type Updater = (dt: number, elapsed: number) => void;

/* ============================================================
 * 引擎：渲染器 + 场景 + 相机 + 主循环的生命周期管理
 *
 * 用 renderer.setAnimationLoop 而不是裸 requestAnimationFrame：
 *   1. WebXR 需要它才能正确接管帧循环（以后要加 AR 不用改）
 *   2. 页面切到后台时浏览器会自动暂停，不会累积一个巨大的 dt
 * ============================================================ */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;

  private updaters = new Set<Updater>();
  private prev = performance.now();
  private elapsed = 0;
  private resizeObserver: ResizeObserver;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = createRenderer(canvas);

    this.scene = new THREE.Scene();

    // fov=60 是室内漫游的常用值：太小像望远镜，太大边缘畸变明显
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
    this.camera.position.set(16, 10, 18);

    this.resize();

    const host = canvas.parentElement ?? canvas;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);

    // 切回前台时重置时间基准，否则第一帧 dt 会是几百毫秒
    document.addEventListener('visibilitychange', () => {
      this.prev = performance.now();
    });

    // 画质降档归 Engine 管：它持有 renderer，也负责 resize
    bus.on('quality:set', this.onQualityRequest);
  }

  private onQualityRequest = ({ quality }: { quality: QualityLevel }): void => {
    applyQuality(this.renderer, quality);
    this.resize();
  };

  resize(): void {
    const host = this.canvas.parentElement ?? this.canvas;
    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** 注册每帧回调，返回注销函数 */
  onUpdate(fn: Updater): () => void {
    this.updaters.add(fn);
    return () => this.updaters.delete(fn);
  }

  start(): void {
    this.renderer.setAnimationLoop(this.loop);
  }

  stop(): void {
    this.renderer.setAnimationLoop(null);
  }

  /** 注销订阅并停止循环 */
  dispose(): void {
    bus.off('quality:set', this.onQualityRequest);
    this.resizeObserver.disconnect();
    this.stop();
  }

  private loop = (): void => {
    const now = performance.now();
    // 上限 0.1s：卡顿或切标签页回来时，不要让物理/补间一次跳过一大段
    const dt = Math.min(0.1, (now - this.prev) / 1000);
    this.prev = now;
    this.elapsed += dt;

    for (const fn of this.updaters) fn(dt, this.elapsed);

    this.renderer.render(this.scene, this.camera);
  };
}
