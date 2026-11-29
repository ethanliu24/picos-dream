import * as THREE from 'three';
import { addHalo, addMesh, standardMaterial } from '../../shared/helpers/assets.js';
import { createRandom } from '../../shared/helpers/random.js';
import { addCrystals, addLantern, addLanternPost, coastGlowMaterial } from './glow.js';
import { PLACES, beachPoint, heightAt } from './terrain.js';
import { WATER } from './settings.js';

const random = createRandom(77);

const { wood: WOOD, darkWood: DARK_WOOD, bamboo: BAMBOO, thatch: THATCH, cream: CREAM,
  fabrics: FABRICS } = WATER.coast.palette;

const box = new THREE.BoxGeometry(1, 1, 1);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 12);
const sphere = new THREE.SphereGeometry(1, 20, 14);

/** Places a group on the terrain. */
function placeGroup(scene, [x, z], facing = 0) {
  const group = new THREE.Group();
  group.position.set(x, heightAt(x, z), z);
  group.rotation.y = facing;
  scene.add(group);
  return group;
}

function part(parent, geometry, color, position, scale, options = {}) {
  const material = typeof color === 'string' ? standardMaterial(color) : color;
  const mesh = addMesh(parent, geometry, material, position, options);
  mesh.scale.set(...scale);
  return mesh;
}

/** Stripes for parasols, towels, and beach balls. */
function stripedMaterial(color, stripes = 6) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 8;
  const ctx = canvas.getContext('2d');
  const width = canvas.width / (stripes * 2);

  for (let i = 0; i < stripes * 2; i++) {
    ctx.fillStyle = i % 2 ? CREAM : color;
    ctx.fillRect(i * width, 0, width + 1, 8);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, side: THREE.DoubleSide, roughness: 0.8 });
}

function createSign(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;

  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#ffe3a6';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 108);
  ctx.fillStyle = '#fff1c9';
  ctx.font = '600 62px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 68);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  return new THREE.MeshStandardMaterial({
    map: texture,
    emissive: '#ffe3a6',
    emissiveIntensity: 0.12 * WATER.coast.glow
  });
}

function createTikiBar(scene) {
  const bar = placeGroup(scene, PLACES.hut, -0.1);

  part(bar, box, WOOD, [0, 0.2, 0], [10, 0.4, 8]);

  for (const x of [-4.4, 4.4]) {
    for (const z of [-3.4, 3.4]) part(bar, cylinder, BAMBOO, [x, 2.4, z], [0.2, 4.4, 0.2]);
  }

  const roof = new THREE.ConeGeometry(8.2, 3.4, 4).rotateY(Math.PI / 4);
  part(bar, roof, THATCH, [0, 6.1, 0], [1, 1, 0.82]);
  part(bar, roof, '#b68f47', [0, 5.0, 0], [1.14, 0.55, 0.94]);

  part(bar, box, DARK_WOOD, [0, 1.2, -2.6], [7.4, 1.6, 0.9]);
  part(bar, box, BAMBOO, [0, 2.06, -2.7], [7.9, 0.16, 1.4]);

  for (const x of [-2.7, -0.9, 0.9, 2.7]) {
    part(bar, cylinder, DARK_WOOD, [x, 0.95, -4.1], [0.09, 1.1, 0.09]);
    part(bar, cylinder, FABRICS[2], [x, 1.55, -4.1], [0.42, 0.14, 0.42]);
  }

  part(bar, box, DARK_WOOD, [0, 2.6, 3], [7.4, 0.14, 0.7]);

  const bottleColors = ['#7afcff', '#ff8fd0', '#ffd66b', '#a78bfa', '#69f0ae'];

  for (let i = 0; i < 9; i++) {
    const color = bottleColors[i % bottleColors.length];
    part(bar, cylinder, coastGlowMaterial(color, 2), [-3.2 + i * 0.8, 3.0, 3], [0.13, 0.62, 0.13]);
  }

  const sign = addMesh(bar, new THREE.PlaneGeometry(5, 1.25), createSign('LUMEN COVE'), [0, 4.35, -3.6]);
  sign.rotation.y = Math.PI;

  for (const x of [-3.3, 3.3]) addLantern(bar, [x, 3.7, -3.7], '#ffc46b');
  addLantern(bar, [0, 3.6, 0], '#ff9f6b');
}

/** Parasols and loungers. */
function createLounger(parent, x, color) {
  const lounger = new THREE.Group();
  lounger.position.set(x, 0, 0);
  parent.add(lounger);

  part(lounger, box, WOOD, [0, 0.42, 0.3], [1.1, 0.12, 2.3]);
  part(lounger, box, color, [0, 0.52, 0.3], [0.96, 0.12, 2.15]);

  const back = part(lounger, box, color, [0, 0.95, 1.75], [0.96, 0.12, 1.25]);
  back.rotation.x = -0.9;

  for (const side of [-0.45, 0.45]) {
    for (const z of [-0.6, 1.2]) part(lounger, box, WOOD, [side, 0.2, z], [0.1, 0.4, 0.1]);
  }
}

