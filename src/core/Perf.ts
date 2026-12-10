import type * as THREE from 'three';
import { bus } from './EventBus';
import type { PerfStats } from './types';

/* ============================================================
 * 性能采样
 *
 * 为什么不能只报平均 fps：
 *   平均 fps 会被"大部分时间流畅"拉高，掩盖偶发卡顿。
 *   1% low 取最慢 1% 帧的平均帧率，才暴露真实体验。
 *   答辩时同时报 avg 和 1% low，比只报一个数字专业得多。
 * ============================================================ */

const WINDOW = 120;        // 采样窗口（帧）
const EMIT_INTERVAL = 500; // 上报间隔（ms）

export class PerfMeter {
  private times: number[] = [];
  private last = performance.now();
  private lastEmit = 0;
  private stats: PerfStats = { fps: 0, low1: 0, calls: 0, triangles: 0 };

  /** 每帧调用一次（放在渲染之后，读到的才是本帧数据） */
  update(renderer: THREE.WebGLRenderer): void {
    const now = performance.now();
    const dt = now - this.last;
    this.last = now;
    if (dt > 0 && dt < 1000) this.times.push(dt);
    if (this.times.length > WINDOW) this.times.shift();

    this.stats.calls = renderer.info.render.calls;
    this.stats.triangles = renderer.info.render.triangles;

    if (this.times.length >= 20) {
      const totalMs = this.times.reduce((sum, ms) => sum + ms, 0);
      this.stats.fps = this.times.length * 1000 / totalMs;
      const worstCount = Math.max(1, Math.ceil(this.times.length * 0.01));
      const worst = [...this.times].sort((a, b) => b - a).slice(0, worstCount);
      const worstMs = worst.reduce((sum, ms) => sum + ms, 0);
      this.stats.low1 = worst.length * 1000 / worstMs;
    }

    if (now - this.lastEmit > EMIT_INTERVAL) {
      this.lastEmit = now;
      bus.emit('perf:stats', this.stats);
    }
  }

  get current(): PerfStats {
    return this.stats;
  }
}
