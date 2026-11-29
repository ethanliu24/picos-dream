import {
  BoxGeometry, BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute,
  IcosahedronGeometry, LatheGeometry, Vector2,
} from 'three';
import { createRandom } from '../../shared/helpers/random.js';
import { batch } from './garden.js';
import { OVERWORLD } from './settings.js';
import { floorHeight, islandPoint } from './terrain.js';

const TAU = Math.PI * 2;

function addFurniture(scene, { lanterns, benches }) {
  const frame = batch(scene, new CylinderGeometry(0.68, 1, 1, 8), lanterns.length * 4);
  const glass = batch(scene, new CylinderGeometry(0.84, 1, 1, 6), lanterns.length,
    { emissive: 0xe9a151, emissiveIntensity: 0.65 });
  for (const location of lanterns) {
    const [x, z] = islandPoint(...location);
    const y = floorHeight(x, z);
    frame(x, y + 0.023, z, 0.16, 0.14, 0.16, 0x788c91);
    frame(x, y + 0.23, z, 0.048, 0.38, 0.048, 0x485d69);
    frame(x, y + 0.40, z, 0.124, 0.054, 0.124, 0x526b77);
    glass(x, y + 0.51, z, 0.082, 0.18, 0.082, 0xffdb99);
    frame(x, y + 0.63, z, 0.128, 0.12, 0.128, 0x4b6577);
  }

  const blocks = batch(scene, new BoxGeometry(1, 1, 1), benches.length * 5);
  for (const [nx, nz, heading] of benches) {
    const [x, z] = islandPoint(nx, nz);
    const y = floorHeight(x, z);
    for (const side of [-1, 1]) {
      const offset = side * 0.46;
      const legX = x + offset * Math.cos(heading);
      const legZ = z - offset * Math.sin(heading);
      const base = floorHeight(legX, legZ) - 0.10;
      const height = y + 0.29 - base;
      blocks(legX, base + height / 2, legZ, 0.17, height, 0.33, 0x8b8fa2, 0, heading);
    }
    for (const slat of [-1, 0, 1]) {
      const offset = slat * 0.123;
      blocks(x + offset * Math.sin(heading), y + 0.31, z + offset * Math.cos(heading),
        1.28, 0.067, 0.107, slat ? 0xa07f78 : 0xb18d83, 0, heading);
    }
  }
}

function fernGeometry() {
  const positions = [];
  for (let frond = 0; frond < 6; frond++) {
    const angle = frond * TAU / 6;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const point = (distance, width, height) => [
      distance * cos - width * sin, height, distance * sin + width * cos,
    ];
    const spine = t => point(t * 0.68, 0, 0.55 * t - 0.23 * t * t);
    for (let segment = 1; segment <= 5; segment++) {
      const t = segment / 6;
      const span = 0.16 * Math.sin(Math.PI * t);
      const left = point(t * 0.68 + 0.12, -span, 0.55 * t - 0.23 * t * t + 0.045);
      const right = point(t * 0.68 + 0.12, span, 0.55 * t - 0.23 * t * t + 0.045);
      positions.push(...spine(t - 0.17), ...left, ...spine(t + 0.17),
        ...spine(t - 0.17), ...spine(t + 0.17), ...right);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function addUndergrowth(scene, config, random) {
  const ferns = batch(scene, fernGeometry(), config.fernPatches.length * config.fernsPerPatch, { side: DoubleSide });
  for (const location of config.fernPatches) {
    const [cx, cz] = islandPoint(...location);
    for (let i = 0; i < config.fernsPerPatch; i++) {
      const x = cx + random(-0.72, 0.72);
      const z = cz + random(-0.54, 0.54);
      const size = random(0.59, 1.03);
      ferns(x, floorHeight(x, z) - 0.01, z, size, size, size, i % 2 ? 0x549479 : 0x386e69, 0, random(0, TAU));
    }
  }

  const count = config.mushroomPatches.length * config.mushroomsPerPatch;
  const stalks = batch(scene, new CylinderGeometry(0.72, 1, 1, 6), count);
  const caps = batch(scene, new LatheGeometry([
    [0, 0], [0.74, -0.07], [1, 0], [0.80, 0.34], [0.39, 0.51], [0, 0.55],
  ].map(([x, y]) => new Vector2(x, y)), 10), count);
  const palette = [0xd9a7b3, 0xcbb3d8, 0xe5bd93];
  for (const location of config.mushroomPatches) {
    const [cx, cz] = islandPoint(...location);
    for (let i = 0; i < config.mushroomsPerPatch; i++) {
      const angle = i * 2.4;
      const spread = random(0.12, 0.55);
      const x = cx + Math.cos(angle) * spread;
      const z = cz + Math.sin(angle) * spread;
      const y = floorHeight(x, z);
      const height = random(0.13, 0.30);
      const width = height * random(0.49, 0.64);
      stalks(x, y + height / 2 - 0.012, z, width * 0.24, height, width * 0.24, 0xe9d7bc);
      caps(x, y + height - 0.016, z, width, width, width, palette[i % palette.length], 0, angle, random(-0.17, 0.17));
    }
  }
}

function addCrystalPatches(scene, config, random) {
  const stones = batch(scene, new IcosahedronGeometry(1, 1), config.crystalPatches.length);
  const shards = batch(scene, new LatheGeometry([
    [0, -0.18], [0.77, -0.12], [1, 0.24], [0.83, 0.72], [0, 1],
  ].map(([x, y]) => new Vector2(x, y)), 5), config.crystalPatches.length * config.crystalsPerPatch,
  { flatShading: true, roughness: 0.38, metalness: 0.1, emissive: 0x35334e, emissiveIntensity: 0.22 });
  const palette = [0xada9dc, 0xc1b6e4, 0x9dd3c9, 0xd9c7e3];
  for (const location of config.crystalPatches) {
    const [cx, cz] = islandPoint(...location);
    stones(cx, floorHeight(cx, cz) - 0.025, cz, 0.42, 0.19, 0.33, 0x858ba0, 0, random(0, TAU));
    for (let i = 0; i < config.crystalsPerPatch; i++) {
      const angle = i * 2.4;
      const x = cx + Math.cos(angle) * 0.18;
      const z = cz + Math.sin(angle) * 0.16;
      const height = i === 0 ? 0.57 : random(0.20, 0.41);
      const width = height * 0.19;
      shards(x, floorHeight(x, z) + 0.095, z, width, height, width, palette[i % palette.length],
        random(-0.35, 0.35), angle, random(-0.35, 0.35));
    }
  }
}

export function addDecorations(scene) {
  const config = OVERWORLD.decorations;
  const random = createRandom(config.seed);
  if (config.lanterns.length || config.benches.length) addFurniture(scene, config);
  if (config.fernPatches.length || config.mushroomPatches.length) addUndergrowth(scene, config, random);
  if (config.crystalPatches.length) addCrystalPatches(scene, config, random);
}
