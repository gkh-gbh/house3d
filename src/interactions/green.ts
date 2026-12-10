import * as THREE from 'three';
import { boundsOf, movingFlow, sceneModule, worldPoint } from './sceneEffects';

const SOLAR_COLOR = 0x74ea83;
const HOUSE_COLOR = 0x43d9ff;
const IMPORT_COLOR = 0xffb66c;

function panelCells() {
  const width = 120;
  const height = 64;
  const seamColor = [141, 177, 191, 255];
  const cellColor = [62, 108, 166, 255];
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const seam = x % 20 === 0 || y % 32 === 0;
      data.set(seam ? seamColor : cellColor, (y * width + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, width, height);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function flow(root: THREE.Group, name: string, color: number, ...points: THREE.Vector3[]) {
  const group = new THREE.Group();
  group.name = name;
  root.add(group);
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 1; i < points.length; i++) {
    path.add(new THREE.LineCurve3(points[i - 1], points[i]));
  }
  const move = movingFlow(group, path, color, 0.13, 0.92);
  group.visible = false;
  let phase = 0;
  return {
    step(dt: number, power: number) {
      group.visible = power > 0.10;
      if (!group.visible) return;
      phase = (phase + dt * Math.min(0.40, 0.11 + power * 0.053)) % 1;
      move(phase);
    },
  };
}

function cabinet(root: THREE.Group, name: string, point: THREE.Vector3, color: number, height: number) {
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, height, 0.72),
    new THREE.MeshStandardMaterial({ color, roughness: 0.43, metalness: 0.32 }),
  );
  body.name = name;
  body.position.copy(point);
  root.add(body);
  return body;
}

