import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addHalo, addMesh } from '../../shared/helpers/assets.js';
import { createRandom } from '../../shared/helpers/random.js';
import { addBrazier, block, crystalMaterial, glowMaterial, obsidianMaterial, pylon, roughen, runeMaterial, stoneMaterial } from './form.js';
import { FIRE } from './settings.js';
import { exposeWorldPosition } from './shaders.js';
import { BRIDGES, bridgeDeckAt, calderaShoreRadius, groundAt, riverDistance, wallness } from './terrain.js';

const { caldera: CALDERA, falls: FALLS, fallLip: FALL_LIP, feedLength: FEED_LENGTH, islets: ISLETS } = FIRE.terrain;
const { emberColor: EMBER, seeds: RANDOM_SEEDS } = FIRE.effects;
const { level: LAVA_LEVEL } = FIRE.lava;
const { causeway, places: PLACES } = FIRE;

const scratch = new THREE.Object3D();
const tint = new THREE.Color();
const vec = (x, y, z) => new THREE.Vector3(x, y, z);

/** A point on the ring: "bearing" round the caldera from due south, "inland" from the lake shore. */
function ringPoint(bearing, inland) {
  const northness = -Math.cos(bearing);
  const reach = calderaShoreRadius(northness) + inland;
  return [CALDERA.x + Math.sin(bearing) * reach, CALDERA.z + northness * reach];
}

/** Whether a spot is free of roads, rivers, the wall, and the arrival terrace. */
function isOpenGround(x, z, margin = 0) {
  const [spawnX, spawnZ] = PLACES.spawn;
  if (Math.hypot(x - spawnX, z - spawnZ) <= 15 + margin) return false;
  if (Math.abs(x - causeway.x) < 13 + margin && z > causeway.endZ - causeway.banks.reach) return false;
  if (riverDistance(x, z) < 15 + margin) return false;
  return wallness(x, z) <= 0.05;
}

/** How uneven the ground is around a point, in metres of height. */
function slopeAt(x, z) {
  return (
    Math.abs(groundAt(x + 2, z) - groundAt(x - 2, z)) +
    Math.abs(groundAt(x, z + 2) - groundAt(x, z - 2))
  );
}

