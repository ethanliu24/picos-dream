import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRandom, valueNoise } from '../../shared/helpers/random.js';
import { coastGlowMaterial } from './glow.js';
import { exposeWorldPosition } from './shaders.js';
import { PLACES, SEA_LEVEL, coastDistance, heightAt, nearEvidence } from './terrain.js';
import { WATER } from './settings.js';

const random = createRandom(WATER.flora.seed);
const scratch = new THREE.Object3D();

function scatter(count, accept, { range = 230, attempts = 40 } = {}) {
  const spots = [];

  for (let i = 0; i < count * attempts && spots.length < count; i++) {
    const x = random(-range, range);
    const z = random(-range, range) + 20;
    const height = heightAt(x, z);

    if (accept(x, z, height, coastDistance(x, z))) spots.push([x, height, z]);
  }

  return spots;
}

function isClearing(x, z) {
  const near = ([px, pz], radius) => Math.hypot(x - px, z - pz) < radius;
  return near(PLACES.spawn, 9) || near(PLACES.hut, 11) || near(PLACES.pier, 7);
}

function createFrondTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;

  const ctx = canvas.getContext('2d');
  const leaflets = 46;

  for (let i = 0; i < leaflets; i++) {
    const along = i / (leaflets - 1);
    const y = 500 - along * 480;
    const reach = 118 * Math.sin(Math.PI * along ** 0.55) + 6;
    const shade = 95 + Math.round(70 * along + random(-12, 12));

    ctx.fillStyle = `rgb(${Math.round(shade * 0.42)}, ${shade + 55}, ${Math.round(shade * 0.5)})`;

    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(128, y + 7);
      ctx.lineTo(128 + side * reach, y - reach * 0.42);
      ctx.lineTo(128, y - 7);
      ctx.fill();
    }
  }

  ctx.fillStyle = '#b9d98a';
  ctx.fillRect(125, 10, 6, 500);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createFrond(length, width, droop) {
  const geometry = new THREE.PlaneGeometry(width, length, 2, 9);
  const positions = geometry.attributes.position;

  for (let i = 0; i < positions.count; i++) {
    const across = positions.getX(i);
    const along = positions.getY(i) / length + 0.5;
    const bend = along * droop;

    positions.setXYZ(
      i,
      across,
      (-length * (1 - Math.cos(bend))) / droop - Math.abs(across) * 0.35 * along,
      (length * Math.sin(bend)) / droop
    );
  }

  geometry.computeVertexNormals();
  return geometry;
}

function createCrownGeometry() {
  const fronds = [];
  const count = 13;

  for (let i = 0; i < count; i++) {
    const upper = i % 2 === 0;
    const frond = createFrond(random(5.6, 7.4), 2.7, upper ? 1.25 : 1.7);

    frond.rotateX(-(upper ? random(0.5, 0.95) : random(0.05, 0.3)));
    frond.rotateY((i / count) * Math.PI * 2 + random(-0.2, 0.2));
    fronds.push(frond);
  }

  return mergeGeometries(fronds);
}

function createTrunkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;

  const ctx = canvas.getContext('2d');

  for (let band = 0; band < 16; band++) {
    const shade = 105 + (band % 2) * 28 + random(-8, 8);

    ctx.fillStyle = `rgb(${shade + 35}, ${shade}, ${shade - 40})`;
    ctx.fillRect(0, band * 16, 32, 16);
    ctx.fillStyle = 'rgba(60, 40, 25, 0.55)';
    ctx.fillRect(0, band * 16, 32, 3);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createTrunkGeometry(height, lean) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.6, 0),
    new THREE.Vector3(lean * 0.6, height * 0.5, 0),
    new THREE.Vector3(lean, height, 0)
  ]);

  const trunk = new THREE.TubeGeometry(curve, 14, 0.36, 7);

  const uv = trunk.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));

  const base = new THREE.CylinderGeometry(0.4, 0.78, 1.5, 7).translate(0, 0.2, 0);
  const coconuts = [-1, 0, 1].map((side) =>
    new THREE.SphereGeometry(0.34, 8, 6).translate(
      lean + side * 0.42,
      height - 0.5,
      side ? 0.1 : 0.42
    )
  );

  return mergeGeometries([trunk, base, ...coconuts]);
}

