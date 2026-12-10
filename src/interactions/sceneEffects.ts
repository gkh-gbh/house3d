import * as THREE from 'three';
import { bus } from '../core/EventBus';
import type { InteractionModule, InteractionModuleKey, ModuleContext, SectionLevel, SimulationState } from '../core/types';

export interface SceneEffect {
  update(state: SimulationState): void;
  action?(action: string): void;
  tick?(dt: number, elapsed: number): void;
  dispose?(): void;
}

/** Each installation owns its geometry and materials, including objects parented to an asset anchor. */
export class Installation {
  private readonly roots: THREE.Object3D[] = [];

  group(parent: THREE.Object3D, name: string): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    parent.add(group);
    this.roots.push(group);
    return group;
  }

  dispose(): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    for (const root of this.roots) {
      root.removeFromParent();
      root.traverse(object => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) geometries.add(mesh.geometry);
        if (mesh.material) {
          const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of list) materials.add(mat);
        }
        if (object instanceof THREE.InstancedMesh) object.dispose();
      });
    }
    for (const geometry of geometries) geometry.dispose();
    for (const mat of materials) mat.dispose();
    this.roots.length = 0;
  }
}

export function worldPoint(node: THREE.Object3D): THREE.Vector3 {
  return node.getWorldPosition(new THREE.Vector3());
}

export function boundsOf(node: THREE.Object3D): THREE.Box3 {
  return new THREE.Box3().setFromObject(node, true);
}

export function sceneModule(
  id: InteractionModuleKey,
  demoView: { section: SectionLevel; preset: string },
  install: (ctx: ModuleContext, owned: Installation) => SceneEffect,
): InteractionModule {
  const owned = new Installation();
  let context: ModuleContext;
  let effect: SceneEffect | undefined;
  const update = (state: SimulationState) => effect?.update(state);
  return {
    id,
    init(ctx) {
      context = ctx;
      effect = install(ctx, owned);
      bus.on('simulation:state', update);
    },
    onAction(action, data) {
      // The reducer publishes the same snapshot to scene effects and charts.
      bus.emit('simulation:action', { module: id, action, data });
      effect?.action?.(action);
      if (action === 'demo' || (id === 'safety' && (action === 'fire' || action === 'call'))) {
        context.setSection(demoView.section);
        context.flyTo(demoView.preset);
      } else if (action === 'reset') {
        context.setSection('full');
        context.flyTo('overview');
      }
    },
    onTick(dt, elapsed) { effect?.tick?.(dt, elapsed); },
    dispose() {
      bus.off('simulation:state', update);
      effect?.dispose?.();
      owned.dispose();
    },
  };
}

/** An arc-length parameter keeps the arrow speed constant through bends. */
export function movingFlow(
  parent: THREE.Object3D, path: THREE.Curve<THREE.Vector3>, color: number, radius: number,
  spacing: number,
): (phase: number) => void {
  const count = Math.max(2, Math.ceil(path.getLength() / spacing));
  const line = new THREE.Mesh(
    new THREE.TubeGeometry(path, Math.max(24, count * 5), radius * 0.16, 5, false),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65, depthWrite: false }),
  );
  const arrows = new THREE.InstancedMesh(
    new THREE.ConeGeometry(radius, radius * 3.4, 5),
    new THREE.MeshBasicMaterial({ color, toneMapped: false }), count,
  );
  arrows.frustumCulled = false;
  arrows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  parent.add(line, arrows);
  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const animate = (phase: number) => {
    for (let i = 0; i < count; i++) {
      const t = THREE.MathUtils.euclideanModulo(i / count + phase, 1);
      path.getPointAt(t, dummy.position);
      path.getTangentAt(t, tangent);
      dummy.quaternion.setFromUnitVectors(up, tangent);
      dummy.updateMatrix();
      arrows.setMatrixAt(i, dummy.matrix);
    }
    arrows.instanceMatrix.needsUpdate = true;
  };
  animate(0);
  return animate;
}