/** Fills an instanced mesh from a list of placements, each a function that poses 'scratch'. */
function instances(scene, geometry, material, poses, colorOf) {
  const mesh = new THREE.InstancedMesh(geometry, material, poses.length);
  mesh.castShadow = mesh.receiveShadow = true;
  poses.forEach((pose, i) => {
    scratch.rotation.set(0, 0, 0);
    scratch.scale.setScalar(1);
    pose(scratch);
    scratch.updateMatrix();
    mesh.setMatrixAt(i, scratch.matrix);
    if (colorOf) mesh.setColorAt(i, colorOf(i));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (colorOf && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);
  return mesh;
}

/**
 * Lava wells up on the plateau behind the wall, runs to the lip through a
 * notch, and falls clear of the rock into the lake.
 */
function createLavaFalls(scene, { time, lava, fires }) {
  // The arc of the fall, as [distance out from the shore, height].
  const arc = [
    [9.5, FALL_LIP + 0.4],
    [8, FALL_LIP - 0.4],
    [6, FALL_LIP - 5],
    [4.2, FALL_LIP - 15],
    [2.8, FALL_LIP - 30],
    [1.4, FALL_LIP - 47],
    [0.2, LAVA_LEVEL - 0.5],
  ];

  for (const { bearing, width } of FALLS) {
    const at = (inland, y) => {
      const [x, z] = ringPoint(bearing, inland);
      return vec(x, y, z);
    };

    const points = [];
    for (let inland = FEED_LENGTH - 3; inland > 10; inland -= 6) points.push(at(inland, FALL_LIP + 0.45));
    for (const [inland, y] of arc) points.push(at(inland, y));

    lava.ribbon(points, {
      width: width - 0.6,
      right: vec(Math.cos(bearing), 0, Math.sin(bearing)),
      speed: 2.6,
    });

    const foot = at(0.5, LAVA_LEVEL + 0.5);
    addHalo(scene, [foot.x, 5, foot.z], width * 4, '#ff5a14', 0.3);
    fires.sparks(foot, { count: width * 9, speed: 15, spread: width * 0.7, seconds: 3, size: 0.3 });
    fires.smoke(foot, { size: width * 2.2, rise: 70, count: 12, spread: width, seconds: 12 });

    // A cinder cone sits over the spring that feeds each fall.
    const spring = at(FEED_LENGTH - 2, FALL_LIP);
    const cone = roughen(new THREE.CylinderGeometry(width * 0.5, width * 1.5, 9, 9, 3, true), 0.3);
    addMesh(scene, cone, stoneMaterial(time, '#2a2327'), [spring.x, FALL_LIP + 3.5, spring.z]);
    lava.pool(vec(spring.x, FALL_LIP + 7, spring.z), width * 0.6);
    fires.smoke(vec(spring.x, FALL_LIP + 8, spring.z), { size: width * 1.6, rise: 60, count: 8 });
    fires.sparks(vec(spring.x, FALL_LIP + 7, spring.z), { count: 30, speed: 20, spread: 5, seconds: 3.4, size: 0.4 });
  }
}

/** Clusters of six-sided columns, tallest in the middle, like a giant's causeway. */
function createBasalt(scene, { random, time }) {
  const columnRadius = 0.9;
  const spacing = columnRadius * Math.sqrt(3);
  const poses = [];

  const cluster = (centerX, centerZ, radius, height) => {
    const rows = Math.ceil(radius / spacing);
    for (let row = -rows; row <= rows; row++) {
      for (let column = -rows; column <= rows; column++) {
        // A hexagonal lattice: every other row is shifted half a column.
        const x = centerX + (column + (row & 1) * 0.5) * spacing;
        const z = centerZ + row * spacing * 0.866;
        const fromCenter = Math.hypot(x - centerX, z - centerZ) / radius;
        if (fromCenter > 1 - random(0, 0.25)) continue;

        const ground = groundAt(x, z);
        const top = ground + 0.4 + height * (1 - fromCenter ** 1.4) * random(0.55, 1);
        const base = Math.min(ground, LAVA_LEVEL) - 3;

        poses.push((pose) => {
          pose.position.set(x, (top + base) / 2, z);
          pose.scale.set(1, top - base, 1);
        });
      }
    }
  };

  for (const [x, z, radius, top] of ISLETS) cluster(x, z, radius * 0.8, top + random(2, 7));

  // Along the lake shore, some standing in the lava.
  for (let i = 0; i < 46; i++) {
    const [x, z] = ringPoint(random(-Math.PI, Math.PI), random(-7, 24));
    if (isOpenGround(x, z)) cluster(x, z, random(2.5, 6.5), random(2.5, 9));
  }

  // Fewer, larger outcrops farther back.
  for (let i = 0; i < 26; i++) {
    const [x, z] = ringPoint(random(-Math.PI, Math.PI), random(28, 105));
    if (isOpenGround(x, z, 4) && slopeAt(x, z) < 6) cluster(x, z, random(4, 8), random(5, 14));
  }

  const geometry = new THREE.CylinderGeometry(columnRadius, columnRadius, 1, 6);
  instances(scene, geometry, stoneMaterial(time, '#ffffff'), poses, () => tint.setHSL(random(0.9, 1.02) % 1, random(0.05, 0.14), random(0.012, 0.04)));
}

function createSpires(scene, { random, time }) {
  const poses = [];

  const spire = (x, z, height, radius) => {
    const ground = groundAt(x, z);
    const lean = [random(-0.28, 0.28), random(0, 6), random(-0.28, 0.28)];
    poses.push((pose) => {
      pose.position.set(x, ground + height * 0.42, z);
      pose.rotation.set(...lean);
      pose.scale.set(radius, height, radius);
    });
  };

  const stand = (x, z, height) => {
    spire(x, z, height, height * random(0.12, 0.18));
    for (let i = 0; i < 3; i++) {
      const smaller = height * random(0.3, 0.65);
      spire(x + random(-5, 5), z + random(-5, 5), smaller, smaller * random(0.13, 0.2));
    }
  };

  // Out on the ring, crowning the wall, and a few at the water's edge.
  for (let i = 0; i < 44; i++) {
    const [x, z] = ringPoint(random(-Math.PI, Math.PI), random(26, 125));
    if (isOpenGround(x, z, 6)) stand(x, z, random(10, 30));
  }

  for (let i = 0; i < 16; i++) {
    const [x, z] = ringPoint(random(-0.95, 0.95), random(14, 80));
    const nearFall = FALLS.some(({ bearing, width }) => {
      const [fallX, fallZ] = ringPoint(bearing, 40);
      return (
        Math.hypot(x - fallX, z - fallZ) <= width + 46 &&
        Math.abs(Math.atan2(x - CALDERA.x, CALDERA.z - z) - bearing) < 0.09
      );
    });
    if (nearFall) stand(x, z, random(14, 34));
  }

  for (let i = 0; i < 14; i++) {
    const [x, z] = ringPoint(random(-Math.PI, Math.PI), random(-4, 8));
    if (isOpenGround(x, z)) stand(x, z, random(5, 11));
  }

  instances(scene, new THREE.ConeGeometry(1, 1, 5, 1), obsidianMaterial(time), poses);
}

function createCrystals(scene, { random }) {
  const geometry = new THREE.OctahedronGeometry(1, 0).scale(0.32, 1.2, 0.32);
  const hot = [];
  const gold = [];

  for (let i = 0; i < 110; i++) {
    const [x, z] = ringPoint(random(-Math.PI, Math.PI), random(1, 70));
    if (!isOpenGround(x, z, 6)) continue;

    const ground = groundAt(x, z);
    const scale = random(0.7, 2.2);
    const poses = random() < 0.65 ? hot : gold;
    const shards = Math.floor(random(3, 7));

    for (let shard = 0; shard < shards; shard++) {
      const height = (shard === 0 ? 1.5 : random(0.5, 1.1)) * scale;
      const angle = random(0, Math.PI * 2);
      const reach = shard === 0 ? 0 : random(0.35, 0.9) * scale;
      const tilt = [random(-0.4, 0.4), angle, random(-0.4, 0.4)];

      poses.push((pose) => {
        pose.position.set(
          x + Math.cos(angle) * reach,
          ground + height * 0.6,
          z + Math.sin(angle) * reach
        );
        pose.rotation.set(...tilt);
        pose.scale.setScalar(height);
      });
    }

    if (scale > 1.7) addHalo(scene, [x, ground + scale, z], scale * 5, '#ff6a1c', 0.3);
  }

  instances(scene, geometry, crystalMaterial('#ff6a2a', '#e02400'), hot).castShadow = false;
  instances(scene, geometry, crystalMaterial('#ffb03a', '#e06a00'), gold).castShadow = false;
}

/** A bare, burnt tree: a trunk that forks three times. */
function createTreeGeometry(random) {
  const parts = [];
  const up = new THREE.Vector3(0, 1, 0);

  const grow = (start, direction, length, radius, depth) => {
    const limb = new THREE.CylinderGeometry(radius * 0.6, radius, length, 6, 1, true);
    limb.translate(0, length / 2, 0);
    limb.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, direction));
    limb.translate(start.x, start.y, start.z);
    parts.push(limb);

    if (depth <= 0) return;

    const end = start.clone().addScaledVector(direction, length);
    const forks = depth === 3 ? 3 : 2;
    for (let fork = 0; fork < forks; fork++) {
      const bend = vec(random(-1, 1), random(0.25, 1), random(-1, 1)).normalize();
      const next = direction.clone().lerp(bend, 0.6).normalize();
      grow(end, next, length * random(0.55, 0.75), radius * 0.6, depth - 1);
    }
  };

  grow(vec(0, -0.5, 0), vec(random(-0.12, 0.12), 1, random(-0.12, 0.12)).normalize(), 4.2, 0.5, 3);
  return mergeGeometries(parts);
}