function createParasolSet(scene, angle, color, index) {
  const set = placeGroup(scene, beachPoint(angle, 9 + (index % 2) * 3), angle);

  part(set, cylinder, CREAM, [0, 2.1, 0], [0.07, 4.2, 0.07]);

  const canopy = new THREE.ConeGeometry(3.1, 1.0, 12, 1, true);
  const shade = part(set, canopy, stripedMaterial(color), [0, 4.1, 0], [1, 1, 1]);
  shade.rotation.z = 0.08;

  part(set, sphere, color, [0, 4.7, 0], [0.14, 0.14, 0.14]);

  createLounger(set, -1.5, color);
  createLounger(set, 1.5, color);

  part(set, cylinder, WOOD, [0, 0.35, -0.5], [0.42, 0.7, 0.42]);
  part(set, cylinder, coastGlowMaterial('#7afcff', 1.8), [0.1, 0.92, -0.5], [0.2, 0.42, 0.1]);

  const towel = part(set, box, stripedMaterial(FABRICS[(index + 2) % FABRICS.length], 4), [3.6, 0.06, -1], [1.5, 0.05, 3]);
  towel.rotation.y = random(-0.4, 0.4);
}

/** Campfire and surrounding benches. */
function createCampfire(scene) {
  const camp = placeGroup(scene, beachPoint(-0.085, 13));
  const stone = standardMaterial('#8f8a84');

  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    part(camp, sphere, stone, [Math.cos(angle) * 1.1, 0.14, Math.sin(angle) * 1.1], [0.33, 0.24, 0.3]);
  }

  for (let i = 0; i < 4; i++) {
    const log = part(camp, cylinder, DARK_WOOD, [0, 0.3, 0], [0.13, 1.7, 0.13]);
    log.rotation.order = 'YXZ';
    log.rotation.set(Math.PI / 2.6, (i / 4) * Math.PI * 2, 0);
  }

  const flames = [];
  const cone = new THREE.ConeGeometry(0.42, 1.3, 8);

  for (const [color, size] of [
    ['#ff7b2e', 1],
    ['#ffc247', 0.7],
    ['#fff0a1', 0.42]
  ]) {
    const flame = addMesh(camp, cone, coastGlowMaterial(color, 1.8), [0, 0.5 + size * 0.5, 0], { shadows: false });
    flame.userData.size = size;
    flames.push(flame);
  }

  addHalo(camp, [0, 1.1, 0], 6, '#ff9a4a', 0.35 * WATER.coast.glow);

  const light = new THREE.PointLight('#ff9a4a', 14 * WATER.coast.glow, 16, 2);
  light.position.y = 1.4;
  camp.add(light);

  for (const angle of [0.6, 2.2, 3.9, 5.3]) {
    const bench = part(camp, cylinder, WOOD, [Math.cos(angle) * 3.1, 0.38, Math.sin(angle) * 3.1], [0.38, 2.3, 0.38]);
    bench.rotation.set(Math.PI / 2, 0, angle);
  }

  function animate(elapsed) {
    flames.forEach((flame, i) => {
      const flicker = 1 + Math.sin(elapsed * (9 + i * 3.7) + i) * 0.14;
      flame.scale.set(flame.userData.size, flame.userData.size * flicker, flame.userData.size);
      flame.rotation.y = elapsed * (1 + i);
    });

    light.intensity = (14 + Math.sin(elapsed * 11) * 2.5) * WATER.coast.glow;
  }

  return { animate, position: camp.localToWorld(new THREE.Vector3(0, 0.5, 0)) };
}

function createSurfboards(scene) {
  const [hutX, hutZ] = PLACES.hut;
  const rack = placeGroup(scene, [hutX + 9.5, hutZ - 31], -0.3);

  part(rack, box, WOOD, [0, 1.25, 0], [5.2, 0.14, 0.14]);

  for (const x of [-2.5, 2.5]) part(rack, box, WOOD, [x, 0.7, 0], [0.16, 1.4, 0.16]);

  FABRICS.slice(0, 4).forEach((color, i) => {
    const board = part(rack, sphere, color, [-1.8 + i * 1.2, 1.85, -0.45], [0.52, 1.95, 0.07]);
    board.rotation.x = 0.24;
    part(board, box, CREAM, [0, 0, 1.05], [0.12, 1.5, 0.2]);
  });
}