function createPalms(scene, time) {
  const trunkMaterial = new THREE.MeshStandardMaterial({
    map: createTrunkTexture(),
    roughness: 0.95
  });

  const crownMaterial = new THREE.MeshStandardMaterial({
    map: createFrondTexture(),
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.7
  });

  crownMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `
          #include <begin_vertex>
          float tip = dot(position, position) / 40.0;
          float gust = uTime * 1.6 + instanceMatrix[3].x * 0.4 + instanceMatrix[3].z * 0.3;
          transformed.y += sin(gust + position.x * 0.5) * 0.28 * tip;
          transformed.x += cos(gust * 0.7) * 0.12 * tip;
        `
      );
  };

  const shapes = [
    { height: 11, lean: 1.6 },
    { height: 14, lean: 3.6 },
    { height: 16.5, lean: -2.4 }
  ];

  const crownGeometry = createCrownGeometry();

  const spots = scatter(WATER.flora.palms, (x, z, height, coast) => {
    if (coast < 9 || coast > 80 || height < 1.2 || isClearing(x, z)) return false;
    return random() < (coast < 30 ? 0.9 : 0.35) && valueNoise(x * 0.05, z * 0.05) > 0.3;
  });

  for (const [dx, dz] of [[2, 1], [-3, -1.5], [0.5, 3.5]]) {
    const [keyX, keyZ] = PLACES.key;
    spots.push([keyX + dx, heightAt(keyX + dx, keyZ + dz), keyZ + dz]);
  }

  shapes.forEach(({ height, lean }, shapeIndex) => {
    const mine = spots.filter((_, i) => i % shapes.length === shapeIndex);

    const trunks = new THREE.InstancedMesh(createTrunkGeometry(height, lean), trunkMaterial, mine.length);
    const crowns = new THREE.InstancedMesh(crownGeometry, crownMaterial, mine.length);

    trunks.castShadow = crowns.castShadow = true;
    trunks.receiveShadow = true;

    mine.forEach(([x, y, z], i) => {
      const size = random(0.75, 1.2);

      scratch.position.set(x, y, z);
      scratch.rotation.set(0, random(0, Math.PI * 2), 0);
      scratch.scale.setScalar(size);
      scratch.updateMatrix();

      trunks.setMatrixAt(i, scratch.matrix);

      // Place each crown at the top of its leaning trunk.
      scratch.translateX(lean * size).translateY(height * size);
      scratch.updateMatrix();
      crowns.setMatrixAt(i, scratch.matrix);
    });

    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    scene.add(trunks, crowns);
  });
}

function createGrass(scene, time) {
  const blades = [];

  for (let i = 0; i < 7; i++) {
    const blade = new THREE.PlaneGeometry(0.16, 1.2, 1, 3).translate(0, 0.6, 0);
    const positions = blade.attributes.position;

    for (let v = 0; v < positions.count; v++) {
      const along = positions.getY(v) / 1.2;
      positions.setX(v, positions.getX(v) * (1 - along * 0.85));
      positions.setZ(v, along * along * 0.45);
    }

    blade.rotateY(random(0, Math.PI * 2)).translate(random(-0.3, 0.3), 0, random(-0.3, 0.3));
    blades.push(blade);
  }

  const geometry = mergeGeometries(blades);
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide,
    roughness: 0.8
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `
          #include <begin_vertex>
          float breeze = uTime * 2.0 + instanceMatrix[3].x * 0.6 + instanceMatrix[3].z * 0.4;
          transformed.x += sin(breeze) * 0.22 * position.y * position.y;
        `
      );
  };

  const spots = scatter(WATER.flora.grass.count, (x, z, height, coast) =>
    coast > 19 && coast < 75 && height > 2 && !isClearing(x, z)
  );

  const grass = new THREE.InstancedMesh(geometry, material, spots.length);
  grass.receiveShadow = true;

  const color = new THREE.Color();

  spots.forEach(([x, y, z], i) => {
    scratch.position.set(x, y - 0.05, z);
    scratch.rotation.set(0, random(0, Math.PI * 2), 0);
    scratch.scale.set(random(1.2, 2.2), random(0.9, 2.1), random(1.2, 2.2));
    scratch.updateMatrix();

    grass.setMatrixAt(i, scratch.matrix);
    grass.setColorAt(i, color.setHSL(random(...WATER.flora.grass.hue), random(...WATER.flora.grass.saturation), random(...WATER.flora.grass.lightness)));
  });

  grass.instanceMatrix.needsUpdate = true;
  if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
  scene.add(grass);
}

