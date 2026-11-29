import { WOOD } from './settings.js';
import { crossesPond } from './pond.js';

// Follow successive independent waypoints. Reject segments crossing Mallow's clearing.
export function createRoamer(random, startX, startZ, staysOnLand = false) {
  const edge = WOOD.radius - WOOD.roaming.margin;
  const clearance = WOOD.roaming.clearing;
  let x = startX, z = startZ;
  if (Math.hypot(x,z) < clearance) z = clearance;
  if (staysOnLand && crossesPond(x, z, x, z)) z = WOOD.pond.z - 1.1 * WOOD.pond.radiusZ;
  let targetX = x, targetZ = z, start = 0, length = 0;
  const pose = { x, z, yaw: 0 };
  return distance => {
    while (distance >= start + length) {
      start += length;
      x = targetX;
      z = targetZ;
      targetX = random(-edge,edge);
      targetZ = random(-edge,edge);
      const dx = targetX-x, dz = targetZ-z;
      length = Math.hypot(dx,dz);
      const nearest = Math.max(0, Math.min(1, -(x*dx+z*dz)/(length*length)));
      if (length < 1 || Math.hypot(x+nearest*dx,z+nearest*dz) < clearance ||
        (staysOnLand && crossesPond(x, z, targetX, targetZ))) {
        targetX = x;
        targetZ = z;
        length = 0;
        continue;
      }
      pose.yaw = Math.atan2(dx,dz);
    }
    const t = (distance-start)/length;
    pose.x = x+(targetX-x)*t;
    pose.z = z+(targetZ-z)*t;
    return pose;
  };
}
