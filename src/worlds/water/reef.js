import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addMesh, latheGeometry, standardMaterial } from '../../shared/helpers/assets.js';
import { createRandom, valueNoise } from '../../shared/helpers/random.js';
import { addCrystals, glowMaterial } from './glow.js';
import { exposeWorldPosition } from './shaders.js';
import { WATER } from './settings.js';
import { PLACES, SEA_LEVEL, heightAt, nearEvidence } from './terrain.js';

const random = createRandom(WATER.reef.seed);
const scratch = new THREE.Object3D();

/** Random seabed points at suitable depths. */
function scatterSeabed(count, accept) {
  const spots = [];

  for (let i = 0; i < count * 60 && spots.length < count; i++) {
    const x = random(-190, 190);
    const z = random(-215, 30);
    const height = heightAt(x, z);

    if (height < -2.5 && !nearEvidence(x, z, 6) && accept(x, z, height)) spots.push([x, height, z]);
  }

  return spots;
}

/** Coral grows in patches rather than evenly. */
function inReefPatch(x, z, height) {
  return height > -20 && valueNoise(x * 0.045 + 40, z * 0.045) > 0.48;
}

// Corals

/** A material that glows more strongly in darker water. */
function createLivingMaterial(time, options = {}) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.75, ...options });

  material.onBeforeCompile = (shader) => {
    exposeWorldPosition(shader, time);
    shader.uniforms.uReefGlow = { value: WATER.lighting.reefGlow };

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nuniform float uReefGlow;',
    ).replace(
      '#include <emissivemap_fragment>',
      `
        #include <emissivemap_fragment>

        float gloom = 1.0 - smoothstep(-20.0, -3.0, vWorld.y);
        float pulse = 0.85 + 0.15 * sin(uTime * 1.3 + vWorld.x * 0.4 + vWorld.z * 0.3);
        totalEmissiveRadiance += diffuseColor.rgb * (0.12 + 1.7 * gloom) * pulse * uReefGlow;
      `
    );
  };

  return material;
}

/** Antler coral: a trunk that forks recursively. */
function createBranchCoral() {
  const pieces = [];

  const grow = (matrix, length, radius, depth) => {
    const segment = new THREE.CylinderGeometry(radius * 0.7, radius, length, 6).translate(0, length / 2, 0);
    pieces.push(segment.applyMatrix4(matrix));

    if (depth === 0) return;

    for (let i = 0; i < 3; i++) {
      const fork = new THREE.Matrix4()
        .makeTranslation(0, length * random(0.7, 1), 0)
        .multiply(new THREE.Matrix4().makeRotationY((i / 3) * Math.PI * 2 + random(-0.5, 0.5)))
        .multiply(new THREE.Matrix4().makeRotationZ(random(0.45, 0.85)));

      grow(matrix.clone().multiply(fork), length * 0.68, radius * 0.68, depth - 1);
    }
  };

  grow(new THREE.Matrix4(), 1.1, 0.16, 2);
  return mergeGeometries(pieces);
}

/** Tube sponges: a clump of open-topped pipes. */
function createTubeCoral() {
  const tubes = [];

  for (let i = 0; i < 6; i++) {
    const height = random(0.7, 1.8);
    const radius = random(0.16, 0.3);
    const tube = new THREE.CylinderGeometry(radius * 1.15, radius * 0.75, height, 9, 1, true);
    tube.translate(random(-0.5, 0.5), height / 2, random(-0.5, 0.5));
    tubes.push(tube);
  }

  return mergeGeometries(tubes);
}

/** Brain coral: a knobbly dome. */
function createBrainCoral() {
  const dome = new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const positions = dome.attributes.position;
  const point = new THREE.Vector3();

  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i);

    const groove = Math.sin(point.x * 9 + Math.sin(point.z * 7) * 2) * Math.sin(point.z * 8);
    point.multiplyScalar(1 + groove * 0.06);

    positions.setXYZ(i, point.x, point.y * 0.75, point.z);
  }

  dome.computeVertexNormals();
  return dome;
}

/** Table coral: a wide plate on a short stalk. */
function createTableCoral() {
  return latheGeometry([
    [0.22, 0],
    [0.16, 0.7],
    [0.5, 0.95],
    [2.5, 1.2],
    [1.55, 1.18],
    [0.01, 1.12]
  ], 14);
}

function createFanTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;

  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';

  // Veins branch upward from the bottom centre.
  const vein = (x, y, angle, length, width) => {
    if (length < 9) return;

    const endX = x + Math.cos(angle) * length;
    const endY = y - Math.sin(angle) * length;

    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    for (const turn of [-0.42, 0.05, 0.45]) {
      vein(endX, endY, angle + turn + random(-0.1, 0.1), length * 0.72, Math.max(width * 0.75, 2.2));
    }
  };

  vein(128, 256, Math.PI / 2, 62, 9);
  return new THREE.CanvasTexture(canvas);
}