function createLumenBlooms(scene) {
  const { perColor, stem: stemColor, colors, glow } = WATER.flora.lumenBlooms;
  const stem = new THREE.CylinderGeometry(0.035, 0.05, 0.9, 5).translate(0, 0.45, 0);
  const bulb = new THREE.SphereGeometry(0.2, 10, 8).scale(1, 1.25, 1).translate(0, 1, 0);
  const stemMaterial = new THREE.MeshStandardMaterial({ color: stemColor });

  for (const color of colors) {
    const spots = scatter(perColor, (x, z, height, coast) =>
      coast > 14 && coast < 60 && height > 1.6 && !isClearing(x, z)
    );

    const stems = new THREE.InstancedMesh(stem, stemMaterial, spots.length);
    const bulbs = new THREE.InstancedMesh(bulb, coastGlowMaterial(color, glow), spots.length);

    spots.forEach(([x, y, z], i) => {
      scratch.position.set(x, y, z);
      scratch.rotation.set(random(-0.2, 0.2), 0, random(-0.2, 0.2));
      scratch.scale.setScalar(random(0.8, 1.6));
      scratch.updateMatrix();

      stems.setMatrixAt(i, scratch.matrix);
      bulbs.setMatrixAt(i, scratch.matrix);
    });

    stems.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    scene.add(stems, bulbs);
  }
}

export function roughen(geometry, amount, frequency = 1.3) {
  const positions = geometry.attributes.position;
  const point = new THREE.Vector3();

  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i);

    const bump = valueNoise(
      point.x * frequency + 9,
      point.y * frequency + point.z * frequency * 0.7
    ) - 0.5;

    point.multiplyScalar(1 + bump * amount);
    positions.setXYZ(i, point.x, point.y, point.z);
  }

  geometry.computeVertexNormals();
  return geometry;
}

export function createRockMaterial(time) {
  const material = new THREE.MeshStandardMaterial({
    color: WATER.flora.rocks.color,
    roughness: 1,
    flatShading: true
  });

  material.onBeforeCompile = (shader) => {
    exposeWorldPosition(shader, time);

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
        #include <color_fragment>
        float algae = 1.0 - smoothstep(-1.5, 0.6, vWorld.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23, 0.42, 0.38), algae * 0.7);
      `
    );
  };

  return material;
}

function createRocks(scene, time) {
  const geometry = roughen(new THREE.DodecahedronGeometry(1, 1), 0.55);

  const spots = [
    ...scatter(WATER.flora.rocks.shoreline, (x, z, height, coast) => Math.abs(coast) < 5 && Math.abs(x) > 42),
    ...scatter(WATER.flora.rocks.inland, (x, z, height) => height > 7 && Math.abs(x) > 70 && z < 5),
    ...scatter(WATER.flora.rocks.underwater, (x, z, height) => height < -3.5 && height > -24 && !nearEvidence(x, z, 7))
  ];

  const rocks = new THREE.InstancedMesh(geometry, createRockMaterial(time), spots.length);
  rocks.castShadow = rocks.receiveShadow = true;

  spots.forEach(([x, y, z], i) => {
    const size = random(0.7, y < SEA_LEVEL ? 3.4 : 2.4);

    scratch.position.set(x, y + size * 0.15, z);
    scratch.rotation.set(random(0, 6), random(0, 6), random(0, 6));
    scratch.scale.set(
      size * random(0.8, 1.5),
      size * random(0.6, 1),
      size * random(0.8, 1.5)
    );
    scratch.updateMatrix();

    rocks.setMatrixAt(i, scratch.matrix);
  });

  rocks.instanceMatrix.needsUpdate = true;
  scene.add(rocks);
}

export function createFlora(scene, time) {
  createPalms(scene, time);
  createGrass(scene, time);
  createLumenBlooms(scene);
  createRocks(scene, time);
}
