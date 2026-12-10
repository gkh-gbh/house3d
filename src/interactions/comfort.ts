import * as THREE from 'three';
import { bus } from '../core/EventBus';
import type { RoomInfo, SceneManifest, SimulationState } from '../core/types';
import { boundsOf, movingFlow, sceneModule, worldPoint } from './sceneEffects';

type RoomLayer = {
  plane: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  label: THREE.Sprite;
  texture: THREE.CanvasTexture;
  draw: CanvasRenderingContext2D;
  name: string;
  lastLabel: string;
  exposure: number;
  exposureArea: number;
};

function makeLayer(parent: THREE.Group, room: RoomInfo): RoomLayer {
  const width = room.max[0] - room.min[0];
  const depth = room.max[2] - room.min[2];
  const surface = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      temp: { value: 0.5 }, humidity: { value: 0.5 }, dust: { value: 0.3 },
      thermal: { value: true }, particles: { value: false },
    },
    vertexShader: `varying vec2 vUv;
      void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float temp, humidity, dust; uniform bool thermal, particles;
      void main() {
        // First axis represents the room sensor estimate; a narrow blue strip encodes humidity.
        vec3 c = mix(vec3(.015,.37,.86),vec3(.99,.18,.015),temp);
        if(thermal && vUv.x < .2) c=mix(vec3(.55,.86,.94),vec3(.03,.12,.60),humidity);
        if(particles && (!thermal || vUv.x > .67))
          c=mix(vec3(.03,.69,.34),vec3(.64,.03,.24),dust);
        vec2 edge=min(vUv,1.-vUv);
        float border=1.-smoothstep(.001,.014,min(edge.x,edge.y));
        gl_FragColor=vec4(mix(c,vec3(1.),border*.35),.64);
        #include <colorspace_fragment>
      }`,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.18, depth - 0.18), surface);
  plane.name = 'FX_Heatmap_' + room.id;
  plane.rotation.x = -Math.PI / 2;
  plane.position.set((room.min[0] + room.max[0]) / 2, room.min[1] + 0.065, (room.min[2] + room.max[2]) / 2);
  parent.add(plane);
  const canvas = document.createElement('canvas');
  canvas.width = 576;
  canvas.height = 120;
  const draw = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  label.scale.set(2.65, 0.55, 1);
  label.position.copy(plane.position);
  label.position.y += 1.65;
  label.renderOrder = 2;
  parent.add(label);
  const names: Record<string, string> = { living: '客厅', bedroom1: '主卧', bedroom2: '次卧' };
  // Kitchen/living activity and bedroom orientation give the zone estimate a small offset.
  const exposure = room.id === 'living' ? 1 : plane.position.z >= 0 ? 0.1 : -0.4;
  return { plane, label, texture, draw, name: names[room.id] ?? room.id,
    lastLabel: '', exposure, exposureArea: width * depth };
}

function applyLayer(layer: RoomLayer, state: SimulationState) {
  const { comfort, metrics } = state;
  layer.plane.visible = layer.label.visible = comfort.heatmapTemp || comfort.heatmapPm;
  if (!layer.plane.visible) return;
  const mixing = comfort.ventilation || comfort.freshAir ? 0.55 : 1;
  const offset = layer.exposure * mixing;
  const temp = metrics.indoor_temp.value + offset * (state.safety.fire ? 3 : 1.5);
  const humidity = metrics.indoor_humidity.value - offset * 4;
  const dust = metrics.pm25.value * (1 + offset * (state.safety.fire ? 0.65 : 0.2));
  const uniforms = layer.plane.material.uniforms;
  uniforms.thermal.value = comfort.heatmapTemp;
  uniforms.particles.value = comfort.heatmapPm;
  uniforms.temp.value = THREE.MathUtils.clamp((temp - 18) / 14, 0, 1);
  uniforms.humidity.value = THREE.MathUtils.clamp((humidity - 25) / 55, 0, 1);
  uniforms.dust.value = THREE.MathUtils.clamp(dust / 120, 0, 1);
  const parts: string[] = [];
  if (comfort.heatmapTemp) parts.push(temp.toFixed(1) + ' °C', Math.round(humidity) + '% RH');
  if (comfort.heatmapPm) parts.push('PM₂.₅ ' + Math.round(dust));
  const line = parts.join('   ·   ');
  if (line === layer.lastLabel) return;
  layer.lastLabel = line;
  const g = layer.draw;
  g.clearRect(0, 0, 576, 120);
  g.fillStyle = 'rgba(10,30,43,.94)';
  g.fillRect(0, 0, 576, 120);
  g.textAlign = 'center';
  g.font = 'bold 32px "Microsoft YaHei", sans-serif';
  g.fillStyle = '#abe7d9';
  g.fillText(layer.name + '  ·  分区估算', 288, 43);
  g.font = '32px "Microsoft YaHei", sans-serif';
  g.fillStyle = 'white';
  g.fillText(line, 288, 91);
  layer.texture.needsUpdate = true;
}

