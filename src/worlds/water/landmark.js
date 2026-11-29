import * as THREE from 'three';
import { addHalo, addMesh, latheGeometry, standardMaterial } from '../../shared/helpers/assets.js';
import { createRandom } from '../../shared/helpers/random.js';
import { createRockMaterial, roughen } from './flora.js';
import { addCrystals, addLantern, addLanternPost, coastGlowMaterial, getFadeTexture } from './glow.js';
import { PLACES, SEA_LEVEL, heightAt } from './terrain.js';
import { WATER } from './settings.js';

const random = createRandom(311);

const { wood: WOOD, darkWood: DARK_WOOD, thatch: THATCH, cream: CREAM, coral: CORAL } = WATER.coast.palette;

const box = new THREE.BoxGeometry(1, 1, 1);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 12);

function part(parent, geometry, color, position, scale) {
  const material = typeof color === 'string' ? standardMaterial(color) : color;
  const mesh = addMesh(parent, geometry, material, position);
  mesh.scale.set(...scale);
  return mesh;
}

function bob(x, z, elapsed) {
  return Math.sin(x * 0.09 + z * 0.05 + elapsed * 0.9) * 0.22
    + Math.sin(elapsed * 1.15 - x * 0.05) * 0.12;
}

const PIER_DECK = 1.7;
const PIER_WIDTH = 3.4;
const [pierX, pierStart] = PLACES.pier;
const [pierEndX, pierEnd] = PLACES.pierEnd;

export const PIER_PLATFORMS = [
  { y: PIER_DECK, minX: pierX - PIER_WIDTH / 2, maxX: pierX + PIER_WIDTH / 2, minZ: pierEnd, maxZ: pierStart + 0.35 },
  { y: PIER_DECK, minX: pierEndX - 5, maxX: pierEndX + 5, minZ: pierEnd - 9, maxZ: pierEnd + 1 },
];

function createPier(scene) {
  const [x, startZ] = PLACES.pier;
  const endZ = PLACES.pierEnd[1];
  const width = PIER_WIDTH;
  const plankCount = Math.round((startZ - endZ) / 0.8);

  const planks = new THREE.InstancedMesh(box, standardMaterial(WOOD), plankCount);
  planks.castShadow = planks.receiveShadow = true;

  const scratch = new THREE.Object3D();

  for (let i = 0; i < plankCount; i++) {
    scratch.position.set(x + random(-0.06, 0.06), PIER_DECK - 0.08, startZ - i * 0.8);
    scratch.rotation.set(0, random(-0.02, 0.02), 0);
    scratch.scale.set(width, 0.16, 0.7);
    scratch.updateMatrix();
    planks.setMatrixAt(i, scratch.matrix);
  }

  planks.instanceMatrix.needsUpdate = true;
  scene.add(planks);

  for (let z = startZ - 2, i = 0; z > endZ; z -= 7, i++) {
    for (const side of [-1, 1]) {
      const pileX = x + (side * width) / 2;
      const bed = heightAt(pileX, z);
      const top = PIER_DECK + 0.9;
      part(scene, cylinder, DARK_WOOD, [pileX, (top + bed) / 2, z], [0.17, top - bed, 0.17]);
    }

    const side = i % 2 ? -1 : 1;
    const post = addLanternPost(scene, [x + (side * width) / 2, PIER_DECK, z], '#ffd27a');
    post.rotation.y = side > 0 ? 0 : Math.PI;
  }

  const [endX] = PLACES.pierEnd;
  const deck = new THREE.Group();
  deck.position.set(endX, PIER_DECK, endZ - 4);
  scene.add(deck);

  part(deck, box, WOOD, [0, -0.1, 0], [10, 0.2, 10]);

  for (const cornerX of [-4.5, 4.5]) {
    for (const cornerZ of [-4.5, 4.5]) {
      const bed = heightAt(endX + cornerX, endZ - 4 + cornerZ) - PIER_DECK;
      part(deck, cylinder, DARK_WOOD, [cornerX, (4 + bed) / 2, cornerZ], [0.2, 4 - bed, 0.2]);
    }
  }

  const roof = new THREE.ConeGeometry(8, 3, 4).rotateY(Math.PI / 4);
  part(deck, roof, THATCH, [0, 5.4, 0], [1, 1, 1]);
  part(deck, box, DARK_WOOD, [0, 0.55, -3.6], [5, 0.16, 1]);

  addLantern(deck, [0, 3.3, 0], '#aaffff');

  for (const corner of [-4.5, 4.5]) {
    addLantern(deck, [corner, 3.2, -4.5], '#ffd27a');
  }
}

function createBandTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 256;

  const ctx = canvas.getContext('2d');

  for (let band = 0; band < 5; band++) {
    ctx.fillStyle = band % 2 ? '#e8503f' : '#fffafe';
    ctx.fillRect(0, band * 51.2, 8, 52);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createLighthouse(scene) {
  const [x, z] = PLACES.lighthouse;
  const tower = new THREE.Group();

  tower.position.set(x, heightAt(x, z) - 0.3, z);
  scene.add(tower);

  part(tower, cylinder, '#b9b1a6', [0, 0.8, 0], [4.6, 1.6, 4.6]);

  const shaft = latheGeometry([
    [3.6, 1.6],
    [2.9, 12],
    [2.4, 22],
    [2.7, 23]
  ], 28);

  addMesh(tower, shaft, new THREE.MeshStandardMaterial({
    map: createBandTexture(),
    roughness: 0.8
  }), [0, 0, 0]);

  part(tower, box, coastGlowMaterial('#ffc77a', 1.6), [0, 3.1, 3.45], [1.3, 2.6, 0.3]);

  for (const [height, radius] of [[9, 3.05], [15, 2.72]]) {
    part(tower, box, coastGlowMaterial('#ffc77a', 2), [0, height, radius], [0.7, 1.1, 0.3]);
  }

  part(tower, cylinder, DARK_WOOD, [0, 23.2, 0], [3.7, 0.4, 3.7]);

  const rail = addMesh(
    tower,
    new THREE.TorusGeometry(3.55, 0.07, 6, 28),
    standardMaterial(DARK_WOOD),
    [0, 24.4, 0]
  );

  rail.rotation.x = Math.PI / 2;

  const glass = new THREE.MeshStandardMaterial({
    color: '#adfeff',
    transparent: true,
    opacity: 0.35,
    roughness: 0.1,
    depthWrite: false
  });

  addMesh(tower, new THREE.CylinderGeometry(2, 2, 3, 16, 1, true), glass, [0, 25, 0], {
    shadows: false
  });

  addMesh(tower, new THREE.SphereGeometry(0.9, 16, 12), coastGlowMaterial('#fff3c4', 6), [0, 25, 0], {
    shadows: false
  });

  addHalo(tower, [0, 25, 0], 16, '#ffe9a8', 0.5 * WATER.coast.glow);

  part(tower, new THREE.ConeGeometry(2.7, 2.2, 16), '#e8503f', [0, 27.6, 0], [1, 1, 1]);
  part(tower, cylinder, DARK_WOOD, [0, 29.2, 0], [0.08, 1.4, 0.08]);

  const beams = new THREE.Group();
  beams.position.y = 25;
  tower.add(beams);

  const beamGeometry = new THREE.CylinderGeometry(6, 0.4, 95, 20, 1, true)
    .translate(0, 47.5, 0)
    .rotateZ(-Math.PI / 2);

  const beamMaterial = new THREE.MeshBasicMaterial({
    color: '#afffec',
    transparent: true,
    alphaMap: getFadeTexture(),
    opacity: 0.16 * WATER.coast.glow,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  for (const turn of [0, Math.PI]) {
    const beam = new THREE.Mesh(beamGeometry, beamMaterial);
    beam.rotation.y = turn;
    beams.add(beam);
  }

  return (elapsed) => {
    beams.rotation.y = elapsed * 0.35;
  };
}

function createSeaRocks(scene, time) {
  const rock = createRockMaterial(time);
  const grass = standardMaterial('#6dbb5f');
  const [archX, archZ] = PLACES.arch;

  const arch = addMesh(
    scene,
    roughen(new THREE.TorusGeometry(12, 3.6, 9, 22, Math.PI).toNonIndexed(), 0.45, 0.35),
    rock,
    [archX, -2, archZ]
  );

  arch.geometry.computeVertexNormals();
  arch.rotation.y = 0.5;
  arch.scale.set(1, 1.15, 1.25);

  addCrystals(scene, [archX, 15.5, archZ], '#7afcff', { scale: 1.6, glowScale: WATER.coast.glow, random });

  const stacks = [
    [archX - 22, archZ + 14, 13, 4.2],
    [archX + 20, archZ - 16, 9, 3.2],
    [-62, -152, 27.5, 4],
    [74, -144, 9, 3.4],
    [76, -138, 22, 4],
    [150, -100, 15, 5]
  ];

  stacks.forEach(([x, z, height, radius], i) => {
    const bed = heightAt(x, z);

    const geometry = roughen(
      new THREE.CylinderGeometry(radius * 0.62, radius, height - bed, 9, 5).toNonIndexed(),
      0.5,
      0.3
    );

    addMesh(scene, geometry, rock, [x, (height + bed) / 2, z]).rotation.y = i * 1.3;

    part(scene, new THREE.SphereGeometry(1, 10, 6), grass, [x, height - 0.2, z], [
      radius * 0.66, 0.7, radius * 0.66
    ]);

    if (i % 2 === 0) {
      addCrystals(scene, [x, height + 0.3, z], i % 4 === 0 ? '#7afcff' : '#b79bff', {
        scale: 1.3,
        glowScale: WATER.coast.glow,
        random
      });
    }
  });
}

function createSailboat(scene, [x, z], heading, sailColor) {
  const boat = new THREE.Group();
  boat.position.set(x, SEA_LEVEL, z);
  boat.rotation.y = heading;
  scene.add(boat);

  const hull = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);

  part(boat, hull, CREAM, [0, 0.75, 0], [1.5, 1.5, 4.4]);
  part(boat, hull, CORAL, [0, 0.4, 0], [1.53, 1.1, 4.45]);
  part(boat, box, WOOD, [0, 0.72, 0], [2.5, 0.1, 7.2]);
  part(boat, box, WOOD, [0, 1.1, 1.2], [1.5, 0.7, 2.1]);

  part(boat, cylinder, DARK_WOOD, [0, 5.4, -0.4], [0.09, 9.4, 0.09]);
  part(boat, cylinder, DARK_WOOD, [0, 1.75, 1.9], [0.06, 4.4, 0.06]).rotation.z = Math.PI / 2;

  const sailMaterial = new THREE.MeshStandardMaterial({
    color: sailColor,
    side: THREE.DoubleSide,
    roughness: 0.9
  });

  const triangle = (points) => {
    const shape = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)));
    const sail = addMesh(boat, new THREE.ShapeGeometry(shape), sailMaterial, [0, 0, 0]);
    sail.rotation.y = -Math.PI / 2;
    return sail;
  };

  triangle([
    [-0.2, 2.2],
    [-0.2, 9.8],
    [3.9, 2.2]
  ]);

  triangle([
    [-0.7, 1.6],
    [-0.7, 8.6],
    [-4.1, 1.6]
  ]);

  addLantern(boat, [0, 2.6, 3.9], '#ffd27a');

  return (elapsed) => {
    boat.position.y = SEA_LEVEL + bob(x, z, elapsed) * 0.8;
    boat.rotation.z = Math.sin(elapsed * 0.8 + x) * 0.045;
    boat.rotation.x = Math.sin(elapsed * 0.6 + z) * 0.03;
  };
}

