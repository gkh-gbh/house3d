import * as THREE from 'three';
import { boundsOf, movingFlow, sceneModule, worldPoint } from './sceneEffects';

/** fire / demo: smoke, alarm and exit arrows. call: amber beacon. clear / reset: clear the drill. */
export function createSafetyModule() {
  return sceneModule('safety', { section: 'no-roof-no-wall', preset: 'cutaway' }, (ctx, owned) => {
    const group = owned.group(ctx.scene, 'FX_Safety');
    const stove = ctx.getNode('SM_Kitchen_01_Stove') ?? ctx.getNode('SM_DiningTable_01');
    const floor = ctx.getNode('SEC_Floor');
    const doorway = ctx.getNode('SM_Door_Main_Frame') ?? ctx.getNode('SEC_Wall_South');
    if (!floor || !doorway) return { update() {} };
    const area = boundsOf(floor);
    const center = area.getCenter(new THREE.Vector3());
    const exit = boundsOf(doorway).getCenter(new THREE.Vector3());
    const source = stove ? boundsOf(stove).getCenter(new THREE.Vector3()) : center.clone();
    source.y = stove ? boundsOf(stove).max.y : area.max.y + 0.95;
    const ceiling = ctx.getNode('LGT_Ceiling_Living');
    const alarmPosition = source.clone();
    alarmPosition.x += 0.65;
    alarmPosition.y = ceiling ? worldPoint(ceiling).y : 2.7;

    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.19, 0.09, 20),
      new THREE.MeshStandardMaterial({ color: 0xe5e5dc, roughness: 0.48 }),
    );
    housing.position.copy(alarmPosition);
    group.add(housing);
    const beaconMaterial = new THREE.MeshBasicMaterial({ color: 0x5bdfad, toneMapped: false });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 8), beaconMaterial);
    beacon.position.copy(alarmPosition);
    beacon.position.y -= 0.065;
    beacon.scale.y = 0.65;
    group.add(beacon);

    const pulse = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.36, 40),
      new THREE.MeshBasicMaterial({
        color: 0xff4032, transparent: true, side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    pulse.name = 'FX_AlarmPulse';
    pulse.position.copy(alarmPosition);
    pulse.rotation.x = Math.PI / 2;
    group.add(pulse);

    // Deterministic particle seeds; motion and soft edges are evaluated by the GPU.
    const count = 78;
    const geometry = new THREE.BufferGeometry();
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      seeds[i * 3] = i / count;
      seeds[i * 3 + 1] = i * 2.39996;
      seeds[i * 3 + 2] = 0.3 + 0.7 * ((i * 31) % count) / count;
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    const smokeMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { time: { value: 0 }, concentration: { value: 0.5 }, size: { value: 600 } },
      vertexShader: `
        uniform float time, concentration, size;
        varying float opacity;
        void main() {
          float life = fract(position.x + time * .26);
          float angle = position.y + life * 3.;
          float spread = (.08 + life * .52) * position.z;
          vec3 p = vec3(spread*cos(angle) + life*.3, life*1.72, spread*sin(angle));
          vec4 view = modelViewMatrix * vec4(p,1.);
          gl_Position = projectionMatrix * view;
          gl_PointSize = clamp(size * (.13 + life * .48) / max(.1,-view.z), 2., 90.);
          opacity = sin(life*3.14159) * (.23 + concentration * .24);
        }`,
      fragmentShader: `
        varying float opacity;
        void main() {
          float a = (1. - smoothstep(.04,.5,length(gl_PointCoord-.5))) * opacity;
          if(a < .012) discard;
          gl_FragColor = vec4(.26,.28,.3,a);
          #include <colorspace_fragment>
        }`,
    });
    const smoke = new THREE.Points(geometry, smokeMaterial);
    smoke.name = 'FX_KitchenSmoke';
    smoke.position.copy(source);
    smoke.frustumCulled = false;
    group.add(smoke);

    const route = new THREE.Group();
    route.name = 'FX_EvacuationRoute';
    group.add(route);
    const y = area.max.y + 0.09;
    const side = Math.sign(exit.z - center.z) || 1;
    const waypoints = [
      new THREE.Vector3(source.x + 0.85, y, source.z),
      new THREE.Vector3(exit.x, y, source.z),
      new THREE.Vector3(exit.x, y, exit.z + side * 1.7),
    ];
    const corridor = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < waypoints.length; i++) {
      corridor.add(new THREE.LineCurve3(waypoints[i - 1], waypoints[i]));
    }
    const moveArrows = movingFlow(route, corridor, 0x00ef9a, 0.14, 0.85);
    let alarm = false;
    let calling = false;
    smoke.visible = route.visible = pulse.visible = false;
    return {
      update({ safety, metrics }) {
        alarm = safety.fire;
        calling = safety.calling;
        smoke.visible = route.visible = alarm;
        pulse.visible = alarm || calling;
        beaconMaterial.color.setHex(alarm ? 0xff271a : calling ? 0xffb43f : 0x5bdfad);
        pulse.material.color.copy(beaconMaterial.color);
        smokeMaterial.uniforms.concentration.value = THREE.MathUtils.clamp((metrics.smoke?.value ?? 0) / 2, 0, 1);
      },
      tick(_dt, elapsed) {
        if (!alarm && !calling) return;
        const cycle = (elapsed * (alarm ? 1.6 : 0.75)) % 1;
        pulse.scale.setScalar(1 + 2.2 * cycle);
        pulse.material.opacity = 0.95 * (1 - cycle);
        if (alarm) {
          smokeMaterial.uniforms.time.value = elapsed;
          smokeMaterial.uniforms.size.value = ctx.renderer.domElement.height * ctx.camera.projectionMatrix.elements[5] / 2;
          moveArrows(elapsed * 0.15);
        }
      },
    };
  });
}
