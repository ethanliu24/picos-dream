import {
  BufferGeometry, Color, Float32BufferAttribute, MathUtils, Mesh, MeshStandardMaterial,
} from 'three';
import { OVERWORLD } from './settings.js';

const { areaScale, baseRadiusX, baseRadiusZ, edgeInset, clearingRadii, terrainBlend, terrain } = OVERWORLD.island;
const radiusScale = Math.sqrt(areaScale);
const ISLAND_X = baseRadiusX * radiusScale;
const ISLAND_Z = baseRadiusZ * radiusScale;

export const walkBounds = { minX: -1.1 * ISLAND_X, maxX: 1.1 * ISLAND_X, minZ: -1.1 * ISLAND_Z, maxZ: 1.1 * ISLAND_Z };

export function islandPoint(x, z) {
  return [x * ISLAND_X, z * ISLAND_Z];
}

function outline(angle) {
  return 1 + 0.055 * Math.sin(3 * angle + 0.4) + 0.035 * Math.cos(5 * angle);
}

export function islandEdge(angle, fraction = 1) {
  const radius = outline(angle) * fraction;
  return islandPoint(Math.cos(angle) * radius, Math.sin(angle) * radius);
}

export function floorHeight(x, z) {
  const hill = Math.max(0, 1 - (x / 7) ** 2 - (z / 5.6) ** 2);
  const clearing = 0.24 * hill ** 2;
  const distance = Math.hypot(x / clearingRadii[0], z / clearingRadii[1]);
  if (distance <= 1) return clearing;

  const nx = x / ISLAND_X;
  const nz = z / ISLAND_Z;
  let relief = 0;
  for (const [cx, cz, width, depth, elevation] of terrain) {
    const offsetX = (nx - cx) / width;
    const offsetZ = (nz - cz) / depth;
    relief += elevation * Math.exp(-(offsetX * offsetX + offsetZ * offsetZ));
  }
  return clearing + relief * MathUtils.smoothstep(distance, 1, terrainBlend);
}

export function keepInsideIsland(position) {
  const x = position.x / ISLAND_X;
  const z = position.z / ISLAND_Z;
  const angle = Math.atan2(z, x);
  const radius = Math.hypot(x, z);
  const edge = outline(angle) - edgeInset * Math.hypot(Math.cos(angle) / ISLAND_X, Math.sin(angle) / ISLAND_Z);
  if (radius <= edge) return;
  position.x *= edge / radius;
  position.z *= edge / radius;
}

export function createIsland(scene) {
  const { edgeSegments: segments, surfaceRings } = OVERWORLD.island;
  const rings = [
    ...Array.from({ length: surfaceRings }, (_, i) => ({ radius: (i + 1) / surfaceRings, drop: 0 })),
    { radius: 1.025, drop: 0.69 },
    { radius: 0.54, drop: 3.7 },
  ];
  const positions = [0, floorHeight(0, 0), 0];
  const indices = [];
  for (const { radius, drop } of rings) {
    for (let i = 0; i < segments; i++) {
      const angle = i * Math.PI * 2 / segments;
      const [x, z] = islandEdge(angle, radius);
      positions.push(x, floorHeight(x, z) - drop * (1 + 0.15 * Math.cos(3 * angle)), z);
    }
  }

  for (let i = 0; i < segments; i++) indices.push(0, 1 + (i + 1) % segments, 1 + i);
  for (let ring = 0; ring < rings.length - 1; ring++) {
    const inner = 1 + ring * segments;
    const outer = inner + segments;
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      indices.push(inner + i, inner + next, outer + i, inner + next, outer + next, outer + i);
    }
  }
  const bottom = positions.length / 3;
  positions.push(-0.55, -5.2, 0.3);
  const lastRing = bottom - segments;
  for (let i = 0; i < segments; i++) indices.push(lastRing + i, lastRing + (i + 1) % segments, bottom);

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const colors = [];
  const seafoam = new Color(0x68ab99);
  const mint = new Color(0x96c19c);
  const tint = new Color();
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], z = positions[i + 2];
    const pigment = 0.5 + 0.25 * Math.sin(x * 0.87 + z * 0.33) + 0.25 * Math.cos(z * 0.86 - x * 0.12);
    tint.copy(seafoam).lerp(mint, pigment);
    colors.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const topCount = segments * (3 + (rings.length - 3) * 6);
  geometry.addGroup(0, topCount, 0);
  geometry.addGroup(topCount, segments * 6, 1);
  geometry.addGroup(topCount + segments * 6, indices.length - topCount - segments * 6, 2);
  const island = new Mesh(geometry, [
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    new MeshStandardMaterial({ color: 0x7fa9a1, roughness: 0.85 }),
    new MeshStandardMaterial({ color: 0x8587a1, roughness: 0.92 }),
  ]);
  island.receiveShadow = true;
  scene.add(island);
}