/** demo/reset, setWeather, toggleRainReuse and toggleCompare. */
export function createGreenModule() {
  return sceneModule('green', { section: 'full', preset: 'roof' }, (ctx, owned) => {
    const root = owned.group(ctx.scene, 'FX_Green');
    const roof = ctx.getNode('SM_Roof_Slab');
    if (!roof) return { update() {} };
    const extent = boundsOf(roof);
    const anchors = ['01', '02', '03'].flatMap(index => {
      const node = ctx.getNode('FX_Roof_PV_' + index);
      return node ? [node] : [];
    });
    if (!anchors.length) return { update() {} };

    const cells = panelCells();
    const panelMaterial = new THREE.MeshStandardMaterial({
      map: cells, color: 0xbbd7ff, roughness: 0.30, metalness: 0.38,
      emissive: 0x0b5843, emissiveIntensity: 0,
    });
    const casing = new THREE.MeshStandardMaterial({ color: 0x3b5360, roughness: 0.45, metalness: 0.48 });
    const panelGeometry = new THREE.BoxGeometry(2.5, 0.07, 1.35);
    const caseGeometry = new THREE.BoxGeometry(2.64, 0.12, 1.49);
    for (const anchor of anchors) {
      const panel = owned.group(anchor, 'FX_PV_Panel');
      panel.position.y = 0.09;
      panel.rotation.x = -0.13;
      const frame = new THREE.Mesh(caseGeometry, casing);
      const face = new THREE.Mesh(panelGeometry, panelMaterial);
      face.position.y = 0.06;
      panel.add(frame, face);
    }

    const base = ctx.getNode('SEC_Floor');
    const ground = base ? boundsOf(base).min.y : 0;
    const center = extent.getCenter(new THREE.Vector3());
    const east = extent.max.x + 0.55;
    const hub = new THREE.Vector3(east + 0.57, ground + 0.70, center.z + 2.0);
    const utility = new THREE.Vector3(east + 2.15, ground + 0.52, center.z + 4.1);
    cabinet(root, 'FX_BatteryCabinet', hub, 0x3d6170, 1.3);
    cabinet(root, 'FX_GridMeter', utility, 0x35566b, 0.92);

    const level = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.82, 0.45),
      new THREE.MeshBasicMaterial({ color: SOLAR_COLOR, toneMapped: false }),
    );
    level.name = 'FX_BatteryLevel';
    level.position.set(hub.x + 0.44, ground + 0.48, hub.z);
    root.add(level);
    const streams = new THREE.Group();
    streams.name = 'FX_EnergyFlows';
    streams.visible = false;
    root.add(streams);

    const collection = new THREE.Vector3(east, extent.max.y + 0.50, hub.z);
    const drop = new THREE.Vector3(east, ground + 1.52, hub.z);
    const junction = new THREE.Vector3(hub.x + 0.4, hub.y + 0.40, hub.z + 0.30);
    const meter = utility.clone().add(new THREE.Vector3(0, 0.53, 0));
    const panelFlows = anchors.map((anchor, i) => {
      const point = worldPoint(anchor);
      point.y += 0.33;
      const busPoint = point.clone().setY(collection.y).setZ(collection.z - 1.15 - i * 0.17);
      const westPoint = busPoint.clone().setX(collection.x - (0.45 + i * 0.15));
      return flow(streams, 'FX_PV_Flow_' + (i + 1), SOLAR_COLOR, point, busPoint, westPoint, collection);
    });
    const solarFlow = flow(streams, 'FX_PV_To_Hub', SOLAR_COLOR, collection, drop, junction);
    const houseFlow = flow(streams, 'FX_Hub_To_House', HOUSE_COLOR,
      junction, new THREE.Vector3(east, ground + 0.45, hub.z - 1.05),
      new THREE.Vector3(extent.max.x - 0.3, ground + 0.45, hub.z - 1.05));
    const elbow = meter.clone().setX(junction.x);
    const exportFlow = flow(streams, 'FX_Grid_Export', SOLAR_COLOR, junction, elbow, meter);
    const importFlow = flow(streams, 'FX_Grid_Import', IMPORT_COLOR, meter, elbow, junction);

    const tank = new THREE.Vector3(east + 0.12, ground + 0.49, extent.max.z - 0.55);
    const tankMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.39, 0.9, 18),
      new THREE.MeshStandardMaterial({ color: 0x4a7e89, roughness: 0.42 }),
    );
    tankMesh.name = 'FX_RainTank';
    tankMesh.position.copy(tank);
    root.add(tankMesh);
    const rainOutlet = tank.clone().setY(extent.max.y + 0.53);
    const harvestFlow = flow(streams, 'FX_Rain_Harvest', 0x4eacf9,
      rainOutlet.clone().setX(extent.max.x - 1.44), rainOutlet, tank.clone().setY(ground + 1.0));

    const drops = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.023, 0.28, 0.023),
      new THREE.MeshBasicMaterial({ color: 0x75b7f4, transparent: true, opacity: 0.62, depthWrite: false }),
      104,
    );
    drops.name = 'FX_RoofRain';
    drops.frustumCulled = false;
    drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    drops.visible = false;
    root.add(drops);
    root.visible = roof.parent?.visible ?? true;
    const dummy = new THREE.Object3D();
    let pv = 0;
    let load = 0;
    let grid = 0;
    let harvesting = false;
    return {
      update({ green, metrics }) {
        pv = green.pv;
        load = green.load;
        grid = green.grid;
        harvesting = green.rainReuse && green.weather === 'rainy';
        drops.visible = green.weather === 'rainy';
        tankMesh.visible = green.rainReuse;
        const soc = THREE.MathUtils.clamp((metrics.battery_soc?.value ?? 0) / 100, 0, 1);
        level.scale.y = Math.max(0.01, soc);
        level.position.y = ground + 0.26 + soc * 0.41;
        level.material.color.setHex(soc < 0.30 ? IMPORT_COLOR : SOLAR_COLOR);
        panelMaterial.emissiveIntensity = THREE.MathUtils.clamp(pv / 5.5, 0, 1);
        panelMaterial.color.setHex(green.weather === 'sunny' ? 0xbbd7ff : 0x758eb0);
      },
      action(action) {
        if (action === 'reset') streams.visible = false;
        if (action === 'demo' || action === 'setWeather' || action === 'toggleRainReuse') streams.visible = true;
      },
      tick(dt, elapsed) {
        root.visible = roof.parent?.visible ?? true;
        if (!root.visible) return;
        if (streams.visible) {
          for (const line of panelFlows) line.step(dt, pv);
          solarFlow.step(dt, pv);
          houseFlow.step(dt, load);
          exportFlow.step(dt, -grid);
          importFlow.step(dt, grid);
          harvestFlow.step(dt, harvesting ? 2 : 0);
        }
        if (!drops.visible) return;
        for (let i = 0; i < drops.count; i++) {
          const phase = (i / drops.count + elapsed * 1.6) % 1;
          dummy.position.set(
            THREE.MathUtils.lerp(extent.min.x, extent.max.x, ((i * 43) % 103) / 103) + phase * .26,
            extent.max.y + (1 - phase) * 4,
            THREE.MathUtils.lerp(extent.min.z, extent.max.z, ((i * 67) % 101) / 101),
          );
          dummy.updateMatrix();
          drops.setMatrixAt(i, dummy.matrix);
        }
        drops.instanceMatrix.needsUpdate = true;
      },
      dispose() { cells.dispose(); },
    };
  });
}
