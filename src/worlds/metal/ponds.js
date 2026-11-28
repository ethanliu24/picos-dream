import { BufferGeometry, Float32BufferAttribute, MathUtils } from 'three';
import { CAVE } from './settings.js';

const { ponds, arrival } = CAVE;
const basins = ponds.sites.map(({ x, z, yaw }) => {
  const radius = ponds.baseRadius + ponds.radiusPerUnitFromSpawn * Math.hypot(x - arrival.x, z - arrival.z);
  return { x, z, rx: radius, rz: radius * 0.72, cos: Math.cos(yaw), sin: Math.sin(yaw) };
});

function basinDistance(x, z, basin) {
  const dx = x - basin.x, dz = z - basin.z;
  const u = (dx * basin.cos + dz * basin.sin) / basin.rx;
  const v = (dz * basin.cos - dx * basin.sin) / basin.rz;
  return Math.hypot(u, v);
}

export function insidePond(x, z) {
  return basins.some(basin => basinDistance(x, z, basin) < 1);
}

export function basinFloor(x, z, naturalHeight) {
  for (const basin of basins) {
    const distance = basinDistance(x, z, basin);
    if (distance >= 1.65) continue;
    // A little variation in the bank lets the stone cut an uneven waterline.
    const shore = distance + 0.05 * Math.sin(x * 1.4) * Math.cos(z * 0.9);
    const bed = ponds.waterLevel - ponds.depth + (ponds.depth + 0.22) * MathUtils.smoothstep(shore, 0.68, 1.12);
    return MathUtils.lerp(bed, naturalHeight, MathUtils.smoothstep(distance, 1.18, 1.65));
  }
  return naturalHeight;
}

// All ponds share a horizontal water table, so one reflected view serves every shore.
export function pondSurface() {
  const positions = [], indices = [];
  const sides = 64;
  for (const basin of basins) {
    const start = positions.length / 3;
    positions.push(basin.x, -basin.z, 0);
    for (let i = 0; i < sides; i++) {
      const angle = -2 * Math.PI * i / sides;
      const u = 1.14 * basin.rx * Math.cos(angle), v = 1.14 * basin.rz * Math.sin(angle);
      const x = basin.x + u * basin.cos - v * basin.sin;
      const z = basin.z + u * basin.sin + v * basin.cos;
      positions.push(x, -z, 0);
      indices.push(start, start + 1 + i, start + 1 + (i + 1) % sides);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}
