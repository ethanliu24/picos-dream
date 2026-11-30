import { Group, Vector3, MathUtils } from 'three';
import { createSpirit } from './spirit.js';

const SPEED = 4;
const SWIM_SPEED = 3;
const SWIM_CENTER_HEIGHT = 0.55;
const JUMP_SPEED = 5.6;
const GRAVITY = 14;
const SWING_DURATION = 0.45;
const STRIKE_START = 0.12;
const STRIKE_END = 0.25;
const KNOCKBACK_DAMPING = 14;
const EPSILON = 1e-6;
const BODY_HEIGHT = 1;

function submersion(y, waterLevel) {
  return waterLevel === undefined ? 0 : MathUtils.smoothstep(waterLevel - y, SWIM_CENTER_HEIGHT, 1.05);
}

function withinPlatform(platform, x, z) {
  return x >= platform.minX && x <= platform.maxX && z >= platform.minZ && z <= platform.maxZ &&
    (platform.contains?.(x, z) ?? true);
}

function platformTop(platforms, x, z, fromY, toY) {
  let top = -Infinity;
  for (const platform of platforms) {
    if (withinPlatform(platform, x, z) &&
        (platform.previousY ?? platform.y) <= fromY + EPSILON && platform.y >= toY - EPSILON) {
      top = Math.max(top, platform.y);
    }
  }
  return top;
}

function crossesPlatformSide(platform, feetY) {
  return platform.bodyDepth !== undefined && feetY < platform.y - EPSILON &&
    feetY + BODY_HEIGHT > platform.y - platform.bodyDepth + EPSILON;
}

function clipPlatformSpan(from, to, min, max) {
  if (from < min && to >= min) return min - EPSILON;
  if (from > max && to <= max) return max + EPSILON;
  return to;
}

function clipFootprintSpan(from, to, contains) {
  if (contains(from) || !contains(to)) return to;
  let outside = from;
  let inside = to;
  for (let i = 0; i < 10; i++) {
    const middle = (outside + inside) / 2;
    if (contains(middle)) inside = middle;
    else outside = middle;
  }
  return outside;
}

function clipPlatformSides(platforms, position, fromX, fromZ, feetY) {
  for (const platform of platforms) {
    if (fromZ >= platform.minZ && fromZ <= platform.maxZ && crossesPlatformSide(platform, feetY)) {
      position.x = platform.containsBody
        ? clipFootprintSpan(fromX, position.x, x => platform.containsBody(x, fromZ))
        : clipPlatformSpan(fromX, position.x, platform.minX, platform.maxX);
    }
  }
  for (const platform of platforms) {
    if (position.x >= platform.minX && position.x <= platform.maxX && crossesPlatformSide(platform, feetY)) {
      position.z = platform.containsBody
        ? clipFootprintSpan(fromZ, position.z, z => platform.containsBody(position.x, z))
        : clipPlatformSpan(fromZ, position.z, platform.minZ, platform.maxZ);
    }
  }
}

function platformCeiling(platforms, x, z, feetY) {
  let ceiling = Infinity;
  for (const platform of platforms) {
    if (platform.bodyDepth === undefined || !(platform.containsBody?.(x, z) ?? withinPlatform(platform, x, z))) continue;
    const clearance = platform.bodyDepth + BODY_HEIGHT;
    const current = platform.y - clearance;
    const previous = (platform.previousY ?? platform.y) - clearance;
    if (feetY <= Math.max(current, previous) + EPSILON) {
      ceiling = Math.min(ceiling, Math.max(feetY, current));
    }
  }
  return ceiling;
}

function swingAngle(time) {
  if (time < STRIKE_START) return MathUtils.smoothstep(time, 0, STRIKE_START) * 1.4;
  if (time <= STRIKE_END) return MathUtils.lerp(1.4, -1.65, MathUtils.smoothstep(time, STRIKE_START, STRIKE_END));
  return -1.65 * (1 - MathUtils.smoothstep(time, STRIKE_END, SWING_DURATION));
}

