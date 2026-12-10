import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { tween, easeInOutQuad } from './tween';
import { bus } from './EventBus';
import { collectWallBoxes, moveCircleWithWalls, type WallBox } from './collision';
import type { CameraMode, PresetView } from './types';

const EYE_HEIGHT = 1.60;
const WALK_SPEED = 3.2;
const RUN_SPEED = 6;
const PITCH_LIMIT = 1.35;
const PLAYER_RADIUS = 0.3;
const WORLD_LIMIT = 60;
const MIN_CAM_Y = 0.4;
const MAX_POLAR = Math.PI * 0.48;
const WORLD_UP = new THREE.Vector3(0, 1, 0);

const DIRECTIONS: Record<string, readonly [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1],
  KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

function isTypingTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  return !!element && (['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName)
    || element.isContentEditable);
}

export class CameraRig {
  readonly orbit: OrbitControls;
  private presets = new Map<string, PresetView>();
  private mode: CameraMode = 'orbit';
  private yaw = 0;
  private pitch = 0;
  private keys = new Set<string>();
  private cancelFly: (() => void) | null = null;
  private wallBoxes: WallBox[];
  private interiorOutline: THREE.Group | null = null;
  private outlineMaterial: THREE.LineBasicMaterial | null = null;
  private pointerLockPending = false;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private canvas: HTMLCanvasElement,
    presets: PresetView[],
    private scene: THREE.Scene,
  ) {
    for (const preset of presets) this.presets.set(preset.name, preset);
    this.wallBoxes = collectWallBoxes(scene);
    this.orbit = new OrbitControls(camera, canvas);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.08;
    this.orbit.minDistance = 1.2;
    this.orbit.maxDistance = WORLD_LIMIT;
    this.orbit.maxPolarAngle = MAX_POLAR;
    this.orbit.target.set(0, 1.2, 0);
    this.orbit.update();

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clearKeys);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);
    document.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('click', this.onClickCanvas);
    bus.on('fpv:set', this.onFpvRequest);
    bus.on('camera:mode', this.onModeRequest);
    bus.on('view:interior-walls', this.onInteriorRequest);
  }

  get currentMode(): CameraMode {
    return this.mode;
  }

  get isFpv(): boolean {
    return this.mode === 'visit';
  }

  setFpv(on: boolean): void {
    this.setMode(on ? 'visit' : 'orbit');
  }

  setMode(next: CameraMode): void {
    if (next === this.mode) return;
    this.mode = next;
    this.clearKeys();

    if (next === 'orbit') {
      this.releasePointerLock();
      const forward = this.camera.getWorldDirection(new THREE.Vector3());
      this.orbit.target.copy(this.camera.position).addScaledVector(forward, 5);
      this.orbit.target.y = THREE.MathUtils.clamp(this.orbit.target.y, 0, EYE_HEIGHT);
      this.orbit.enabled = true;
      this.updateOrbit();
      return;
    }

    this.cancelFly?.();
    this.cancelFly = null;
    this.orbit.enabled = false;
    const angles = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.yaw = angles.y;
    this.pitch = THREE.MathUtils.clamp(angles.x, -PITCH_LIMIT, PITCH_LIMIT);
    this.applyFpvRotation();

    const position = this.camera.position;
    position.y = EYE_HEIGHT;
    moveCircleWithWalls(position, 0, 0, PLAYER_RADIUS, EYE_HEIGHT, this.wallBoxes);
    this.requestPointerLock();
  }

  flyTo(name: string, duration = 900): void {
    const preset = this.presets.get(name);
    if (!preset) {
      console.warn('[CameraRig] 未知预设视点:', name);
      return;
    }
    this.setMode('orbit');
    this.cancelFly?.();
    const fromPos = this.camera.position.clone();
    const fromQuat = this.camera.quaternion.clone();
    const toPos = new THREE.Vector3(...preset.pos);
    const toQuat = quatLookingAt(toPos, new THREE.Vector3(...preset.target));

    this.orbit.enabled = false;
    this.cancelFly = tween(duration, (progress) => {
      this.camera.position.lerpVectors(fromPos, toPos, progress);
      this.camera.quaternion.slerpQuaternions(fromQuat, toQuat, progress);
    }, {
      ease: easeInOutQuad,
      onComplete: () => {
        this.orbit.target.set(...preset.target);
        this.orbit.enabled = true;
        this.updateOrbit();
        this.cancelFly = null;
      },
    });
  }

  setInteriorWallsHidden(hidden: boolean): void {
    const group = this.scene.getObjectByName('SEC_Wall_Interior');
    if (!group || group.visible === !hidden) return;
    group.visible = !hidden;
    if (hidden) this.buildInteriorOutline(group);
    else this.clearInteriorOutline();
  }

  update(dt: number): void {
    if (this.isFpv) {
      this.stepVisit(dt);
    } else if (this.orbit.enabled) {
      this.updateOrbit();
    }
  }

  dispose(): void {
    this.cancelFly?.();
    this.setFpv(false);
    this.releasePointerLock();
    this.orbit.dispose();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clearKeys);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    document.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('click', this.onClickCanvas);
    bus.off('fpv:set', this.onFpvRequest);
    bus.off('camera:mode', this.onModeRequest);
    bus.off('view:interior-walls', this.onInteriorRequest);
    this.clearInteriorOutline();
  }

  private onFpvRequest = ({ enabled }: { enabled: boolean }): void => this.setFpv(enabled);
  private onModeRequest = ({ mode }: { mode: CameraMode }): void => this.setMode(mode);
  private onInteriorRequest = ({ hidden }: { hidden: boolean }): void => this.setInteriorWallsHidden(hidden);
  private clearKeys = (): void => this.keys.clear();

  private updateOrbit(): void {
    const target = this.orbit.target;
    target.x = THREE.MathUtils.clamp(target.x, -WORLD_LIMIT, WORLD_LIMIT);
    target.y = THREE.MathUtils.clamp(target.y, 0, 12);
    target.z = THREE.MathUtils.clamp(target.z, -WORLD_LIMIT, WORLD_LIMIT);
    this.orbit.update();
    this.camera.position.y = Math.max(this.camera.position.y, MIN_CAM_Y);
  }

  private stepVisit(dt: number): void {
    let leftRight = 0;
    let forwardBack = 0;
    for (const code of this.keys) {
      const direction = DIRECTIONS[code];
      if (!direction) continue;
      leftRight += direction[0];
      forwardBack += direction[1];
    }
    const position = this.camera.position;
    position.y = EYE_HEIGHT;

    const length = Math.hypot(leftRight, forwardBack);
    if (length === 0) {
      // If a hidden wall is restored around a stationary visitor, push them clear.
      moveCircleWithWalls(position, 0, 0, PLAYER_RADIUS, EYE_HEIGHT, this.wallBoxes);
      return;
    }
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const running = this.keys.has('ControlLeft') || this.keys.has('ControlRight');
    const scale = (running ? RUN_SPEED : WALK_SPEED) * dt / length;
    const x = THREE.MathUtils.clamp(position.x + (leftRight * cos - forwardBack * sin) * scale,
      -WORLD_LIMIT, WORLD_LIMIT);
    const z = THREE.MathUtils.clamp(position.z + (-leftRight * sin - forwardBack * cos) * scale,
      -WORLD_LIMIT, WORLD_LIMIT);
    moveCircleWithWalls(position, x - position.x, z - position.z, PLAYER_RADIUS, EYE_HEIGHT, this.wallBoxes);
  }

  private buildInteriorOutline(group: THREE.Object3D): void {
    group.updateWorldMatrix(true, true);
    const material = new THREE.LineBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const outline = new THREE.Group();
    outline.name = 'InteriorWallOutline';
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || mesh.name.startsWith('COL_')) return;
      const line = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 30), material);
      mesh.matrixWorld.decompose(line.position, line.quaternion, line.scale);
      line.raycast = () => {};
      outline.add(line);
    });
    this.scene.add(outline);
    this.interiorOutline = outline;
    this.outlineMaterial = material;
  }

  private clearInteriorOutline(): void {
    this.interiorOutline?.traverse((node) => {
      if (node instanceof THREE.LineSegments) node.geometry.dispose();
    });
    this.interiorOutline?.removeFromParent();
    this.interiorOutline = null;
    this.outlineMaterial?.dispose();
    this.outlineMaterial = null;
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'Escape' && this.isFpv) {
      this.setFpv(false);
      return;
    }
    if (isTypingTarget(event.target) || event.metaKey || event.altKey) return;
    if (this.isFpv && event.code === 'Space') {
      event.preventDefault();
      return;
    }
    if (event.code === 'KeyV' && !event.repeat) {
      event.preventDefault();
      this.setFpv(!this.isFpv);
    } else if (event.code === 'KeyH' && !event.repeat) {
      event.preventDefault();
      const wall = this.scene.getObjectByName('SEC_Wall_Interior');
      if (wall) this.setInteriorWallsHidden(wall.visible);
    } else if (this.isFpv && (DIRECTIONS[event.code] || event.code.startsWith('Control'))) {
      event.preventDefault();
      this.keys.add(event.code);
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private onPointerLockChange = (): void => {
    this.pointerLockPending = false;
    if (document.pointerLockElement === this.canvas) {
      // A request can complete after the user has already chosen to exit.
      if (!this.isFpv) this.releasePointerLock();
    } else {
      this.setFpv(false);
    }
  };

  private onPointerLockError = (): void => {
    if (!this.pointerLockPending) return;
    this.pointerLockPending = false;
    // A denied request leaves keyboard movement usable. Clicking the canvas retries.
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (!this.isFpv || document.pointerLockElement !== this.canvas) return;
    this.yaw -= event.movementX * 0.0022;
    this.pitch = THREE.MathUtils.clamp(this.pitch - event.movementY * 0.0022, -PITCH_LIMIT, PITCH_LIMIT);
    this.applyFpvRotation();
  };

  private onClickCanvas = (): void => {
    if (this.isFpv) this.requestPointerLock();
  };

  private applyFpvRotation(): void {
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  private requestPointerLock(): void {
    if (this.pointerLockPending || document.pointerLockElement === this.canvas || !this.canvas.requestPointerLock) return;
    this.pointerLockPending = true;
    try {
      this.canvas.requestPointerLock()?.catch(this.onPointerLockError);
    } catch {
      this.onPointerLockError();
    }
  }

  private releasePointerLock(): void {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }
}

export function quatLookingAt(eye: THREE.Vector3, target: THREE.Vector3): THREE.Quaternion {
  const matrix = new THREE.Matrix4().lookAt(eye, target, WORLD_UP);
  return new THREE.Quaternion().setFromRotationMatrix(matrix);
}
