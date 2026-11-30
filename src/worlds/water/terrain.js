import {
  BufferAttribute, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, MathUtils,
  Mesh, MeshStandardMaterial, PlaneGeometry, RedFormat,
} from 'three';
import { createPaintedTexture } from '../../shared/helpers/assets.js';
import { createRandom, valueNoise } from '../../shared/helpers/random.js';
import { CAUSTICS_GLSL, exposeWorldPosition } from './shaders.js';
import { WATER } from './settings.js';

export const SEA_LEVEL = 0;

const ISLAND = { x: 0, z: 60, radius: 150 };
const BAY = { x: 0, z: -70, radius: 95 };
const COLORS = Object.fromEntries(
  Object.entries(WATER.terrain.palette).map(([name, color]) => [name, new Color(color)]),
);

export const MAP = { minX: -320, minZ: -360, size: 640 };

export const PLACES = {
  spawn: [0, 40],
  exit: [0, 43.6],
  faucet: [-2.8, 35],
  station: [0, 33],
  clam: [3.4, 32.5],
  crab: [-3.4, 0],
  whistle: [5, -16],
  jellyfish: [-7, -44],
  hut: [-23, 45],
  pier: [34, 24],
  pierEnd: [34, -42],
  lighthouse: [100, -30],
  arch: [-125, -85],
  key: [0, -128],
  hollow: [0, -70],
  gate: [-38, -88],
};

const smoothstep = MathUtils.smootherstep;

export function coastDistance(x, z) {
  const insideIsland = ISLAND.radius - Math.hypot(x - ISLAND.x, z - ISLAND.z);
  const outsideBay = Math.hypot(x - BAY.x, z - BAY.z) - BAY.radius;
  return Math.min(insideIsland, outsideBay);
}

export function beachPoint(angle, inland) {
  const radius = BAY.radius + inland;
  return [BAY.x + Math.sin(angle) * radius, BAY.z + Math.cos(angle) * radius];
}

const EVIDENCE_PLACES = [PLACES.crab, PLACES.whistle, PLACES.jellyfish];

export function nearEvidence(x, z, radius) {
  return EVIDENCE_PLACES.some(([clueX, clueZ]) => Math.hypot(x - clueX, z - clueZ) < radius);
}

function fbm(x, z) {
  return valueNoise(x, z) * 0.6 + valueNoise(x * 2.1, z * 2.1) * 0.28 + valueNoise(x * 4.3, z * 4.3) * 0.12;
}

function plateau(x, z, [centerX, centerZ], inner, outer) {
  return 1 - smoothstep(Math.hypot(x - centerX, z - centerZ), inner, outer);
}

function gaussian(x, z, [centerX, centerZ], spread) {
  const distanceSq = (x - centerX) ** 2 + (z - centerZ) ** 2;
  return Math.exp(-distanceSq / (2 * spread * spread));
}

export function heightAt(x, z) {
  const coast = coastDistance(x, z);
  let height;

  if (coast >= 0) {
    const beach = 2.2 * (1 - Math.exp(-coast / 14));
    const dunes = (valueNoise(x * 0.09, z * 0.09) - 0.5) * 2.4 * smoothstep(coast, 5, 20);
    const hills = smoothstep(coast, 26, 85) * (4 + 17 * fbm(x * 0.013, z * 0.013));
    height = beach + dunes + hills;
  } else {
    const offshore = -coast;
    const slope = 0.08 * offshore + 0.0022 * offshore * offshore;
    const mounds = (valueNoise(x * 0.06, z * 0.06) - 0.5) * 2.4 * smoothstep(offshore, 14, 45);
    height = -40 * Math.tanh(slope / 40) + mounds;
  }

  const onLand = smoothstep(coast, -4, 6);
  height += 17 * plateau(x, z, PLACES.lighthouse, 9, 42) * onLand;
  height += 9 * plateau(x, z, [-100, -30], 8, 34) * onLand;

  height += 11.6 * gaussian(x, z, PLACES.key, 11);
  height -= 13 * gaussian(x, z, PLACES.hollow, 16);
  return height;
}

function colorAt(x, z, height, steepness, out) {
  if (height < SEA_LEVEL) {
    out.copy(COLORS.seabed).lerp(COLORS.abyss, smoothstep(-height, 8, 30));
  } else {
    out.copy(COLORS.wetSand).lerp(COLORS.sand, smoothstep(height, 0.1, 0.7));
    const lushness = smoothstep(height + valueNoise(x * 0.2, z * 0.2) * 0.9, 2.3, 3.3);
    const inland = Math.max(smoothstep(coastDistance(x, z), 15, 25), smoothstep(height, 5, 8));
    const green = lushness * inland;
    out.lerp(COLORS.grass, green);
    out.lerp(COLORS.meadow, green * valueNoise(x * 0.05, z * 0.05));
  }

  return out.lerp(COLORS.rock, smoothstep(steepness, 0.55, 0.95));
}

function createHeightMap() {
  const size = 256;
  const data = new Uint16Array(size * size);
  for (let row = 0; row < size; row ++) {
    for (let column = 0; column < size; column++) {
      const x = MAP.minX + ((column + 0.5) / size) * MAP.size;
      const z = MAP.minZ + ((row + 0.5) / size) * MAP.size;
      data[row * size + column] = DataUtils.toHalfFloat(heightAt(x, z));
    }
  }

  const texture = new DataTexture(data, size, size, RedFormat, HalfFloatType);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createTerrain(scene, time, anisotropy) {
  const segments = 320;
  const geometry = new PlaneGeometry(MAP.size, MAP.size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(MAP.minX + MAP.size / 2, 0, MAP.minZ + MAP.size / 2);

  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    positions.setY(i, heightAt(positions.getX(i), positions.getZ(i)));
  }

  geometry.computeVertexNormals();

  const normals = geometry.attributes.normal;
  const colors = new Float32Array(positions.count * 3);
  const color = new Color();

  for (let i = 0; i < positions.count; i++) {
    const steepness = 1 - normals.getY(i);
    colorAt(positions.getX(i), positions.getZ(i), positions.getY(i), steepness * 2.2, color);
    color.toArray(colors, i * 3);
  }

  geometry.setAttribute('color', new BufferAttribute(colors, 3));

  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    map: createPaintedTexture({
      base: WATER.terrain.paint.base,
      fleck: WATER.terrain.paint.fleck,
      repeat: WATER.terrain.paint.repeat,
      anisotropy,
      random: createRandom(WATER.terrain.paint.seed),
    }),
  });

  material.onBeforeCompile = (shader) => {
    exposeWorldPosition(shader, time);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${CAUSTICS_GLSL}`)
      .replace(
        `#include <emissivemap_fragment>`,
        `
        #include <emissivemap_fragment>
        float underwater = 1.0 - smoothstep(-1.2, 0.0, vWorld.y);
        float sunReach = smoothstep(-22.0, -5.0, vWorld.y);
        float ripple = caustics(vWorld.xz * 0.07, uTime * 0.7);
        totalEmissiveRadiance += vec3(0.7, 0.95, 1.0) * ripple * underwater * sunReach * 0.6;
        `,
      );
  }

  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  scene.add(mesh);

  return { heightMap: createHeightMap() }
}
