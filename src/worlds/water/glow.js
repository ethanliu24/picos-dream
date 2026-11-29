import * as THREE from 'three';
import { addHalo, addMesh, standardMaterial } from '../../shared/helpers/assets.js';
import { WATER } from './settings.js';

const glowMaterials = new Map();

export function glowMaterial(color, intensity = 2.5) {
  const key = `${color}|${intensity}`;
  if (glowMaterials.has(key)) return glowMaterials.get(key);

  glowMaterials.set(key, new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.35,
    flatShading: true
  }));

  return glowMaterials.get(key);
}

export function coastGlowMaterial(color, intensity) {
  return glowMaterial(color, intensity * WATER.coast.glow);
}

const crystalGeometry = new THREE.OctahedronGeometry(1, 0).scale(0.34, 1.25, 0.34);

export function addCrystals(parent, position, color, { scale = 1, count = 5, glowScale = 1, random }) {
  const cluster = new THREE.Group();
  cluster.position.set(...position);
  parent.add(cluster);

  for (let i = 0; i < count; i++) {
    const height = (i === 0 ? 1.5 : random(0.5, 1.1)) * scale;
    const angle = random(0, Math.PI * 2);
    const reach = i === 0 ? 0 : random(0.35, 0.9) * scale;

    const shard = addMesh(cluster, crystalGeometry, glowMaterial(color, 1.3 * glowScale), [
      Math.cos(angle) * reach,
      height * 0.7,
      Math.sin(angle) * reach
    ]);

    shard.scale.setScalar(height);
    shard.rotation.set(random(-0.35, 0.35), angle, random(-0.35, 0.35));
  }

  return cluster;
}

const lanternCage = new THREE.CylinderGeometry(0.26, 0.2, 0.5, 6);
const lanternCap = new THREE.ConeGeometry(0.36, 0.26, 6);

export function addLantern(parent, position, color = '#ffd27a') {
  const lantern = new THREE.Group();
  lantern.position.set(...position);
  parent.add(lantern);

  addMesh(lantern, lanternCage, coastGlowMaterial(color, 3), [0, 0, 0], { shadows: false });
  addMesh(lantern, lanternCap, standardMaterial('#5b4636'), [0, 0.38, 0]);
  addHalo(lantern, [0, 0, 0], 2.6, color, 0.3 * WATER.coast.glow);

  return lantern;
}

export function addLanternPost(parent, position, color) {
  const post = new THREE.Group();
  post.position.set(...position);
  parent.add(post);

  const wood = standardMaterial('#7a5a3c');
  addMesh(post, new THREE.CylinderGeometry(0.11, 0.14, 3.4, 7), wood, [0, 1.4, 0]);

  const arm = addMesh(post, new THREE.CylinderGeometry(0.06, 0.06, 0.9, 6), wood, [0.35, 3.3, 0]);
  arm.rotation.z = Math.PI / 2;

  addLantern(post, [0.7, 2.75, 0], color);

  return post;
}

let fadeTexture = null;

export function getFadeTexture() {
  if (fadeTexture) return fadeTexture;

  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 64;

  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 64, 0, 0);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(1, '#000000');

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 2, 64);

  fadeTexture = new THREE.CanvasTexture(canvas);
  return fadeTexture;
}