function createTrees(scene, { random, time }) {
  // Charcoal bark, with embers still alive in its cracks.
  const material = new THREE.MeshStandardMaterial({ color: '#17110f', roughness: 1 });
  material.onBeforeCompile = (shader) => {
    exposeWorldPosition(shader, time);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
            vec3 cell = vWorld * 4.5;
            float vein = sin(cell.x + sin(cell.y * 1.7) * 2.0) * sin(cell.z + sin(cell.y * 1.3) * 2.0);
            float alive = smoothstep(0.8, 0.97, vein) * (0.6 + 0.4 * sin(uTime * 1.3 + cell.y * 0.8));
            totalEmissiveRadiance += vec3(2.2, 0.45, 0.04) * alive;`
    );
  };

  for (let variant = 0; variant < 3; variant++) {
    const poses = [];
    for (let i = 0; i < 60 && poses.length < 22; i++) {
      const [x, z] = ringPoint(random(-Math.PI, Math.PI), random(9, 60));
      if (!isOpenGround(x, z, -3) || slopeAt(x, z) > 4) continue;

      const ground = groundAt(x, z);
      const turn = random(0, 6);
      const size = random(1.1, 2.3);
      poses.push((pose) => {
        pose.position.set(x, ground, z);
        pose.rotation.set(random(-0.08, 0.08), turn, random(-0.08, 0.08));
        pose.scale.setScalar(size);
      });
    }
    instances(scene, createTreeGeometry(random), material, poses);
  }
}

function createBridges(scene, { time, fires }) {
  const stone = stoneMaterial(time, '#4b4247');
  const dark = stoneMaterial(time, '#2c262b');
  const stones = 11;

  for (const bridge of BRIDGES) {
    const span = new THREE.Group();
    span.position.set(bridge.x, 0, bridge.z);

    // The span's own X axis runs along the deck.
    span.rotation.y = Math.atan2(-bridge.dirZ, bridge.dirX);
    scene.add(span);

    const deckAt = (along) => bridgeDeckAt(bridge, along);
    const step = bridge.length / stones;

    for (let i = 0; i < stones; i++) {
      const along = (i + 0.5 - stones / 2) * step;
      const slab = block(
        span,
        [step + 0.1, 1.4, bridge.halfWidth * 2 + 0.8],
        [along, deckAt(along) - 0.7, 0],
        stone
      );
      slab.rotation.z = Math.atan2(deckAt(along + 0.5) - deckAt(along - 0.5), 1);

      for (const side of [-1, 1]) {
        block(
          span,
          [step * 0.8, 0.8, 0.5],
          [along, deckAt(along) + 0.3, side * (bridge.halfWidth + 0.15)],
          dark
        ).rotation.z = slab.rotation.z;
      }
    }

    for (const end of [-1, 1]) {
      const along = (end * bridge.length) / 2;
      const deck = deckAt(along);
      block(span, [4, 12, bridge.halfWidth * 2 + 2.4], [along, deck - 6.2, 0], dark);

      for (const side of [-1, 1]) {
        const post = [along, deck - 0.2, side * (bridge.halfWidth + 0.7)];
        pylon(span, { bottom: 0.9, top: 0.65, height: 2.4 }, post, dark);
        addBrazier(span, [post[0], post[1] + 2.3, post[2]], 0.6, { time, fires });
      }
    }
  }
}

/** Small cones that smoke and spit sparks, dotted round the ring. */
function createVents(scene, { random, time, fires }) {
  const cone = roughen(new THREE.CylinderGeometry(0.9, 2.8, 2.6, 8, 2, true), 0.35, 0.9);
  const throat = new THREE.CircleGeometry(0.95, 8).rotateX(-Math.PI / 2);
  let placed = 0;

  for (let i = 0; i < 80 && placed < 11; i++) {
    const [x, z] = ringPoint(random(-Math.PI, Math.PI), random(6, 55));
    if (!isOpenGround(x, z, -2) || slopeAt(x, z) > 3) continue;

    const ground = groundAt(x, z);
    const size = random(0.8, 1.7);
    const vent = new THREE.Group();
    vent.position.set(x, ground + 1.1 * size, z);
    vent.scale.setScalar(size);
    scene.add(vent);

    addMesh(vent, cone, stoneMaterial(time, '#2a2327'));
    addMesh(vent, throat, glowMaterial('#ff5a14', 2.6), [0, 1.0, 0], { shadows: false });

    const mouth = vec(x, ground + 2.4 * size, z);
    addHalo(scene, mouth.toArray(), 7 * size, '#ff5a14', 0.4);
    fires.smoke(mouth, { size: 4.5 * size, rise: 34, count: 7, seconds: 10 });
    fires.sparks(mouth, { count: 22, speed: 9, spread: 2.2, seconds: 2.4 });
    placed++;
  }
}

/** A ring of standing stones where the traveler arrives, open toward the temple. */
function createArrival(scene, { random, time, fires, runes }) {
  const [x, z] = PLACES.spawn;
  const ground = groundAt(x, z);
  const stone = stoneMaterial(time, '#3a3237');
  const carved = runeMaterial(runes, 0.34);

  // Two arcs of stones, east and west, leaving the way to the temple and the view behind clear.
  const stones = 10;
  for (let i = 0; i < stones; i++) {
    const side = i < stones / 2 ? 1 : -1;
    const angle = side * (0.75 + (i % (stones / 2)) * 0.41);
    const height = 5.5 + (i % 3) * 1.1;
    const standing = new THREE.Group();
    standing.position.set(x + Math.sin(angle) * 12.5, ground - 0.4, z + Math.cos(angle) * 12.5);
    standing.rotation.set(random(-0.06, 0.06), angle + Math.PI, random(-0.06, 0.06));
    scene.add(standing);

    pylon(standing, { bottom: 1.5, top: 1, height }, [0, 0, 0], stone);
    const strip = block(standing, [height * 0.62, 0.7, 0.1], [0, height * 0.5, 0.92], carved);
    strip.rotation.set(-0.07, 0, Math.PI / 2);
    strip.castShadow = false;
  }

  const circle = new THREE.RingGeometry(6.8, 7.05, 64).rotateX(-Math.PI / 2);
  addMesh(scene, circle, glowMaterial(EMBER, 1.5), [x, ground + 0.06, z], { shadows: false });

  const inner = new THREE.RingGeometry(2.1, 2.3, 6).rotateX(-Math.PI / 2);
  addMesh(scene, inner, glowMaterial(EMBER, 1.5), [x, ground + 0.06, z], { shadows: false });

  for (const side of [-1, 1]) {
    addBrazier(
      scene,
      [x + side * 6.5, groundAt(x + side * 6.5, z - 13), z - 13],
      1.5,
      { time, fires }
    );
  }
}

/**
 * Slabs of the old crater roof that never came down. They hang over the lake,
 * each still bleeding a thread of lava.
 */
function createFloatingShards(scene, { random, time, lava, fires }) {
  const rock = stoneMaterial(time, '#2f282d');
  const shards = [
    [-84, 58, -122, 13],
    [78, 70, -146, 26],
    [-58, 82, -296, 10],
    [202, 50, -52, 9],
    [112, 64, -24, 8],
    [30, 96, -176, 12],
  ].map(([x, y, z, size], i) => {
    const shard = new THREE.Group();
    shard.position.set(x, y, z);
    shard.rotation.y = i * 1.9;
    scene.add(shard);

    // Flat-topped above, a broken point below.
    const top = roughen(new THREE.CylinderGeometry(size * 0.9, size, size * 0.3, 8, 1), 0.3, 0.2);
    addMesh(shard, top, rock, [0, 0, 0]);

    const root = roughen(new THREE.ConeGeometry(size * 0.95, size * 1.5, 8, 3), 0.4, 0.2);
    addMesh(shard, root, rock, [0, -size * 0.88, 0]).rotation.x = Math.PI;

    for (let spike = 0; spike < 4; spike++) {
      const height = size * random(0.4, 0.9);
      const spire = new THREE.ConeGeometry(height * 0.16, height, 5);
      addMesh(
        shard,
        spire,
        obsidianMaterial(time),
        [
          random(-0.5, 0.5) * size,
          size * 0.15 + height * 0.45,
          random(-0.5, 0.5) * size,
        ]
      ).rotation.set(random(-0.2, 0.2), 0, random(-0.2, 0.2));
    }

    addMesh(
      shard,
      new THREE.OctahedronGeometry(size * 0.16, 0),
      crystalMaterial('#ff6a2a', '#e02400'),
      [0, -size * 1.62, 0]
    );

    // Two crossed ribbons, so the thread of lava shows from every side.
    const drip = [
      vec(0, -size * 1.6, 0),
      vec(0, -size * 3, 0),
      vec(0, LAVA_LEVEL - y - 1.5, 0),
    ];

    for (const right of [vec(1, 0, 0), vec(0, 0, 1)]) {
      lava.ribbon(drip, { width: size * 0.09, right, speed: 3, parent: shard });
    }

    const splash = vec(x, LAVA_LEVEL + 0.3, z);
    fires.sparks(splash, { count: 16, speed: 7, spread: 1.6, seconds: 2 });
    addHalo(scene, [x, 1.5, z], 12, '#ff5a14', 0.35);
    return shard;
  });

  return (elapsed) => {
    shards.forEach((shard, i) => {
      shard.position.y += Math.sin(elapsed * 0.4 + i * 1.7) * 0.0048;
      shard.rotation.y += 0.0004 * (i % 2 ? 1 : -1);
    });
  };
}

export function createScenery(scene, { time, lava, fires, runes }) {
  const kit = { time, lava, fires, runes, random: createRandom(RANDOM_SEEDS.scenery) };
  createLavaFalls(scene, kit);
  createBasalt(scene, kit);
  createSpires(scene, kit);
  createCrystals(scene, kit);
  createTrees(scene, kit);
  createBridges(scene, kit);
  createVents(scene, kit);
  createArrival(scene, kit);

  const animateShards = createFloatingShards(scene, kit);
  return { animate: animateShards };
}
