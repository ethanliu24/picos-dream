import {
  Color, DynamicDrawUsage, Float32BufferAttribute, InstancedMesh, MathUtils, MeshStandardMaterial,
  Object3D, SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRandom } from '../../shared/helpers/random.js';
import { TAU } from './forms.js';
import { WOOD } from './settings.js';

function frogGeometry() {
  const sphere = new SphereGeometry(1, 10, 7);
  const parts = [];
  function oval(color, x, y, z, sx, sy, sz, yaw = 0) {
    const part = sphere.clone().scale(sx, sy, sz).rotateY(yaw).translate(x, y, z);
    const rgb = new Color(color).toArray();
    const colors = new Float32Array(part.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set(rgb, i);
    part.setAttribute('color', new Float32BufferAttribute(colors, 3));
    parts.push(part);
  }

  oval(0x749746, 0, .18, -.07, .19, .15, .27);
  oval(0xb7b967, 0, .12, .08, .15, .10, .18);
  oval(0x88a855, 0, .22, .135, .205, .125, .177);
  for (const side of [-1, 1]) {
    oval(0x597d3e, side * .19, .125, -.12, .088, .105, .18, side * .36);
    oval(0x6d9446, side * .15, .055, .18, .052, .06, .12, side * .17);
    oval(0x8ba65c, side * .12, .316, .187, .072, .075, .066);
    oval(0xe0bd61, side * .13, .329, .231, .048, .049, .034);
    oval(0x27372d, side * .134, .337, .254, .026, .029, .014);
  }

  const geometry = mergeGeometries(parts);
  sphere.dispose();
  for (const part of parts) part.dispose();
  return geometry;
}

export function addPondFrogs(scene) {
  const pond = WOOD.pond;
  const { count, hopEvery, hopHeight } = pond.frogs;
  if (!count) return () => {};

  const material = new MeshStandardMaterial({ vertexColors: true, roughness: .71 });
  const mesh = new InstancedMesh(frogGeometry(), material, count);
  mesh.name = 'Woods shoreline frogs';
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const random = createRandom(WOOD.seed + 524);
  const frogs = Array.from({ length: count }, (_, i) => ({
    angle: (i + random(.16, .84)) * TAU / count,
    reach: random(1.095, 1.135),
    size: random(.79, 1.17),
    phase: random(),
    period: hopEvery * random(.72, 1.36),
  }));
  const pose = new Object3D();
  return elapsed => {
    frogs.forEach((frog, i) => {
      const cycle = elapsed / frog.period + frog.phase;
      const direction = Math.floor(cycle) % 2 === 0 ? 1 : -1;
      const leap = MathUtils.smoothstep(cycle % 1, 0, .20);
      const angle = frog.angle + direction * (leap - .5) * .046;
      const lift = Math.sin(Math.PI * leap);
      const cos = Math.cos(angle), sin = Math.sin(angle);
      pose.position.set(pond.x + cos * pond.radiusX * frog.reach, lift * hopHeight, pond.z + sin * pond.radiusZ * frog.reach);
      pose.rotation.y = Math.atan2(-sin * pond.radiusX, cos * pond.radiusZ) + (direction < 0 ? Math.PI : 0);
      pose.scale.set(frog.size, frog.size * (1 + lift * .18), frog.size);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}
