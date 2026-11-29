import { BufferGeometry, ConeGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import { createCandleBoats } from './candle-boats.js';
import { createRiverMaterial, waveHeight } from './river-surface.js';
import { fireStyle } from './settings.js';
import { walkBounds } from './terrain.js';

const river = fireStyle.river;
export const streamCenter = z => river.bends.reduce((x, [amount, frequency]) => x + amount * Math.sin(z * frequency), river.centerX);
export const streamWidth = z => river.width + river.widthVariation * Math.sin(z * river.widthFrequency);

// Continue past the walking boundary so the river ends out of view.
export const streamNearZ = walkBounds.maxZ + fireStyle.grounds.border;
export const streamFarZ = walkBounds.minZ - fireStyle.grounds.border;

export function addCandleStream(scene, add, height) {
  const near = streamNearZ;
  const far = streamFarZ;
  const positions = [], uvs = [], indices = [];
  const rows = Math.ceil((near - far) / 0.25), columns = 16;
  for (let i = 0; i <= rows; i++) {
    const z = near - i / rows * (near - far);
    for (let j = 0; j <= columns; j++) {
      const u = j / columns * 2 - 1;
      const x = streamCenter(z) + u * streamWidth(z);
      positions.push(x, height(x, z) + river.level, z);
      uvs.push(u, z);
      if (i < rows && j < columns) {
        const a = i * (columns + 1) + j, b = a + columns + 1;
        indices.push(a, a+1, b, b, a+1, b+1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const boats = createCandleBoats(scene, {
    near, far, center: streamCenter, width: streamWidth,
    height: (x,z,u,time) => height(x,z) + river.level + waveHeight(x,z,u,time),
  });
  const material = createRiverMaterial(boats,near);
  const water = new Mesh(geometry,material);
  water.renderOrder = -1;
  scene.add(water);

  const reed = new ConeGeometry(1,1,4);
  const leaf = new MeshStandardMaterial({ color: river.reeds, roughness: 0.62 });
  for (let i = 0; i < river.reedClusters; i++) {
    const z = far + Math.random() * (near - far);
    const side = i%2 ? 1 : -1;
    const x = streamCenter(z) + side*(streamWidth(z)+Math.random()*.65);
    for (let j = -1; j <= 1; j++) {
      const h = .16 + Math.random()*.29;
      add(reed, leaf, x+j*.06,height(x,z)+h*.43,z,.04,h,.047,0,0,-j*.32);
    }
  }
  return time => {
    boats.update(time);
    material.uniforms.time.value = time;
  };
}
