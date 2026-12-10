import * as THREE from 'three';
import { boundsOf, sceneModule, worldPoint } from './sceneEffects';

function makeCurtain(root: THREE.Group, frame: THREE.Object3D, roomCenter: THREE.Vector3) {
  const box = boundsOf(frame);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const sideWall = size.x < size.z;
  const normal = sideWall
    ? new THREE.Vector3(Math.sign(roomCenter.x - center.x), 0, 0)
    : new THREE.Vector3(0, 0, Math.sign(roomCenter.z - center.z));
  const width = (sideWall ? size.z : size.x) + 0.12;
  const height = size.y + 0.09;
  const curtain = new THREE.Group();
  curtain.name = 'FX_Curtain_' + frame.name;
  curtain.position.copy(center).addScaledVector(normal, 0.20);
  curtain.rotation.y = Math.atan2(normal.x, normal.z);
  root.add(curtain);

  const rail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, width + 0.21, 10),
    new THREE.MeshStandardMaterial({ color: 0x695847, roughness: 0.52 }),
  );
  rail.rotation.z = Math.PI / 2;
  rail.position.y = height / 2 + 0.02;
  curtain.add(rail);

  const fabric = new THREE.MeshStandardMaterial({
    color: 0xae8a61, roughness: 0.98, side: THREE.DoubleSide,
  });
  const surface = new THREE.PlaneGeometry(width / 2, height, 30, 4);
  const points = surface.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const u = surface.attributes.uv.getX(i);
    const v = surface.attributes.uv.getY(i);
    points.setY(i, points.getY(i) + 0.018 * Math.cos(u * Math.PI * 12) * (1 - v));
    points.setZ(i, 0.047 * Math.sin(u * Math.PI * 12));
  }
  surface.computeVertexNormals();
  const left = new THREE.Mesh(surface, fabric);
  const right = new THREE.Mesh(surface, fabric);
  left.name = 'FX_Curtain_Left';
  right.name = 'FX_Curtain_Right';
  curtain.add(left, right);
  return (open: number) => {
    const spread = THREE.MathUtils.lerp(1.02, 0.19, open);
    left.scale.x = right.scale.x = spread;
    const x = width / 2 - width / 4 * spread;
    left.position.x = -x;
    right.position.x = x;
  };
}

function makeLamp(root: THREE.Group, anchor: THREE.Object3D) {
  const fixture = new THREE.Group();
  fixture.name = 'FX_SmartLamp_' + anchor.name;
  fixture.position.copy(worldPoint(anchor));
  root.add(fixture);
  const bezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.31, 0.08, 20),
    new THREE.MeshStandardMaterial({ color: 0x45545d, metalness: 0.46, roughness: 0.54 }),
  );
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.29, 9), bezel.material,
  );
  stem.position.y = 0.18;
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.04, 20),
    new THREE.MeshBasicMaterial({ color: 0x42565b, toneMapped: false }),
  );
  lens.position.y = -0.052;
  const light = new THREE.PointLight(0xffeddb, 0, 6.5, 2);
  light.position.y = -0.11;
  fixture.add(stem, bezel, lens, light);
  return { light, lens };
}

function makeAirDevice(root: THREE.Group, vent: THREE.Object3D) {
  const device = new THREE.Group();
  device.name = 'FX_SmartClimate';
  device.position.copy(worldPoint(vent));
  root.add(device);
  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.30, 0.60),
    new THREE.MeshStandardMaterial({ color: 0xcdd5d6, roughness: 0.43 }),
  );
  shell.position.y = 0.15;
  device.add(shell);
  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(0.63, 0.02, 0.48),
    new THREE.MeshStandardMaterial({ color: 0x31464d, roughness: 0.76 }),
  );
  device.add(grille);
  const slatMaterial = new THREE.MeshStandardMaterial({ color: 0x809198, roughness: 0.68 });
  const slatGeometry = new THREE.BoxGeometry(0.49, 0.013, 0.017);
  for (let i = -3; i <= 3; i++) {
    const slat = new THREE.Mesh(slatGeometry, slatMaterial);
    slat.position.set(0, -0.015, i * 0.046);
    device.add(slat);
  }

  const indicator = (z: number, name: string) => {
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 14, 8),
      new THREE.MeshBasicMaterial({ color: 0x4b6066, toneMapped: false }),
    );
    led.name = name;
    led.position.set(0.33, -0.018, z);
    device.add(led);
    return led;
  };
  const cooling = indicator(-0.17, 'FX_HvacStatus');
  const freshAir = indicator(0.17, 'FX_FreshAirStatus');
  const waves = Array.from({ length: 3 }, () => {
    const wave = new THREE.Mesh(
      new THREE.RingGeometry(0.20, 0.24, 25),
      new THREE.MeshBasicMaterial({
        color: 0x50d6ff, side: THREE.DoubleSide, transparent: true, depthWrite: false,
      }),
    );
    wave.name = 'FX_HvacPulse';
    wave.rotation.x = -Math.PI / 2;
    device.add(wave);
    return wave;
  });
  return { cooling, freshAir, waves };
}

