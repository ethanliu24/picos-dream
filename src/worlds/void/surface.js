import { Vector3 } from 'three';
import { VOID } from './settings.js';

// Radius as a fraction of the dial, height as a fraction of its relief.
// The lathe and the movement query share the straight ramps between terraces.
export const terraces = [
  [0, 0.30], [0.31, 0.30], [0.36, 0], [0.56, 0],
  [0.62, 0.45], [0.76, 0.45], [0.82, 1], [0.96, 1],
];

export const walkRadius = VOID.arena.radius * 0.92;

export function floorHeight(x, z) {
  const r = Math.hypot(x, z) / VOID.arena.radius;
  for (let i = 1; i < terraces.length; i++) {
    const [outer, high] = terraces[i];
    if (r > outer) continue;
    const [inner, low] = terraces[i - 1];
    return VOID.arena.elevation + VOID.arena.relief * (low + (high - low) * (r - inner) / (outer - inner));
  }
  return VOID.arena.elevation + VOID.arena.relief;
}

export function ground(point) {
  point.y = floorHeight(point.x, point.z);
  return point;
}

export function keepInside(point) {
  const radius = Math.hypot(point.x, point.z);
  if (radius <= walkRadius) return;
  const scale = walkRadius / radius;
  point.x *= scale;
  point.z *= scale;
}

export function pushInside(point, direction, distance) {
  const height = point.y - floorHeight(point.x, point.z);
  point.addScaledVector(direction, distance);
  keepInside(point);
  ground(point).y += height;
}

const up = new Vector3(0, 1, 0);
const normal = new Vector3();

// All contact patches are built in the XZ plane before being placed.
export function tiltToFloor(mesh, x, z) {
  const span = 0.15;
  normal.set(
    floorHeight(x - span, z) - floorHeight(x + span, z),
    2 * span,
    floorHeight(x, z - span) - floorHeight(x, z + span),
  ).normalize();
  mesh.quaternion.setFromUnitVectors(up, normal);
}
