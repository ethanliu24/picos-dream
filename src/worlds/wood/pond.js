import {
  BackSide, BufferGeometry, CircleGeometry, Color, DoubleSide, Float32BufferAttribute, IcosahedronGeometry,
  MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
} from 'three';
import { createRandom } from '../../shared/helpers/random.js';
import { createReflectiveWater } from '../../shared/props/reflective-water.js';
import { createBatches, TAU } from './forms.js';
import { addPondFish } from './pond-fish.js';
import { addPondFrogs } from './pond-frogs.js';
import { WOOD } from './settings.js';

const pond = WOOD.pond;

export function pondDistance(x, z) {
  const dx = x - pond.x, dz = z - pond.z;
  return Math.hypot(dx / pond.radiusX, dz / pond.radiusZ) + .032 * Math.sin(dx * .34) * Math.cos(dz * .28);
}

export function floorHeight(x, z) {
  const bank = MathUtils.smoothstep(pondDistance(x, z), .82, 1.04);
  return MathUtils.lerp(pond.waterLevel - pond.depth, 0, bank);
}

export function isPondUnderwater({ x, y, z }) {
  return y < pond.waterLevel && floorHeight(x, z) < pond.waterLevel;
}

// A padded ellipse keeps ground wildlife off the sloping bank and out of the mirror.
export function crossesPond(x, z, toX, toZ) {
  const u = (x - pond.x) / pond.radiusX, v = (z - pond.z) / pond.radiusZ;
  const du = (toX - x) / pond.radiusX, dv = (toZ - z) / pond.radiusZ;
  const lengthSquared = du * du + dv * dv;
  const t = lengthSquared ? MathUtils.clamp(-(u * du + v * dv) / lengthSquared, 0, 1) : 0;
  return Math.hypot(u + du * t, v + dv * t) < 1.08;
}

export function addPond(scene) {
  // Extend the mirror under the banks so the carved terrain defines the waterline.
  const surface = createReflectiveWater(new PlaneGeometry(2.22 * pond.radiusX, 2.22 * pond.radiusZ), pond);
  surface.name = 'Woods pond';
  surface.position.set(pond.x, pond.waterLevel, pond.z);
  surface.material.transparent = true;
  surface.material.depthWrite = false;
  const underside = new Mesh(surface.geometry, new MeshBasicMaterial({
    side: BackSide, color: pond.color, transparent: true, opacity: .42, depthWrite: false,
  }));
  underside.rotation.copy(surface.rotation);
  underside.position.copy(surface.position);
  scene.add(surface, underside);
  dressPond(scene);
  const swimFish = addPondFish(scene);
  const hopFrogs = addPondFrogs(scene);

  const underwaterFog = new Color(pond.underwaterFog);
  const airFog = scene.fog.color.clone();
  const airDensity = scene.fog.density;
  return (elapsed, player, eye) => {
    swimFish(elapsed);
    hopFrogs(elapsed);
    const depth = pond.waterLevel - player.y;
    const swimming = pondDistance(player.x, player.z) < 1.04 ? MathUtils.smoothstep(depth, .1, .65) : 0;
    surface.material.uniforms.elapsed.value = elapsed * pond.flowSpeed;
    surface.material.uniforms.surfaceOpacity.value = MathUtils.lerp(1, pond.swimOpacity, swimming);
    const submerged = isPondUnderwater(eye);
    scene.fog.color.copy(submerged ? underwaterFog : airFog);
    scene.fog.density = submerged ? pond.underwaterDensity : airDensity;
  };
}

function dressPond(scene) {
  const random = createRandom(WOOD.seed + 522);
  const batches = createBatches(scene);
  const rock = new IcosahedronGeometry(1, 1);
  const stone = new MeshStandardMaterial({ roughness: .96 });
  const blade = new BufferGeometry();
  blade.setAttribute('position', new Float32BufferAttribute([
    -.04, 0, 0, .04, 0, 0, -.08, .42, .06, .15, .53, .03, .26, 1, .21,
  ], 3));
  blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  blade.computeVertexNormals();
  const plant = new MeshStandardMaterial({ side: DoubleSide, roughness: .78 });
  for (let i = 0; i < pond.bottomClusters; i++) {
    const angle = random(0, TAU), r = Math.sqrt(random()) * .88;
    const x = pond.x + Math.cos(angle) * r * pond.radiusX;
    const z = pond.z + Math.sin(angle) * r * pond.radiusZ;
    const y = floorHeight(x, z);
    const size = random(.3, 1.15);
    batches.place(rock, stone, i % 3 ? 0x536b60 : 0x8b8367, [x, y, z], [size, size * .48, size * .75], [0, angle, .19]);
    for (let j = 0; j < 5; j++) {
      const a = angle + j * 2.4;
      const px = x + Math.cos(a) * size * .85, pz = z + Math.sin(a) * size * .85;
      batches.place(blade, plant, j % 2 ? 0x4e805a : 0x84ad70, [px, floorHeight(px, pz), pz],
        [.8, Math.min(random(.5, 1.45), pond.waterLevel - floorHeight(px, pz)), 1], [0, a, 0]);
    }
  }

  const pad = new CircleGeometry(1, 22, .14, TAU - .4).rotateX(-Math.PI / 2);
  const petal = new IcosahedronGeometry(1, 1);
  for (let i = 0; i < pond.lilyPatches; i++) {
    const a = (i + random()) * TAU / pond.lilyPatches;
    const r = random(.63, .90);
    const x = pond.x + Math.cos(a) * r * pond.radiusX;
    const z = pond.z + Math.sin(a) * r * pond.radiusZ;
    for (let j = 0; j < 4; j++) {
      const angle = a + j * 2.4, spread = Math.sqrt(j) * .70;
      const px = x + Math.cos(angle) * spread, pz = z + Math.sin(angle) * spread;
      if (floorHeight(px, pz) >= pond.waterLevel) continue;
      const y = pond.waterLevel + .025 + j * .006;
      const size = random(.36, .69);
      batches.place(pad, plant, j % 2 ? 0x75974e : 0x4e8054, [px, y, pz], [size, 1, size], [0, angle, 0]);
      if (j !== 0 || i % 3 === 0) continue;
      for (let k = 0; k < 6; k++) {
        const yaw = angle + k * TAU / 6;
        batches.place(petal, plant, 0xe7b5c7, [px + Math.cos(yaw) * .095, y + .10, pz + Math.sin(yaw) * .095],
          [.14, .056, .074], [0, -yaw, .36]);
      }
      batches.place(petal, plant, 0xdcc674, [px, y + .14, pz], [.067, .056, .067]);
    }
  }
  batches.finish();
}