/** demo/reset, setTime/setSunElevation, toggleVentilation/toggleFreshAir and both heatmap toggles. */
export function createComfortModule() {
  return sceneModule('comfort', { section: 'no-roof-no-wall', preset: 'cutaway' }, (ctx, owned) => {
    const root = owned.group(ctx.scene, 'FX_Comfort');
    const streams = new THREE.Group();
    streams.name = 'FX_Ventilation';
    root.add(streams);
    const animate: Array<(phase: number) => void> = [];
    const layers: RoomLayer[] = [];
    let lastState: SimulationState | undefined;
    let speed = 0;
    let phase = 0;
    // Rooms come from the asset manifest. The anchor is authoritative for the air inlet.
    const ready = ({ manifest }: { manifest: SceneManifest }) => {
      if (layers.length) return;
      const rooms = manifest.rooms ?? [];
      for (const room of rooms) {
        const layer = makeLayer(root, room);
        layers.push(layer);
        layer.label.visible = layer.plane.visible = false;
        const node = ctx.getNode('FX_Vent_' + room.id[0].toUpperCase() + room.id.slice(1));
        if (!node) continue;
        const anchor = worldPoint(node);
        const end = layer.plane.position.clone();
        end.y += 0.7;
        const reach = Math.min(1.55, (room.max[0] - room.min[0]) * 0.25);
        for (const side of [-1, 1]) {
          const path = new THREE.CatmullRomCurve3([
            anchor.clone().add(new THREE.Vector3(0, -0.06, side * 0.14)),
            anchor.clone().add(new THREE.Vector3(side * reach * .6, -.35, .35)),
            end.clone().add(new THREE.Vector3(side * reach, .45, .75)),
            end.clone().add(new THREE.Vector3(side * reach * .7, 0, 1.25)),
          ]);
          animate.push(movingFlow(streams, path, 0x13ddfc, 0.105, .67));
        }
      }
      const area = layers.reduce((sum, layer) => sum + layer.exposureArea, 0);
      const average = area ? layers.reduce((sum, layer) => sum + layer.exposure * layer.exposureArea, 0) / area : 0;
      for (const layer of layers) {
        layer.exposure -= average;
        if (lastState) applyLayer(layer, lastState);
      }
    };
    bus.on('scene:ready', ready);
    // The fallback manifest has no rooms; use the floor of its single programmatic building.
    const floor = ctx.getNode('SEC_Floor');
    if (floor && !ctx.getNode('FX_Vent_Living')) {
      const box = boundsOf(floor);
      ready({ manifest: { version: '', up: 'Y', unit: 'meter', models: [], presets: [], rooms: [{
        id: 'living', min: [box.min.x, box.max.y, box.min.z],
        max: [box.max.x, box.max.y + 3, box.max.z],
      }] } });
    }
    streams.visible = false;
    return {
      update(state) {
        lastState = state;
        streams.visible = state.comfort.ventilation || state.comfort.freshAir;
        speed = state.comfort.ventilation && state.comfort.freshAir ? 0.49 : 0.28;
        for (const layer of layers) applyLayer(layer, state);
      },
      tick(dt) {
        if (!streams.visible) return;
        phase = (phase + dt * speed) % 1;
        for (const move of animate) move(phase);
      },
      dispose() {
        bus.off('scene:ready', ready);
        for (const layer of layers) layer.texture.dispose();
      },
    };
  });
}
