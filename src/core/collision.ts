import * as THREE from 'three';

/* ============================================================
 * 圆 vs 轴对齐盒 的碰撞求解（俯视平面 XZ）
 *
 * 用途：参观模式下不允许穿墙。玩家抽象成一个半径 r 的圆，
 * 墙体抽象成 Box3，逐帧把圆推出所有相交的盒子。
 *
 * 为什么用"逐帧推出"而不是物理引擎：
 *   只有一个胶囊体、十几个盒子、速度 3 m/s，用不上物理引擎；
 *   逐步推出（position-based）实现简单、结果可预测，也不会抖动。
 *
 * 这个文件是纯函数、只依赖 three 的数学类型，可在 Node 里做回归测试。
 * ============================================================ */

/** 可变的平面位置（避免每帧 new Vector2） */
export interface CircleBody {
  x: number;
  z: number;
}

const clamp = THREE.MathUtils.clamp;

/**
 * 把圆推出所有与它相交的墙体盒子。
 *
 * @param body   玩家位置，函数会**原地修改**它
 * @param radius 玩家半径（米），0.3 左右比较像人
 * @param y      玩家躯干中心高度，用于过滤掉不在同一层的盒子
 * @param boxes  墙体包围盒
 * @returns 发生推挤的次数（0 表示没碰到墙）
 */
export function resolveCircleVsBoxes(
  body: CircleBody,
  radius: number,
  y: number,
  boxes: readonly THREE.Box3[],
): number {
  let hits = 0;

  for (const box of boxes) {
    // 高度不重叠就跳过（比如柜子顶上的盒子、或者地板）
    if (y < box.min.y - 0.2 || y > box.max.y + 0.2) continue;

    // 盒子上离圆心最近的点（XZ 平面）
    const cx = clamp(body.x, box.min.x, box.max.x);
    const cz = clamp(body.z, box.min.z, box.max.z);

    const dx = body.x - cx;
    const dz = body.z - cz;
    const d2 = dx * dx + dz * dz;

    if (d2 > radius * radius) continue;

    if (d2 > 1e-8) {
      // 圆心在盒子外：沿最近点方向推出
      const d = Math.sqrt(d2);
      const push = radius - d;
      body.x += (dx / d) * push;
      body.z += (dz / d) * push;
    } else {
      // 圆心已经陷进盒子内部：沿穿透最浅的一侧推出
      const pxMin = body.x - box.min.x;
      const pxMax = box.max.x - body.x;
      const pzMin = body.z - box.min.z;
      const pzMax = box.max.z - body.z;
      const m = Math.min(pxMin, pxMax, pzMin, pzMax);

      if (m === pxMin) body.x = box.min.x - radius;
      else if (m === pxMax) body.x = box.max.x + radius;
      else if (m === pzMin) body.z = box.min.z - radius;
      else body.z = box.max.z + radius;
    }
    hits += 1;
  }

  return hits;
}