export function createPlayer() {
  const root = new Group();
  root.name = 'Spirit';
  const position = root.position;
  const spirit = createSpirit();
  root.add(spirit.model);

  const velocity = new Vector3();
  const pushVelocity = new Vector3();
  const move = new Vector3();
  let teleportRevision = 0;
  let held = null;
  let pose = 'idle';
  let squash = 0;
  let swingTime = SWING_DURATION;
  let swingId = 0;
  let exploring = true;
  let swim = 0;

  function present(dt, moving) {
    const yaw = root.rotation.y;
    spirit.update(dt, {
      localX: moving ? velocity.x * Math.cos(yaw) - velocity.z * Math.sin(yaw) : 0,
      localZ: moving ? velocity.x * Math.sin(yaw) + velocity.z * Math.cos(yaw) : 0,
      rise: velocity.y,
      squash,
      swim,
      pose,
      holding: held !== null,
      heldKind: held?.userData.kind,
      swing: swingTime < SWING_DURATION ? swingAngle(swingTime) : null,
    });
  }

  function stopMotion() {
    velocity.set(0, 0, 0);
    pushVelocity.set(0, 0, 0);
    swingTime = SWING_DURATION;
  }

  function teleport(point) {
    teleportRevision++;
    position.copy(point);
    stopMotion();
    squash = 0;
    swim = 0;
    spirit.reset();
    present(0, false);
  }

  // Platforms are one-way tops with optional contains(x, z) or a rectangular solid bodyDepth.
  // Moving surfaces update their bounds and record previousY once per step.
  // walkBounds uses the same X/Z extents; floorHeight describes a continuous floor.
  // constrainMovement can clip the horizontal step before the floor and platform checks.
  function step(dt, actions, { floorHeight, platforms = [], advancePlatforms, walkBounds, safeSpawn, constrainMovement, waterLevel }) {
    if (!Number.isFinite(position.x) || !Number.isFinite(position.y) || !Number.isFinite(position.z)) {
      teleport(safeSpawn);
    }

    squash *= Math.exp(-11 * dt);
    exploring = (actions.mode ?? 'explore') === 'explore';
    const startY = position.y;
    const support = velocity.y <= 0 && platforms.find(platform =>
      Math.abs(platform.y - startY) <= EPSILON && withinPlatform(platform, position.x, position.z),
    );
    if (advancePlatforms) {
      const supportMinX = support?.minX;
      const supportMinZ = support?.minZ;
      advancePlatforms(dt);
      if (support) {
        position.x += support.minX - supportMinX;
        position.y = support.y;
        position.z += support.minZ - supportMinZ;
      }
    }
    swim = submersion(position.y, waterLevel);
    if (!exploring) {
      present(dt, false);
      return;
    }

    const previousFloor = floorHeight(position.x, position.z);
    if (position.y < previousFloor - EPSILON) {
      teleport(safeSpawn);
      return;
    }
    const previousY = position.y;
    const onFloor = velocity.y <= 0 && Math.abs(previousY - previousFloor) <= EPSILON;
    const onPlatform = Boolean(support);
    const swimCeiling = waterLevel === undefined ? -Infinity : waterLevel - SWIM_CENTER_HEIGHT;
    const swimming = previousY <= swimCeiling;
    const jumping = actions.jump && !swimming && (onFloor || onPlatform);
    if (jumping) {
      velocity.y = JUMP_SPEED;
      squash = 0;
    }

    const x = actions.moveX ?? 0;
    const z = actions.moveZ ?? 0;
    const yaw = actions.yaw ?? 0;
    const pitch = swimming ? actions.pitch ?? 0 : 0;
    const forwardZ = z * Math.cos(pitch);
    const scale = (swimming ? SWIM_SPEED : SPEED) / Math.max(1, Math.hypot(x, z));
    move.set((x * Math.cos(yaw) + forwardZ * Math.sin(yaw)) * scale, -z * Math.sin(pitch) * scale,
      (forwardZ * Math.cos(yaw) - x * Math.sin(yaw)) * scale);
    const blend = 1 - Math.exp(-12 * dt);
    velocity.x = MathUtils.lerp(velocity.x, move.x, blend);
    velocity.z = MathUtils.lerp(velocity.z, move.z, blend);

    let swingStarted = false;
    if (swingTime < SWING_DURATION) swingTime += dt;
    if (swingTime >= SWING_DURATION - EPSILON) {
      swingTime = SWING_DURATION;
      if (move.lengthSq() > EPSILON) {
        const target = Math.atan2(move.x, move.z) - root.rotation.y;
        root.rotation.y += Math.atan2(Math.sin(target), Math.cos(target)) * (1 - Math.exp(-18 * dt));
      }
      if (actions.attack && held?.userData.kind === 'sword') {
        swingTime = 0;
        swingId++;
        swingStarted = true;
      }
    }

    const pushDecay = Math.exp(-KNOCKBACK_DAMPING * dt);
    const pushStep = (1 - pushDecay) / KNOCKBACK_DAMPING;
    const previousX = position.x;
    const previousZ = position.z;
    position.x = MathUtils.clamp(position.x + velocity.x * dt + pushVelocity.x * pushStep, walkBounds.minX, walkBounds.maxX);
    position.z = MathUtils.clamp(position.z + velocity.z * dt + pushVelocity.z * pushStep, walkBounds.minZ, walkBounds.maxZ);
    constrainMovement?.(position, previousX, previousZ);
    pushVelocity.multiplyScalar(pushDecay);
    velocity.y = swimming ? MathUtils.lerp(velocity.y, move.y, blend) : velocity.y - GRAVITY * dt;
    const nextY = previousY + velocity.y * dt;
    clipPlatformSides(platforms, position, previousX, previousZ, Math.max(previousY, nextY));
    let landed = false;
    if (swimming) {
      const floor = floorHeight(position.x, position.z);
      const top = platformTop(platforms, position.x, position.z, startY, nextY);
      const bottom = Math.max(floor, top);
      // Where the seabed rises above the swim ceiling, step out onto shore.
      position.y = Math.max(bottom, Math.min(nextY, swimCeiling));
      if (position.y !== nextY) velocity.y = 0;
    } else if (velocity.y <= 0) {
      const top = platformTop(platforms, position.x, position.z, startY, nextY);
      const floor = floorHeight(position.x, position.z);
      const landing = Math.max(top, floor);
      if (nextY <= landing || (onFloor && !jumping && Number.isFinite(floor))) {
        position.y = landing;
        landed = !onFloor && !onPlatform;
        if (landed) squash = Math.min(0.17, -velocity.y * 0.023);
        velocity.y = 0;
      } else {
        position.y = nextY;
      }
    } else {
      const ceiling = platformCeiling(platforms, position.x, position.z, previousY);
      position.y = Math.min(nextY, ceiling);
      if (nextY >= ceiling) velocity.y = 0;
    }

    swim = submersion(position.y, waterLevel);
    present(dt, true);
    if (jumping || landed || swingStarted) return { jumped: Boolean(jumping), landed, swingStarted };
  }

  function setHeld(prop) {
    if (held === prop) return;
    held?.removeFromParent();
    held = prop;
    swingTime = SWING_DURATION;
    // Props supply their grip-local transform. A sword marks userData.kind as 'sword'.
    if (held) spirit.grip.add(held);
    present(0, false);
  }

  return {
    root, position, teleport, step, setHeld, stopMotion,
    get teleportRevision() { return teleportRevision; },
    setPose(name) { pose = name; },
    knockback(direction, distance) {
      pushVelocity.set(direction.x, 0, direction.z).normalize().multiplyScalar(distance * KNOCKBACK_DAMPING);
    },
    attachPoint(name) { return name === 'grip' ? spirit.grip : undefined; },
    strikeWindow() {
      return {
        swingId,
        active: exploring && swingTime >= STRIKE_START - EPSILON && swingTime <= STRIKE_END + EPSILON,
        forward: new Vector3(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y)),
      };
    },
    dispose() {
      setHeld(null);
      root.removeFromParent();
      spirit.dispose();
    },
  };
}
