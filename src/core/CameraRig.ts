import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { tween, easeInOutQuad } from './tween';
import { bus } from './EventBus';
import { getBoundScene } from './SceneRef';
import { resolveCircleVsBoxes, type CircleBody } from './collision';
import type { CameraMode, PresetView } from './types';

/* ============================================================
 * 相机控制（v0.3）：三档模式 + 预设视点补间
 *
 *   orbit  第三人称轨道：绕着房子转，WASD 平移轨道中心
 *   free   第一人称自由漫游：可穿墙，活动范围 ±WORLD_LIMIT
 *   visit  参观模式：固定视高 1.65m，与墙体碰撞，模拟真人看房
 *
 * 交互：
 *   Esc       第一人称 ↔ 第三人称 切换（记住上次是自由漫游还是参观）
 *   V         第一人称内部切换 自由漫游 ↔ 参观模式
 *   空格      视角上升
 *   左 Shift  视角下降
 *   WASD      水平移动（三种模式都支持）
 *   Ctrl      加速
 *   H         隐藏/显示内墙
 *
 * 想用鼠标点 UI：按 Esc 退出第一人称（浏览器原生释放鼠标），点完再按 Esc 进入。
 * 注意 Esc 退出指针锁后约 1.25s 内浏览器可能拒绝重新加锁，此时点一下画布即可。
 *
 * 为什么 Alt 需要特殊处理：
 *   浏览器只在指针锁定时才把鼠标事件交给我们，想看/点 UI 必须先 exitPointerLock。
 *   但 Chrome 在退出后有约 1.25s 的冷却期，期间重新请求会被拒。
 *   所以"松手即锁回"可能失败 —— 失败时降级为"点击画布恢复"，不会卡死。
 * ============================================================ */

const EYE_HEIGHT = 1.65;   // 米，自由漫游的视高
const VISIT_EYE_HEIGHT = 1.60; // 参观模式的视高（模拟真人站立，略低一点更自然）
const WALK_SPEED = 3.2;    // m/s
const RUN_SPEED = 6.0;
const ORBIT_PAN_SPEED = 7.0;
const ORBIT_LIFT_SPEED = 3.0; // 第三人称升降速度（m/s）
const FLY_SPEED = 2.2;        // 自由漫游升降速度（m/s）
const MAX_FLY_Y = 30;         // 自由漫游的升降上限（米）
const PITCH_LIMIT = 1.35;  // 约 ±77°，防止翻转
const PLAYER_RADIUS = 0.3; // 参观模式下的身体半径（米）
const WORLD_LIMIT = 60;    // ±60m 的可活动范围（地面 300×300）
const MIN_CAM_Y = 0.4;     // 相机不能低于地面（防止钻到地底）
const MIN_TARGET_Y = 0.25;
const MAX_TARGET_Y = 12;
const MAX_POLAR = Math.PI * 0.48; // ≈86.4°，不允许转到地平线以下
const WORLD_UP = new THREE.Vector3(0, 1, 0);

interface WallBox {
  box: THREE.Box3;
  /** 是否属于 SEC_Wall_Interior（隐藏内墙时要同时失效） */
  interior: boolean;
}

/** 从某个物体往上找，判断它是否在 SEC_Wall_Interior 组里 */
function isUnderInteriorWall(obj: THREE.Object3D): boolean {
  let node: THREE.Object3D | null = obj;
  while (node) {
    if (node.name === 'SEC_Wall_Interior') return true;
    node = node.parent;
  }
  return false;
}

/** 事件目标是不是输入控件（否则 WASD 会打断滑块操作） */
function isTypingTarget(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  return (
    t.tagName === 'INPUT' ||
    t.tagName === 'TEXTAREA' ||
    t.tagName === 'SELECT' ||
    t.isContentEditable
  );
}

export class CameraRig {
  readonly orbit: OrbitControls;

  private presets = new Map<string, PresetView>();
  private mode: CameraMode = 'orbit';
  /** 空格在 orbit 与第一人称之间来回时，记住上次是哪种第一人称 */
  private lastFpvMode: 'free' | 'visit' = 'free';

  private yaw = 0;
  private pitch = 0;
  private keys = new Set<string>();
  private cancelFly: (() => void) | null = null;
  private bounds: THREE.Box3;

