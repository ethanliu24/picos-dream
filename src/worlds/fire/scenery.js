import { walkBounds } from './terrain.js';
import { fireStyle } from './settings.js';
import {
  DirectionalLight, Group, HemisphereLight, PointLight, Scene,
} from 'three';
import { dressFestival } from './festival.js';
import { batches, lanternKit, LANTERN_HALF_SPAN } from './lanterns.js';

// [min, max]: amplitude in world units, speed in radians per second.
// Keep the amplitude small so consecutive jumps stay within the player's reach.
const PLATFORM_BOB = { amplitude: [0.03, 0.1], speed: [0.55, 1.35] };

// Fold the route back over the valley. Small offsets vary each visit while
// the anchors keep consecutive jumps reachable and leave room overhead.
const ROUTE = [
  [0, 0], [1.4, -2], [3.6, -3], [4.3, -5.4], [2.4, -7],
  [0, -7.4], [-1.8, -5.7], [-4, -4.8], [-4.5, -2.4], [-2.5, -1],
  [-0.2, -1.8], [1.3, -3.8], [3.7, -4.3], [4.4, -6.7], [2.5, -8.2],
  [0.2, -7.3], [-2, -8.4], [-4, -6.9], [-3.8, -4.4], [-1.7, -3.1],
  [0.6, -3.9], [2, -6], [1, -8.2], [-1.4, -10.2],
];

function between(min, max) {
  return min + Math.random() * (max - min);
}

export function createScenery() {
  const scene = new Scene();
  scene.name = 'Fire';
  const animate = dressFestival(scene);
  const summitLantern = new Group();
  scene.add(summitLantern);
  const ceremonial = batches(summitLantern);
  const lantern = lanternKit();
  const movingLanterns = [];
  let platformTime = 0;
  let y = 0;
  const platforms = ROUTE.map(([anchorX, anchorZ], index) => {
    const summit = index === ROUTE.length - 1;
    const x = anchorX + between(-0.14, 0.14);
    const z = anchorZ + between(-0.14, 0.14);
    y += between(0.72, 0.89);
    const width = summit ? 3.4 : between(1.45, 2.4);
    const depth = summit ? 2.2 : between(1.25, 1.8);
    const body = summit ? 0.95 : between(0.26, 0.42);

    const halfWidth = width * LANTERN_HALF_SPAN;
    const halfDepth = depth * LANTERN_HALF_SPAN;
    const platform = { y, minX: x - halfWidth, maxX: x + halfWidth, minZ: z - halfDepth, maxZ: z + halfDepth };
    if (summit) {
      platform.bodyDepth = lantern(ceremonial, x, y, z, width, body * 1.5, depth);
    } else {
      const group = new Group();
      const batch = batches(group);
      platform.bodyDepth = lantern(batch, 0, 0, 0, width, body * 1.5, depth);
      batch.finish();
      group.position.set(x, y, z);
      scene.add(group);
      movingLanterns.push({ group, platform, baseY: y });
    }
    return platform;
  });

  for (const motion of movingLanterns) {
    motion.amplitude = between(...PLATFORM_BOB.amplitude);
    motion.speed = between(...PLATFORM_BOB.speed);
    motion.phase = between(0, 2 * Math.PI);
  }

  function advancePlatforms(dt) {
    platformTime += dt;
    for (const { group, platform, baseY, amplitude, speed, phase } of movingLanterns) {
      platform.previousY = platform.y;
      platform.y = baseY + Math.sin(platformTime * speed + phase) * amplitude;
      group.position.y = platform.y;
    }
  }

  advancePlatforms(0);
  ceremonial.finish();
  const light = fireStyle.lighting;
  const key = new DirectionalLight(light.key, light.strength);
  key.position.set(...light.direction);
  const glow = new PointLight(light.entry, light.entryStrength, light.entryReach);
  glow.position.set(...light.entryPosition);
  scene.add(new HemisphereLight(light.sky, light.bounce, light.fill), key, glow);
  return { scene, platforms, advancePlatforms, walkBounds, summitLantern, animate };
}