function createSandcastle(scene) {
  const castle = placeGroup(scene, beachPoint(0.13, 5.5));
  const sand = standardMaterial('#efd29c');
  const cone = new THREE.ConeGeometry(1, 1, 10);

  part(castle, box, sand, [0, 0.45, 0], [2.3, 0.9, 2.3]);

  for (const [x, z] of [[-1.15, -1.25], [1.15, -1.15], [-1.15, 1.25], [1.15, 1.25]]) {
    part(castle, cylinder, sand, [x, 0.75, z], [0.45, 1.5, 0.45]);
    part(castle, cone, sand, [x, 1.8, z], [0.52, 0.6, 0.52]);
  }

  part(castle, cylinder, sand, [0, 1.4, 0], [0.62, 1.2, 0.62]);
  part(castle, cone, sand, [0, 2.4, 0], [0.7, 0.8, 0.7]);

  part(castle, cylinder, CREAM, [0, 3.2, 0], [0.03, 1, 0.03]);
  part(castle, box, FABRICS[0], [0.3, 3.5, 0], [0.6, 0.34, 0.03]);

  part(castle, new THREE.CylinderGeometry(0.42, 0.32, 0.6, 12), FABRICS[1], [2.4, 0.3, 0.8], [1, 1, 1]);
  part(castle, sphere, stripedMaterial(FABRICS[0], 4), [-2.6, 0.6, 1.4], [0.6, 0.6, 0.6]);
}

/** Shells and starfish along the waterline. */
function createTideline(scene) {
  const scratch = new THREE.Object3D();
  const star = new THREE.CylinderGeometry(0.36, 0.36, 0.09, 5);
  const shell = new THREE.SphereGeometry(0.26, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);

  const kinds = [
    [star, standardMaterial('#ff8a65')],
    [shell, standardMaterial('#ffd9e6', { roughness: 0.4 })],
    [star, standardMaterial('#f783ac')]
  ];

  for (const [geometry, material] of kinds) {
    const count = 60;
    const mesh = new THREE.InstancedMesh(geometry, material, count);

    for (let i = 0; i < count; i++) {
      const [x, z] = beachPoint(random(-0.75, 0.75), random(0.5, 7));
      scratch.position.set(x, heightAt(x, z) + 0.04, z);
      scratch.rotation.set(0, random(0, 6), 0);
      scratch.scale.setScalar(random(0.6, 1.3));
      scratch.updateMatrix();
      mesh.setMatrixAt(i, scratch.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

/** A strand of bulbs sagging between two points. */
function createStringLights(scene, from, to, colors) {
  const bulb = new THREE.SphereGeometry(0.13, 8, 6);
  const span = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const count = Math.round(span / 1.1);

  for (let i = 0; i < count; i++) {
    const t = i / count;
    const sag = Math.sin(t * Math.PI) * span * 0.09;

    addMesh(scene, bulb, coastGlowMaterial(colors[i % colors.length], 3), [
      THREE.MathUtils.lerp(from[0], to[0], t),
      THREE.MathUtils.lerp(from[1], to[1], t) - sag,
      THREE.MathUtils.lerp(from[2], to[2], t)
    ], { shadows: false });
  }
}

function createFestoons(scene) {
  const colors = WATER.coast.palette.festoonLights;
  const [hutX, hutZ] = PLACES.hut;

  const poles = [
    [hutX + 6, hutZ - 6],
    [hutX + 11, hutZ - 10],
    [hutX + 16, hutZ - 7]
  ].map(([x, z]) => {
    const y = heightAt(x, z);
    part(scene, cylinder, BAMBOO, [x, y + 2.6, z], [0.1, 5.2, 0.1]);
    return [x, y + 5.1, z];
  });

  for (let i = 0; i < poles.length - 1; i++) {
    createStringLights(scene, poles[i], poles[i + 1], colors);
  }
}

/** Lanterns along the pier path, with crystals in the sand. */
function createWaymarkers(scene) {
  const [pierX, pierZ] = PLACES.pier;

  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const x = THREE.MathUtils.lerp(8, pierX - 3, t);
    const z = THREE.MathUtils.lerp(34, pierZ + 6, t) + Math.sin(t * Math.PI) * 4;

    addLanternPost(scene, [x, heightAt(x, z), z], '#ffd27a').rotation.y = random(0, 6);
  }

  const crystalColors = ['#7afcff', '#aff8fd', '#b79bff'];

  [-0.62, -0.38, -0.2, 0.26, 0.47, 0.71].forEach((angle, i) => {
    const [x, z] = beachPoint(angle, random(2, 16));
    addCrystals(scene, [x, heightAt(x, z) - 0.1, z], crystalColors[i % 3], {
      scale: random(0.8, 1.5),
      glowScale: WATER.coast.glow,
      random
    });
  });
}

export function createBeach(scene) {
  createTikiBar(scene);

  [-0.3, -0.19, 0.09, 0.2, 0.31].forEach((angle, i) => {
    createParasolSet(scene, angle, FABRICS[(i + 1) % FABRICS.length], i);
  });

  const campfire = createCampfire(scene);

  createSurfboards(scene);
  createSandcastle(scene);
  createTideline(scene);
  createFestoons(scene);
  createWaymarkers(scene);

  return { animate: campfire.animate, campfirePosition: campfire.position };
}