  /** 进入第一人称时的"从高空落到视高"过渡 */
  private settling = false;
  private cancelSettle: (() => void) | null = null;

  /* ---- 参观模式：碰撞 ---- */
  private wallBoxes: WallBox[] | null = null;
  private body: CircleBody = { x: 0, z: 0 };
  private interiorHidden = false;
  private interiorOutline: THREE.Group | null = null;
  private outlineMaterial: THREE.LineBasicMaterial | null = null;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private canvas: HTMLCanvasElement,
    presets: PresetView[],
    bounds: THREE.Box3,
  ) {
    this.bounds = bounds.clone();
    for (const p of presets) this.presets.set(p.name, p);

    this.orbit = new OrbitControls(camera, canvas);
    this.orbit.enableDamping = true; // 惯性，手感像商业软件
    this.orbit.dampingFactor = 0.08;
    this.orbit.minDistance = 1.2;
    this.orbit.maxDistance = 60;
    this.orbit.maxPolarAngle = MAX_POLAR;
    this.orbit.target.set(0, 1.2, 0);
    this.orbit.update();

    this.bindInputEvents();

    bus.on('fpv:set', this.onFpvRequest);
    bus.on('camera:mode', this.onModeRequest);
    bus.on('view:interior-walls', this.onInteriorRequest);
  }

  /* ============================================================
   * 公共 API
   * ============================================================ */

  get currentMode(): CameraMode {
    return this.mode;
  }

  /** 是否处于任意第一人称模式（main.ts 用它同步 HUD 按钮） */
  get isFpv(): boolean {
    return this.mode !== 'orbit';
  }

  /** 兼容旧接口：true 进入第一人称，false 回到轨道 */
  setFpv(on: boolean): void {
    this.setMode(on ? this.lastFpvMode : 'orbit');
  }

  setMode(next: CameraMode): void {
    if (next === this.mode) return;

    const wasFirstPerson = this.mode !== 'orbit';
    this.mode = next;

    if (next === 'orbit') {
      this.releasePointerLock();
      this.cancelSettle?.();
      this.settling = false;
      // 退出第一人称时，把轨道中心放到前方 5 米，避免镜头突然乱转
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      this.orbit.target.copy(this.camera.position).addScaledVector(forward, 5);
      this.orbit.target.y = THREE.MathUtils.clamp(
        this.orbit.target.y,
        MIN_TARGET_Y,
        MAX_TARGET_Y,
      );
      this.orbit.enabled = true;
      this.orbit.update();
      this.clampOrbit();
      return;
    }

    // 进入 / 在第一人称各模式间切换
    this.lastFpvMode = next === 'visit' ? 'visit' : 'free';
    this.cancelFly?.();
    this.cancelFly = null;
    this.orbit.enabled = false;

    if (!wasFirstPerson) {
      // 从轨道切入：继承当前朝向，避免镜头跳变
      const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
      this.yaw = e.y;
      this.pitch = THREE.MathUtils.clamp(e.x, -PITCH_LIMIT, PITCH_LIMIT);
    }
    this.applyFpvRotation();
    // 从 overview 切过来时相机在 11m 高空，直接掉到 1.6m 太突兀，用 0.4s 落下来
    this.settleEyeHeight(next === 'visit' ? VISIT_EYE_HEIGHT : EYE_HEIGHT);

    this.body.x = this.camera.position.x;
    this.body.z = this.camera.position.z;

    if (next === 'visit') this.ensureWallBoxes();
    this.requestPointerLock();
  }

  /**
   * 从当前高度平滑落到目标视高（0.4s）。
   * 过渡期间 stepFpv 不去覆盖 camera.position.y。
   */
  private settleEyeHeight(toY: number): void {
    this.cancelSettle?.();
    const fromY = this.camera.position.y;

    if (Math.abs(fromY - toY) < 0.05) {
      this.camera.position.y = toY;
      this.settling = false;
      this.cancelSettle = null;
      return;
    }

    this.settling = true;
    this.cancelSettle = tween(
      400,
      (k) => {
        this.camera.position.y = THREE.MathUtils.lerp(fromY, toY, k);
      },
      {
        ease: easeInOutQuad,
        onComplete: () => {
          this.camera.position.y = toY;
          this.settling = false;
          this.cancelSettle = null;
        },
      },
    );
  }

  /** 平滑飞到预设视点 */
  flyTo(name: string, duration = 900): void {
    const p = this.presets.get(name);
    if (!p) {
      console.warn('[CameraRig] 未知预设视点:', name);
      return;
    }
    if (this.mode !== 'orbit') this.setMode('orbit');

    this.cancelFly?.();

    const fromPos = this.camera.position.clone();
    const fromQuat = this.camera.quaternion.clone();
    const toPos = new THREE.Vector3(...p.pos);
    const toQuat = quatLookingAt(toPos, new THREE.Vector3(...p.target));

    // 补间期间必须禁用 OrbitControls：
    // 否则 controls.update() 每帧会用自己的 target 反算相机朝向，把镜头拽回去。
    this.orbit.enabled = false;

    this.cancelFly = tween(
      duration,
      (k) => {
        this.camera.position.lerpVectors(fromPos, toPos, k);
        // 四元数必须用 slerp（球面插值），欧拉角线性插值会让镜头翻滚
        this.camera.quaternion.slerpQuaternions(fromQuat, toQuat, k);
      },
      {
        ease: easeInOutQuad,
        onComplete: () => {
          this.orbit.target.set(...p.target);
          this.orbit.enabled = true;
          this.orbit.update();
          this.clampOrbit();
          this.cancelFly = null;
        },
      },
    );
  }

  /** 隐藏/显示内墙（隐藏时在地面位置保留半透明线框） */
  setInteriorWallsHidden(hidden: boolean): void {
    const scene = getBoundScene();
    if (!scene) return;

    const group = scene.getObjectByName('SEC_Wall_Interior');
    if (!group) {
      console.warn('[CameraRig] 没找到 SEC_Wall_Interior，无法隐藏内墙');
      return;
    }
    if (this.interiorHidden === hidden) return;

    this.interiorHidden = hidden;
    group.visible = !hidden;
    if (hidden) this.buildInteriorOutline(group);
    else this.clearInteriorOutline();
  }

  toggleInteriorWalls(): void {
    this.setInteriorWallsHidden(!this.interiorHidden);
  }

  update(dt: number): void {
    if (this.mode === 'orbit') {
      this.stepOrbitPan(dt);
      this.clampOrbit();
      this.orbit.update();
      // 阻尼/惯性可能把相机推低，update 之后再夹一次
      if (this.camera.position.y < MIN_CAM_Y) this.camera.position.y = MIN_CAM_Y;
    } else {
      this.stepFpv(dt);
    }
  }

  dispose(): void {
    bus.off('fpv:set', this.onFpvRequest);
    bus.off('camera:mode', this.onModeRequest);
    bus.off('view:interior-walls', this.onInteriorRequest);

    this.cancelSettle?.();
    this.cancelFly?.();
    this.orbit.dispose();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('click', this.onClickCanvas);

    this.clearInteriorOutline();
  }

  /* ============================================================
   * 总线回调
   * ============================================================ */

  private onFpvRequest = ({ enabled }: { enabled: boolean }): void => {
    this.setFpv(enabled);
  };

  private onModeRequest = ({ mode }: { mode: CameraMode }): void => {
    this.setMode(mode);
  };

  private onInteriorRequest = ({ hidden }: { hidden: boolean }): void => {
    this.setInteriorWallsHidden(hidden);
  };

  /* ============================================================
   * 每帧逻辑
   * ============================================================ */

  private stepOrbitPan(dt: number): void {
    const speed = this.keys.has('ControlLeft') ? ORBIT_PAN_SPEED * 2 : ORBIT_PAN_SPEED;

    const dir = new THREE.Vector3();
    if (this.readMoveDirection(dir)) {
      dir.multiplyScalar(speed * dt);
      // 第三人称"移动"= 整体平移相机与轨道中心
      this.orbit.target.add(dir);
      this.camera.position.add(dir);
    }

    // 空格 / 左 Shift：整体升降（相机与目标点同步平移，保持视线方向不变）
    const vertical = this.readVerticalAxis();
    if (vertical !== 0) {
      const dy = vertical * ORBIT_LIFT_SPEED * dt;
      this.orbit.target.y += dy;
      this.camera.position.y += dy;
    }
  }

  private stepFpv(dt: number): void {
    const speed = this.keys.has('ControlLeft') ? RUN_SPEED : WALK_SPEED;

    const dir = new THREE.Vector3();
    const moving = this.readMoveDirection(dir);
    if (moving) this.camera.position.addScaledVector(dir, speed * dt);

    // 垂直：参观模式固定视高（模拟真人走路），自由漫游可以升降
    // 落地过渡期间不要覆盖 y
    if (!this.settling) {
      const vertical = this.readVerticalAxis();
      if (this.mode === 'free') {
        if (vertical !== 0) {
          this.camera.position.y = THREE.MathUtils.clamp(
            this.camera.position.y + vertical * FLY_SPEED * dt,
            MIN_CAM_Y,
            MAX_FLY_Y,
          );
        }
      } else {
        this.camera.position.y = VISIT_EYE_HEIGHT;
      }
    }

    this.body.x = this.camera.position.x;
    this.body.z = this.camera.position.z;

    if (this.mode === 'visit') {
      this.ensureWallBoxes();
      const boxes = this.activeWallBoxes();
      if (moving && boxes.length > 0) {
        resolveCircleVsBoxes(this.body, PLAYER_RADIUS, this.camera.position.y, boxes);
      }
      this.camera.position.x = this.body.x;
      this.camera.position.z = this.body.z;
    } else {
      this.camera.position.x = THREE.MathUtils.clamp(this.body.x, -WORLD_LIMIT, WORLD_LIMIT);
      this.camera.position.z = THREE.MathUtils.clamp(this.body.z, -WORLD_LIMIT, WORLD_LIMIT);
    }
  }

  /** 读取 WASD / 方向键，返回相机水平朝向下的移动方向 */
  private readMoveDirection(out: THREE.Vector3): boolean {
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 1e-6) return false;
    forward.normalize();

    // right = forward × up
    const right = new THREE.Vector3().crossVectors(forward, WORLD_UP).normalize();

    out.set(0, 0, 0);
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) out.add(forward);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) out.sub(forward);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) out.add(right);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) out.sub(right);

    if (out.lengthSq() === 0) return false;
    out.normalize();
    return true;
  }

  /** 空格 = 上升（+1），左 Shift = 下降（-1） */
  private readVerticalAxis(): number {
    let v = 0;
    if (this.keys.has('Space')) v += 1;
    if (this.keys.has('ShiftLeft')) v -= 1;
    return v;
  }

  private clampOrbit(): void {
    const t = this.orbit.target;
    t.x = THREE.MathUtils.clamp(t.x, -WORLD_LIMIT, WORLD_LIMIT);
    t.z = THREE.MathUtils.clamp(t.z, -WORLD_LIMIT, WORLD_LIMIT);
    t.y = THREE.MathUtils.clamp(t.y, MIN_TARGET_Y, MAX_TARGET_Y);
  }

  /* ============================================================
   * 参观模式：墙体碰撞
   * ============================================================ */

  private ensureWallBoxes(): void {
    if (this.wallBoxes) return;

    const scene = getBoundScene();
    if (!scene) {
      this.wallBoxes = [];
      return;
    }
    scene.updateMatrixWorld(true);

    const boxes: WallBox[] = [];
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      // 优先用真实资产提供的 COL_ 碰撞体；没有就退回按墙体网格自动算
      if (!/^(SM_Wall|COL_)/.test(mesh.name)) return;
      boxes.push({
        box: new THREE.Box3().setFromObject(mesh),
        interior: isUnderInteriorWall(mesh),
      });
    });

    this.wallBoxes = boxes;
    console.info(`[CameraRig] 参观模式已收集 ${boxes.length} 个墙体碰撞盒`);
  }

  private activeWallBoxes(): THREE.Box3[] {
    if (!this.wallBoxes) return [];
    const out: THREE.Box3[] = [];
    for (const w of this.wallBoxes) {
      if (this.interiorHidden && w.interior) continue;
      out.push(w.box);
    }
    return out;
  }

  /* ============================================================
   * 内墙线框
   * ============================================================ */

  private buildInteriorOutline(group: THREE.Object3D): void {
    this.clearInteriorOutline();
    const scene = getBoundScene();
    if (!scene) return;

    group.updateWorldMatrix(true, true);

    const material = new THREE.LineBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.outlineMaterial = material;

    const outline = new THREE.Group();
    outline.name = 'InteriorWallOutline';

    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const edges = new THREE.EdgesGeometry(mesh.geometry, 30);
      const line = new THREE.LineSegments(edges, material);
      // 几何体在局部空间，用世界变换的分解值还原到场景空间
      mesh.matrixWorld.decompose(line.position, line.quaternion, line.scale);
      line.raycast = () => {}; // 线框不参与拾取
      outline.add(line);
    });

    scene.add(outline);
    this.interiorOutline = outline;
  }

  private clearInteriorOutline(): void {
    if (this.interiorOutline) {
      this.interiorOutline.parent?.remove(this.interiorOutline);
      this.interiorOutline.traverse((obj) => {
        const line = obj as THREE.LineSegments;
        line.geometry?.dispose();
      });
      this.interiorOutline = null;
    }
    this.outlineMaterial?.dispose();
    this.outlineMaterial = null;
  }

  /* ============================================================
   * 输入
   * ============================================================ */

  private bindInputEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.canvas.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('click', this.onClickCanvas);
  }

  /** Esc：第一人称 ↔ 第三人称 */
  private toggleFirstPerson(): void {
    if (this.mode === 'orbit') this.setMode(this.lastFpvMode);
    else this.setMode('orbit');
  }

  /** V：第一人称内部在 自由漫游 / 参观模式 之间切换 */
  private toggleVisitMode(): void {
    if (this.mode === 'free') this.setMode('visit');
    else if (this.mode === 'visit') this.setMode('free');
    else this.setMode('visit');
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (isTypingTarget(e)) return;

    this.keys.add(e.code);

    // 空格现在是"上升"，必须阻止页面滚动
    if (e.code === 'Space') e.preventDefault();

    if (e.code === 'Escape' && !e.repeat) {
      e.preventDefault();
      this.toggleFirstPerson();
      return;
    }
    if (e.code === 'KeyV' && !e.repeat) {
      e.preventDefault();
      this.toggleVisitMode();
      return;
    }
    if (e.code === 'KeyH' && !e.repeat) {
      e.preventDefault();
      this.toggleInteriorWalls();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onPointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.canvas;
    if (locked) return;
    if (this.mode !== 'orbit') this.setMode('orbit');
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.mode === 'orbit') return;
    if (document.pointerLockElement !== this.canvas) return;

    const sensitivity = 0.0022;
    this.yaw -= e.movementX * sensitivity;
    this.pitch -= e.movementY * sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -PITCH_LIMIT, PITCH_LIMIT);
    this.applyFpvRotation();
  };

  /** 指针锁被浏览器拒绝后，用户点画布可以恢复 */
  private onClickCanvas = (): void => {
    if (this.mode === 'orbit') return;
    if (document.pointerLockElement !== this.canvas) this.requestPointerLock();
  };

  private applyFpvRotation(): void {
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  /* ---- 指针锁 ---- */

  private requestPointerLock(): void {
    try {
      const ret = this.canvas.requestPointerLock() as unknown;
      // Chrome 的 requestPointerLock 返回 Promise；被冷却期拒绝时不要抛未捕获异常
      if (ret && typeof (ret as Promise<void>).catch === 'function') {
        (ret as Promise<void>).catch(() => {
          console.warn('[CameraRig] 指针锁被拒绝（浏览器冷却期），点击画布可恢复');
        });
      }
    } catch (err) {
      console.warn('[CameraRig] requestPointerLock 失败', err);
    }
  }

  private releasePointerLock(): void {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }
}

/** 构造一个“从 eye 看向 target”的旋转四元数（相机朝 -Z 方向看） */
export function quatLookingAt(eye: THREE.Vector3, target: THREE.Vector3): THREE.Quaternion {
  const m = new THREE.Matrix4().lookAt(eye, target, new THREE.Vector3(0, 1, 0));
  return new THREE.Quaternion().setFromRotationMatrix(m);
}
