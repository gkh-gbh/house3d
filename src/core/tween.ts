/* ============================================================
 * 极简补间工具
 * 不引入 gsap（多一个依赖、多 30KB），课程作业这点需求自己写更可控。
 * ============================================================ */

export type Ease = (k: number) => number;

/** 缓入缓出：两端慢、中间快，最像"人"的运动 */
export const easeInOutQuad: Ease = (k) =>
  k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;

/** 缓出：起步快、结尾慢，适合"飞过去停住" */
export const easeOutCubic: Ease = (k) => 1 - Math.pow(1 - k, 3);

export interface TweenOptions {
  ease?: Ease;
  onComplete?: () => void;
}

/**
 * 启动一个补间。返回值是取消函数。
 * 注意：它会自己开一个 requestAnimationFrame 循环，和主渲染循环独立。
 * 这样即使主循环因为掉帧被降频，补间的时间轴也不受影响（时间来自 performance.now）。
 */
export function tween(
  durationMs: number,
  onUpdate: (k: number) => void,
  opts: TweenOptions = {},
): () => void {
  const ease = opts.ease ?? easeInOutQuad;
  const t0 = performance.now();
  let raf = 0;
  let cancelled = false;

  const step = () => {
    if (cancelled) return;
    const k = Math.min(1, (performance.now() - t0) / Math.max(1, durationMs));
    onUpdate(ease(k));
    if (k < 1) {
      raf = requestAnimationFrame(step);
    } else {
      opts.onComplete?.();
    }
  };

  raf = requestAnimationFrame(step);

  return () => {
    cancelled = true;
    cancelAnimationFrame(raf);
  };
}
