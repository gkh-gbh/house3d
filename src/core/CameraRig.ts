import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { tween, easeInOutQuad } from './tween';
import type { PresetView } from './types';

/* ============================================================
 * 相机控制：轨道飞行（Orbit）+ 第一人称漫游（FPV）+ 预设视点补间
 *
 * 为什么两种都要：
 *   OrbitControls 只能“绕着房子转”，进不了屋，不满足“漫游”；
 *   PointerLock 能走进去，但缩放/俯瞰不方便。
 *   评分要求里“漫游、旋转、缩放”是三件事，必须都覆盖。
 * ============================================================ */

const EYE_HEIGHT = 1.65; // 米，成年人视高
const WALK_SPEED = 3.2;  // m/s
const RUN_SPEED = 6.0;
const PITCH_LIMIT = 1.35; // 约 ±77°，防止翻转

export class CameraRig {
  readonly orbit: OrbitControls;

  private presets = new Map<string, PresetView>();
  private fpv = false;
  private yaw = 0;
  private pitch = 0;
  private keys = new Set<string>();
  private cancelFly: (() => void) | null = null;
  private bounds: THREE.Box3;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private canvas: HTMLCanvasElement,
    presets: PresetView[],
    bounds: THREE.Box3,
  ) {
    this.bounds = bounds.clone();
    for (const p of presets) this.presets.set(p.name, p);

    this.orbit = new OrbitControls(camera, canvas);
    this.orbit.enableDamping = true;      // 惯性，手感像商业软件
    this.orbit.dampingFactor = 0.08;
    this.orbit.minDistance = 1.2;
    this.orbit.maxDistance = 60;
    // 不允许转到地面以下，避免看到“地下世界”
    this.orbit.maxPolarAngle = Math.PI * 0.495;
    this.orbit.target.set(0, 1.2, 0);
    this.orbit.update();

    this.bindFpvEvents();
  }

  get isFpv(): boolean {
    return this.fpv;
  }

  /** 平滑飞到预设视点 */
  flyTo(name: string, duration = 900): void {
    const p = this.presets.get(name);
    if (!p) {
      console.warn('[CameraRig] 未知预设视点:', name);
      return;
    }
    if (this.fpv) this.setFpv(false);

    this.cancelFly?.();

    const fromPos = this.camera.position.clone();
    const fromQuat = this.camera.quaternion.clone();
    const toPos = new THREE.Vector3(...p.pos);
    const toQuat = quatLookingAt(toPos, new THREE.Vector3(...p.target));

    // 补间期间必须禁用 OrbitControls：
    // 否则 controls.update() 每帧会用自己的 target 反算相机朝向，把镜头拽回去，
    // 表现为画面抽搐。
    this.orbit.enabled = false;

    this.cancelFly = tween(
      duration,
      (k) => {
        this.camera.position.lerpVectors(fromPos, toPos, k);
        // 四元数必须用 slerp（球面插值）：
        // 欧拉角线性插值会让镜头绕远路甚至翻滚。
        this.camera.quaternion.slerpQuaternions(fromQuat, toQuat, k);
      },
      {
        ease: easeInOutQuad,
        onComplete: () => {
          this.orbit.target.set(...p.target);
          this.orbit.enabled = true;
          this.orbit.update();
          this.cancelFly = null;
        },
      },
    );
  }

  setFpv(on: boolean): void {
    if (on === this.fpv) return;
    this.fpv = on;

    if (on) {
      this.cancelFly?.();
      this.orbit.enabled = false;
      // 从当前朝向继承 yaw/pitch，避免切换瞬间镜头跳变
      const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
      this.yaw = e.y;
      this.pitch = e.x;
      // 进入第一人称时把相机拉到视高
      this.camera.position.y = EYE_HEIGHT;
      this.applyFpvRotation();
      this.canvas.requestPointerLock();
    } else {
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
      // 退出时把轨道中心放到前方 5 米，回到轨道模式不会突然乱转
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      this.orbit.target.copy(this.camera.position).addScaledVector(forward, 5);
      this.orbit.enabled = true;
      this.orbit.update();
    }
  }

  update(dt: number): void {
    if (!this.fpv) {
      this.orbit.update();
      return;
    }
    this.stepFpv(dt);
  }

  dispose(): void {
    this.orbit.dispose();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
  }

  /* ---------------- 内部 ---------------- */

  private applyFpvRotation(): void {
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  private stepFpv(dt: number): void {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    dir.y = 0;
    if (dir.lengthSq() < 1e-6) return;
    dir.normalize();

    // right = forward × up，结果指向相机右手方向
    const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();

    const move = new THREE.Vector3();
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(dir);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(dir);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(right);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(right);

    if (move.lengthSq() === 0) return;
    move.normalize();

    const speed = this.keys.has('ShiftLeft') ? RUN_SPEED : WALK_SPEED;
    this.camera.position.addScaledVector(move, speed * dt);

    // 简单的“别走出房子”约束（真实碰撞体由 COL_ 节点提供，见 CONTRACT）
    const min = this.bounds.min;
    const max = this.bounds.max;
    this.camera.position.x = THREE.MathUtils.clamp(
      this.camera.position.x, min.x + 0.4, max.x - 0.4,
    );
    this.camera.position.z = THREE.MathUtils.clamp(
      this.camera.position.z, min.z + 0.4, max.z - 0.4,
    );
    this.camera.position.y = EYE_HEIGHT;
  }

  private bindFpvEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.canvas.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
    // 空格切换第一人称，方便演示
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      this.setFpv(!this.fpv);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onPointerLockChange = (): void => {
    // 用户按 Esc 退出锁定 → 同步退出 FPV 状态
    if (document.pointerLockElement !== this.canvas && this.fpv) {
      this.setFpv(false);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.fpv || document.pointerLockElement !== this.canvas) return;
    const sensitivity = 0.0022;
    this.yaw -= e.movementX * sensitivity;
    this.pitch -= e.movementY * sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -PITCH_LIMIT, PITCH_LIMIT);
    this.applyFpvRotation();
  };
}

/** 构造一个“从 eye 看向 target”的旋转四元数（相机朝 -Z 方向看） */
export function quatLookingAt(eye: THREE.Vector3, target: THREE.Vector3): THREE.Quaternion {
  const m = new THREE.Matrix4().lookAt(eye, target, new THREE.Vector3(0, 1, 0));
  return new THREE.Quaternion().setFromRotationMatrix(m);
}