function createBuoy(scene, [x, z], color) {
  const buoy = new THREE.Group();
  buoy.position.set(x, SEA_LEVEL, z);
  scene.add(buoy);

  part(buoy, new THREE.SphereGeometry(1, 14, 10), CORAL, [0, 0.1, 0], [0.8, 0.6, 0.8]);
  part(buoy, new THREE.CylinderGeometry(0.16, 0.5, 1.5, 10), CREAM, [0, 1, 0], [1, 1, 1]);

  addMesh(buoy, new THREE.SphereGeometry(0.26, 10, 8), coastGlowMaterial(color, 4), [0, 1.95, 0], {
    shadows: false
  });

  addHalo(buoy, [0, 1.95, 0], 3.5, color, 0.4 * WATER.coast.glow);

  return (elapsed) => {
    buoy.position.y = SEA_LEVEL + bob(x, z, elapsed);
    buoy.rotation.z = Math.sin(elapsed * 1.1 + x) * 0.12;
  };
}

export function createLandmarks(scene, time) {
  createPier(scene);
  createSeaRocks(scene, time);

  const [pierX, pierZ] = PLACES.pierEnd;

  const animations = [
    createLighthouse(scene),
    createSailboat(scene, [pierX + 9.5, pierZ + 2], 0.15, '#fffaf0'),
    createSailboat(scene, [-52, -22], 1.9, '#ffd9a6'),
    createSailboat(scene, [58, -96], -0.8, '#ffc9d6'),
    createSailboat(scene, [-20, -165], 2.6, '#d9f3ff'),

    createBuoy(scene, [PLACES.hollow[0] + 5, PLACES.hollow[1] + 4], '#7afcff'),
    createBuoy(scene, [PLACES.gate[0] + 6, PLACES.gate[1]], '#b79bff'),
    createBuoy(scene, [-48, -104], '#ffd66b'),
    createBuoy(scene, [48, -104], '#ffd66b')
  ];

  return {
    animate(elapsed) {
      for (const animate of animations) animate(elapsed);
    }
  };
}