function makeScreen(root: THREE.Group, tv: THREE.Object3D, roomCenter: THREE.Vector3) {
  const box = boundsOf(tv);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const sideWall = size.x < size.z;
  const facing = sideWall ? Math.sign(roomCenter.x - center.x) : Math.sign(roomCenter.z - center.z);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry((sideWall ? size.z : size.x) * 0.91, size.y * 0.89),
    new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, movie: { value: 0 } },
      vertexShader: `varying vec2 vUv;
        void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform float time, movie;
        void main() {
          float ridge = .43 + sin(vUv.x*8.-time*.64)*.18;
          vec3 sky = mix(vec3(.09,.19,.35),vec3(.48,.33,.23),pow(1.-vUv.y,2.));
          vec3 valley = mix(vec3(.035,.055,.13),vec3(.05,.29,.36),vUv.y);
          vec3 scene = mix(valley,sky,smoothstep(ridge-.01,ridge+.01,vUv.y));
          float glow = .19*exp(-50.*distance(vUv,vec2(.73,.72)));
          float crop = step(.09,vUv.y)*step(vUv.y,.91);
          gl_FragColor=vec4(mix(vec3(.012,.019,.026),(scene+glow)*crop,movie),1.);
          #include <colorspace_fragment>
        }`,
    }),
  );
  screen.name = 'FX_SmartScreen';
  screen.position.copy(center);
  screen.position[sideWall ? 'x' : 'z'] += facing * ((sideWall ? size.x : size.z) / 2 + 0.005);
  screen.rotation.y = sideWall ? facing * Math.PI / 2 : facing < 0 ? Math.PI : 0;
  root.add(screen);
  return screen;
}

const WARM = new THREE.Color(0xffb36d);
const NEUTRAL = new THREE.Color(0xfff3e1);
const LAMP_OFF = new THREE.Color(0x536873);

/** demo/reset, setMode, toggleLights, toggleCurtain, toggleHvac and toggleFreshAir. */
export function createSmartModule() {
  return sceneModule('smart', { section: 'no-roof', preset: 'living' }, (ctx, owned) => {
    const root = owned.group(ctx.scene, 'FX_Smart');
    const floor = ctx.getNode('SEC_Floor');
    const center = floor ? boundsOf(floor).getCenter(new THREE.Vector3()) : new THREE.Vector3();
    const lamps = ['Living', 'Bedroom1', 'Bedroom2'].flatMap(room => {
      const anchor = ctx.getNode('LGT_Ceiling_' + room);
      return anchor ? [makeLamp(root, anchor)] : [];
    });
    const windows: THREE.Object3D[] = [];
    ctx.scene.traverse(node => {
      if (/^SM_Window_(East|North|West)_Frame_\d+$/.test(node.name)) windows.push(node);
    });
    const moveCurtains = windows.map(window => makeCurtain(root, window, center));
    const tv = ctx.getNode('SM_TV');
    const screen = tv ? makeScreen(root, tv, center) : undefined;
    const vent = ctx.getNode('FX_Vent_Living');
    const air = vent ? makeAirDevice(root, vent) : undefined;
    let curtainOpen = 1;
    let curtainTarget = 1;
    let brightness = 0;
    let brightnessTarget = 0;
    let movie = 0;
    let movieTarget = 0;
    let cooling = false;
    const lampColor = new THREE.Color();
    const lampTarget = NEUTRAL.clone();
    lampColor.copy(lampTarget);

    for (const move of moveCurtains) move(curtainOpen);
    return {
      update({ smart }) {
        brightnessTarget = smart.lightsOn ? THREE.MathUtils.clamp(smart.brightness / 100, 0, 1) : 0;
        lampTarget.copy(WARM).lerp(NEUTRAL, THREE.MathUtils.clamp((smart.colorTemp - 2700) / 1300, 0, 1));
        curtainTarget = THREE.MathUtils.clamp(smart.curtainOpen / 100, 0, 1);
        movieTarget = smart.mode === 'movie' ? 1 : 0;
        cooling = smart.hvacOn;
        air?.cooling.material.color.setHex(cooling ? 0x46d7fd : 0x536873);
        air?.freshAir.material.color.setHex(smart.freshAir ? 0x7cf09e : 0x536873);
      },
      tick(dt, elapsed) {
        brightness = THREE.MathUtils.damp(brightness, brightnessTarget, 5, dt);
        lampColor.lerp(lampTarget, 1 - Math.exp(-5 * dt));
        for (const { light, lens } of lamps) {
          light.intensity = 24 * brightness;
          light.visible = brightness > 0.004;
          light.color.copy(lampColor);
          lens.material.color.copy(LAMP_OFF).lerp(lampColor, brightness);
        }
        if (Math.abs(curtainOpen - curtainTarget) > 0.0005) {
          curtainOpen = THREE.MathUtils.damp(curtainOpen, curtainTarget, 3.2, dt);
          for (const move of moveCurtains) move(curtainOpen);
        }
        if (screen) {
          movie = THREE.MathUtils.damp(movie, movieTarget, 4, dt);
          screen.material.uniforms.movie.value = movie;
          screen.material.uniforms.time.value = elapsed;
        }
        air?.waves.forEach((wave, i) => {
          wave.visible = cooling;
          if (!cooling) return;
          const phase = (elapsed * 0.72 + i / 3) % 1;
          wave.position.y = -0.08 - phase * 0.72;
          wave.scale.setScalar(1 + phase * 1.45);
          wave.material.opacity = 0.68 * (1 - phase);
        });
      },
    };
  });
}
