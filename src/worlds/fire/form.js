import * as THREE from 'three';
import { addMesh, latheGeometry } from '../../shared/helpers/assets.js';
import { valueNoise } from '../../shared/helpers/random.js';
import { FIRE } from './settings.js';
import { exposeWorldPosition } from './shaders.js';

const { emberColor: EMBER } = FIRE.effects;

const { lerp } = THREE.MathUtils;
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const stoneMaterialsByTime = new WeakMap();
const glowMaterials = new Map();

/** Lava light creeping up anything that stands near the surface. */
function addUnderglow(material, time) {
  material.onBeforeCompile = (shader) => {
    exposeWorldPosition(shader, time);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
            float lavaLight = 1.0 - smoothstep(-2.0, 16.0, vWorld.y);
            totalEmissiveRadiance += vec3(1.0, 0.24, 0.04) * lavaLight * lavaLight * 0.09;`
    );
  };
  return material;
}

/** Carved stone, faceted, and warmed from below by the lava. */
export function stoneMaterial(time, color = '#4a4146', { roughness = 0.9, metalness = 0 } = {}) {
  let stoneMaterials = stoneMaterialsByTime.get(time);
  if (!stoneMaterials) {
    stoneMaterials = new Map();
    stoneMaterialsByTime.set(time, stoneMaterials);
  }
  const key = `${color}|${roughness}|${metalness}`;
  if (!stoneMaterials.has(key)) {
    stoneMaterials.set(
      key,
      addUnderglow(
        new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true }),
        time
      )
    );
  }
  return stoneMaterials.get(key);
}

/** Volcanic glass: nearly black, and glossy enough to catch the firelight. */
export const obsidianMaterial = (time) =>
  stoneMaterial(time, '#0d0b12', { roughness: 0.2, metalness: 0.25 });

/** A material that shines in its own color, brightly enough to bloom. */
export function glowMaterial(color = EMBER, intensity = 1.8) {
  const key = `${color}|${intensity}`;
  if (!glowMaterials.has(key)) {
    glowMaterials.set(key, new THREE.MeshStandardMaterial({
      color: '#1a0f0a',
      emissive: color,
      emissiveIntensity: intensity,
      roughness: 0.5,
      flatShading: true,
    }));
  }
  return glowMaterials.get(key);
}

/** Fire-glass: lit like any faceted stone, with a glow of its own underneath. */
export function crystalMaterial(color, glow) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: glow,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    flatShading: true,
  });
}

/** A box 'size' across, centred on 'position'. */
export function block(parent, size, position, material) {
  const mesh = addMesh(parent, unitBox, material, position);
  mesh.scale.set(...size);
  return mesh;
}

/** A tapered prism standing on 'position', like a pylon or an obelisk. */
export function pylon(parent, { bottom, top, height, sides = 4 }, position, material) {
  const geometry = new THREE.CylinderGeometry(top, bottom, height, sides).rotateY(Math.PI / sides);
  return addMesh(parent, geometry, material, [
    position[0],
    position[1] + height / 2,
    position[2],
  ]);
}

/** A tube along 'curve' that narrows from 'startRadius' to 'endRadius'. */
export function taperedTube(curve, startRadius, endRadius, segments = 24, sides = 7) {
  const geometry = new THREE.TubeGeometry(curve, segments, 1, sides);
  const positions = geometry.attributes.position;
  const center = new THREE.Vector3();
  const point = new THREE.Vector3();

  for (let ring = 0; ring <= segments; ring++) {
    curve.getPointAt(ring / segments, center);
    const radius = lerp(startRadius, endRadius, ring / segments);

    for (let side = 0; side <= sides; side++) {
      const i = ring * (sides + 1) + side;
      point.fromBufferAttribute(positions, i).sub(center).multiplyScalar(radius).add(center);
      positions.setXYZ(i, point.x, point.y, point.z);
    }
  }

  positions.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Pushes vertices in and out so a primitive reads as broken rock. */
export function roughen(geometry, amount, frequency = 0.4) {
  const positions = geometry.attributes.position;
  const point = new THREE.Vector3();

  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i);
    const noise = valueNoise(
      point.x * frequency + point.y * 0.7,
      point.z * frequency - point.y * 0.5
    ) - 0.5;
    point.multiplyScalar(1 + noise * amount);
    positions.setXYZ(i, point.x, point.y, point.z);
  }

  positions.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/** A strip of invented glyphs, white on black, to light up as carved runes. */
export function createRuneTexture(random, glyphs = 12) {
  const cell = 48;
  const canvas = document.createElement('canvas');
  canvas.width = cell * glyphs;
  canvas.height = 64;

  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';

  // Each glyph joins a few points of a 3 x 4 grid.
  const node = (glyph) => [
    glyph * cell + 12 + Math.floor(random(0, 3)) * 12,
    12 + Math.floor(random(0, 4)) * 13.3,
  ];

  for (let glyph = 0; glyph < glyphs; glyph++) {
    ctx.beginPath();
    ctx.moveTo(...node(glyph));

    const strokes = Math.floor(random(3, 6));
    for (let i = 0; i < strokes; i++) {
      ctx.lineTo(...node(glyph));
    }
    ctx.stroke();

    if (random() < 0.5) {
      const [x, y] = node(glyph);
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** Dark stone whose carved runes burn. 'repeat' is how many times the strip runs across a face. */
export function runeMaterial(texture, repeat = 1, intensity = 1.8) {
  const map = texture.clone();
  map.repeat.set(repeat, 1);
  map.needsUpdate = true;

  return new THREE.MeshStandardMaterial({
    color: '#2a2226',
    roughness: 0.85,
    emissive: EMBER,
    emissiveMap: map,
    emissiveIntensity: intensity,
  });
}

/** Profile of a fire bowl from the foot, up the outside, over the rim, and down inside. */
const bowlGeometry = latheGeometry([
  [0.001, 0],
  [0.6, 0],
  [0.28, 0.25],
  [0.3, 0.95],
  [0.95, 1.15],
  [1.05, 1.5],
  [0.9, 1.5],
  [0.8, 1.3],
  [0.001, 1.25],
], 10);

const coalGeometry = new THREE.CircleGeometry(0.88, 10).rotateX(-Math.PI / 2);

/** A stone fire bowl on a stem, 'scale' metres to the rim, with a flame burning in it. */
export function addBrazier(parent, position, scale, { time, fires }) {
  const brazier = new THREE.Group();
  brazier.position.set(...position);
  brazier.scale.setScalar(scale);
  parent.add(brazier);

  addMesh(brazier, bowlGeometry, stoneMaterial(time, '#2e282c'));
  addMesh(brazier, coalGeometry, glowMaterial('#ff5a14', 1.1), [0, 1.38, 0], { shadows: false });

  brazier.updateWorldMatrix(true, false);
  fires.flame(brazier.localToWorld(new THREE.Vector3(0, 1.3, 0)), scale * 2.6);

  return brazier;
}