function createCorals(scene, time) {
  const solid = createLivingMaterial(time);
  const hollow = createLivingMaterial(time, { side: THREE.DoubleSide });
  const lace = createLivingMaterial(time, {
    alphaMap: createFanTexture(),
    alphaTest: 0.4,
    side: THREE.DoubleSide
  });

  const kinds = [
    { geometry: createBranchCoral(), material: solid, ...WATER.reef.corals.branch, accents: [[-7, -2], [8, -3], [-9, -40]] },
    { geometry: createTubeCoral(), material: hollow, ...WATER.reef.corals.tube, accents: [[-8, 1], [8, -20]] },
    { geometry: createBrainCoral(), material: solid, ...WATER.reef.corals.brain, accents: [[-5, -5], [9, -16], [-11, -43]] },
    { geometry: createTableCoral(), material: solid, ...WATER.reef.corals.table, accents: [[-9, -12], [5, -10], [0, -37]] },
    { geometry: new THREE.PlaneGeometry(2, 2).translate(0, 1, 0), material: lace, ...WATER.reef.corals.fan, accents: [[-6, -2], [7, -19]] },
  ];

  const color = new THREE.Color();

  for (const { geometry, material, count, size, accents } of kinds) {
    const spots = scatterSeabed(count, inReefPatch);
    spots.push(...accents.map(([x, z]) => [x, heightAt(x, z), z]));
    const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
    mesh.castShadow = true;

    spots.forEach(([x, y, z], i) => {
      scratch.position.set(x, y - 0.1, z);
      scratch.rotation.set(random(-0.12, 0.12), random(0, Math.PI * 2), random(-0.12, 0.12));
      scratch.scale.setScalar(random(...size));
      scratch.updateMatrix();

      mesh.setMatrixAt(i, scratch.matrix);

      color.set(WATER.reef.coralColors[Math.floor(random(0, WATER.reef.coralColors.length))]);
      mesh.setColorAt(i, color.offsetHSL(random(-0.03, 0.03), 0, random(-0.05, 0.06)));
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    scene.add(mesh);
  }
}

// Kelp

function createKelp(scene, time) {
  const geometry = new THREE.PlaneGeometry(1, 1, 2, 14).translate(0, 0.5, 0);
  const material = createLivingMaterial(time, { side: THREE.DoubleSide, color: WATER.reef.kelp.color });
  const baseCompile = material.onBeforeCompile;

  // Each strand sways from a fixed root; the tip moves the most.
  material.onBeforeCompile = (shader) => {
    baseCompile(shader);

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
        #include <begin_vertex>

        float root = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.47;
        float reach = uv.y * uv.y;

        transformed.x *= 1.0 - 0.6 * uv.y;
        transformed.x += (sin(uTime * 0.9 + root + uv.y * 5.0) * 1.3 + sin(uTime * 0.5 + root) * 0.9) * reach;
        transformed.z += cos(uTime * 0.7 + root + uv.y * 4.0) * 1.1 * reach;
      `
    );
  };

  const groves = [
    [-52, -66, 22],
    [58, -52, 18],
    [64, -128, 26],
    [-70, -130, 24]
  ];

  const spots = [];

  for (const [centerX, centerZ, radius] of groves) {
    for (let i = 0; i < 190; i++) {
      const angle = random(0, Math.PI * 2);
      const reach = Math.sqrt(random()) * radius;
      const x = centerX + Math.cos(angle) * reach;
      const z = centerZ + Math.sin(angle) * reach;
      const bed = heightAt(x, z);

      if (bed < -5) spots.push([x, bed, z]);
    }
  }

  const kelp = new THREE.InstancedMesh(geometry, material, spots.length);
  const color = new THREE.Color();

  spots.forEach(([x, y, z], i) => {
    const waterAbove = SEA_LEVEL - y;

    scratch.position.set(x, y - 0.2, z);
    scratch.rotation.set(0, random(0, Math.PI), 0);
    scratch.scale.set(random(0.4, 0.75), waterAbove * random(0.55, 0.93), 1);
    scratch.updateMatrix();

    kelp.setMatrixAt(i, scratch.matrix);
    kelp.setColorAt(i, color.setHSL(random(...WATER.reef.kelp.hue), WATER.reef.kelp.saturation, random(...WATER.reef.kelp.lightness)));
  });

  kelp.instanceMatrix.needsUpdate = true;
  if (kelp.instanceColor) kelp.instanceColor.needsUpdate = true;
  scene.add(kelp);
}

// Anemones

function createAnemones(scene) {
  const tentacles = [];

  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const tentacle = new THREE.CylinderGeometry(0.035, 0.07, 0.9, 5).translate(0, 0.45, 0);

    tentacle.rotateZ(0.25 + (i % 3) * 0.22).rotateY(angle);
    tentacle.translate(Math.cos(angle) * 0.2, 0.2, Math.sin(angle) * 0.2);
    tentacles.push(tentacle);
  }

  const geometry = mergeGeometries(tentacles);

  const { colors, perColor, glow, size } = WATER.reef.anemones;
  for (const color of colors) {
    const spots = scatterSeabed(perColor, (x, z, height) => height > -32 && height < -6);
    const mesh = new THREE.InstancedMesh(geometry, glowMaterial(color, glow), spots.length);

    spots.forEach(([x, y, z], i) => {
      scratch.position.set(x, y, z);
      scratch.rotation.set(0, random(0, Math.PI * 2), 0);
      scratch.scale.setScalar(random(...size));
      scratch.updateMatrix();
      mesh.setMatrixAt(i, scratch.matrix);
    });

    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
  }
}

// Destinations

/** The Glow Hollow: crystal spires surrounding a giant open clam. */
function createHollow(scene) {
  const [x, z] = PLACES.hollow;
  const floor = heightAt(x, z);
  const colors = WATER.reef.hollowCrystals;

  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + random(-0.15, 0.15);
    const reach = random(9, 19);
    const spireX = x + Math.cos(angle) * reach;
    const spireZ = z + Math.sin(angle) * reach;

    addCrystals(scene, [spireX, heightAt(spireX, spireZ) - 0.3, spireZ], colors[i % colors.length], {
      scale: random(1.6, 3.6), count: 6, random
    });
  }

  const shell = new THREE.SphereGeometry(1, 30, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const positions = shell.attributes.position;

  for (let i = 0; i < positions.count; i++) {
    const angle = Math.atan2(positions.getZ(i), positions.getX(i));
    const ridge = 1 + 0.07 * Math.cos(angle * 14);

    positions.setXYZ(
      i,
      positions.getX(i) * ridge,
      positions.getY(i) * 0.42,
      positions.getZ(i) * ridge
    );
  }

  shell.computeVertexNormals();

  const nacre = new THREE.MeshStandardMaterial({
    color: '#ffe3f7',
    roughness: 0.25,
    metalness: 0.3,
    emissive: '#b79bff',
    emissiveIntensity: 0.5,
    side: THREE.DoubleSide
  });

  const clam = new THREE.Group();
  clam.position.set(x, floor + 0.4, z);
  scene.add(clam);

  const lower = addMesh(clam, shell, nacre, [0, 0.4, 0]);
  lower.scale.setScalar(3.4);
  lower.rotation.x = Math.PI;

  const lid = new THREE.Group();
  lid.position.set(0, 0.5, 3.2);
  clam.add(lid);

  const upper = addMesh(lid, shell, nacre, [0, 0, -3.2]);
  upper.scale.setScalar(3.4);
  lid.rotation.x = 0.95;

  const light = new THREE.PointLight('#6fdcff', 22, 40, 1.6);
  light.position.set(x, floor + 5, z);
  scene.add(light);
}

/** The Drowned Gate: broken columns with glowing bands. */
function createGate(scene) {
  const [x, z] = PLACES.gate;
  const stone = standardMaterial('#c9c2b2');
  const columnGeometry = new THREE.CylinderGeometry(0.85, 1, 1, 12);
  const band = new THREE.TorusGeometry(0.98, 0.09, 6, 20).rotateX(Math.PI / 2);

  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const columnX = x + Math.cos(angle) * 8.5;
    const columnZ = z + Math.sin(angle) * 8.5;
    const bed = heightAt(columnX, columnZ);
    const height = i % 3 === 1 ? random(2.5, 4) : random(6.5, 9);

    const shaft = addMesh(scene, columnGeometry, stone, [columnX, bed + height / 2 - 0.3, columnZ]);
    shaft.scale.y = height;
    shaft.rotation.z = random(-0.06, 0.06);

    addMesh(scene, new THREE.BoxGeometry(2.4, 0.5, 2.4), stone, [columnX, bed + height - 0.1, columnZ]);
    addMesh(scene, band, glowMaterial('#b79bff', 2.6), [columnX, bed + height * 0.55, columnZ]);
  }

  // A lintel still spans two of the columns.
  const lintel = addMesh(scene, new THREE.BoxGeometry(8.2, 0.9, 1.9), stone, [
    x + 8.1,
    heightAt(x + 8, z) + 8.6,
    z + 3.4
  ]);

  lintel.rotation.y = Math.PI / 2 - 0.48;

  addCrystals(scene, [x, heightAt(x, z) - 0.2, z], '#b79bff', {
    scale: 2.2, count: 7, random
  });
}

export function createReef(scene, time) {
  createCorals(scene, time);
  createKelp(scene, time);
  createAnemones(scene);
  createHollow(scene);
  createGate(scene);
}
