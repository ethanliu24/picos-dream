import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from 'three';
import { createRandom } from '../../shared/helpers/random.js';
import { FIRE } from './settings.js';

const { platforms: style, temple } = FIRE;
const rim = [
  [-0.8, -1], [-1, -0.8], [-1, 0.8], [-0.8, 1],
  [0.8, 1], [1, 0.8], [1, -0.8], [0.8, -1],
];

function rockGeometry(lip, width, depth, thickness, random, palette, topTint) {
  const positions = [];
  const colors = [];
  const top = [0, 0, 0];
  const shoulder = rim.map(([x, z]) => [
    x * width * random(0.43, 0.5),
    -thickness * random(0.22, 0.46),
    z * depth * random(0.43, 0.5),
  ]);
  const base = rim.map(([x, z]) => [
    x * width * random(0.19, 0.37),
    -thickness * random(0.79, 0.98),
    z * depth * random(0.19, 0.37),
  ]);
  const bottom = [width * random(-0.15, 0.15), -thickness * 1.14, depth * random(-0.15, 0.15)];

  function triangle(a, b, c, tint) {
    positions.push(...a, ...b, ...c);
    const color = tint.clone().multiplyScalar(random(0.79, 1.18));
    for (let corner = 0; corner < 3; corner++) colors.push(color.r, color.g, color.b);
  }

  for (let i = 0; i < rim.length; i++) {
    const next = (i + 1) % rim.length;
    triangle(top, lip[i], lip[next], topTint);
    triangle(lip[i], shoulder[i], lip[next], palette.upper);
    triangle(lip[next], shoulder[i], shoulder[next], i % 3 === 0 ? palette.seam : palette.upper);
    triangle(shoulder[i], base[i], shoulder[next], palette.lower);
    triangle(shoulder[next], base[i], base[next], palette.lower);
    triangle(base[i], bottom, base[next], palette.lower);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createRockPlatforms(scene) {
  const random = createRandom(style.seed);
  const material = new MeshStandardMaterial({
    vertexColors: true, roughness: 0.92, emissive: '#3a1923', emissiveIntensity: 0.35,
  });
  const palette = Object.fromEntries(Object.entries(style.palette).map(([key, value]) => [key, new Color(value)]));
  let angle = 0;
  let baseY = temple.tiers.at(-1).top;
  const rocks = Array.from({ length: style.count }, (_, i) => {
    const step = style.route[i % style.route.length];
    const isSummit = i === style.count - 1;
    if (i > 0) angle += step.angleStep;
    baseY += step.rise;
    const fromSummit = style.count - 1 - i;
    const approach = isSummit ? 1 : Math.max(0, 1 - fromSummit / style.summit.approachRocks);
    const radius = style.radius + step.radiusOffset - approach * style.summit.radiusInset;
    const x = temple.x + Math.sin(angle) * radius;
    const z = temple.z + Math.cos(angle) * radius;
    const width = isSummit ? style.summit.width : random(...step.size);
    const depth = isSummit ? style.summit.depth : width * random(...style.aspect);
    const thickness = isSummit ? style.summit.thickness : random(...style.thickness);
    const lip = rim.map(([px, pz]) => [px * width / 2, 0, pz * depth / 2]);
    const group = new Group();
    const yaw = isSummit ? 0 : random(-style.yawVariation, style.yawVariation);
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    function makeFootprint(padding) {
      return rim.map(([px, pz]) => {
        const localX = px * (width / 2 + padding);
        const localZ = pz * (depth / 2 + padding);
        return [localX * cos + localZ * sin, localZ * cos - localX * sin];
      });
    }

    const footprint = makeFootprint(style.landingPadding);
    const body = makeFootprint(0);
    const halfX = Math.max(...footprint.map(([px]) => Math.abs(px)));
    const halfZ = Math.max(...footprint.map(([, pz]) => Math.abs(pz)));
    function contains(polygon, px, pz) {
      const localX = px - group.position.x;
      const localZ = pz - group.position.z;
      return polygon.every(([ax, az], edge) => {
        const [bx, bz] = polygon[(edge + 1) % polygon.length];
        return (bx - ax) * (localZ - az) - (bz - az) * (localX - ax) <= 1e-6;
      });
    }

    const platform = {
      y: baseY,
      bodyDepth: thickness * 1.14,
      contains: (px, pz) => contains(footprint, px, pz),
      containsBody: (px, pz) => contains(body, px, pz),
    };
    const topTint = step.shelf ? palette.shelf : palette.top;
    const mesh = new Mesh(rockGeometry(lip, width, depth, thickness, random, palette, topTint), material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.rotation.y = yaw;
    group.add(mesh);
    group.position.set(x, baseY, z);
    scene.add(group);

    const motion = isSummit ? 0 : step.motion;
    const driftAngle = angle + random(-0.2, 0.2);
    return {
      group, platform, x, z, baseY, halfX, halfZ,
      bob: motion * random(...style.motion.bob),
      swell: isSummit ? 0 : Math.min(1, fromSummit / style.summit.settleRocks),
      drift: motion * random(...style.motion.drift),
      driftX: Math.cos(driftAngle),
      driftZ: -Math.sin(driftAngle),
      driftPhase: i * style.motion.driftPhaseStep,
      speed: random(...style.motion.bobSpeed),
      phase: random(0, 2 * Math.PI),
    };
  });

  let time = 0;
  // Move the visible rocks and their landing surfaces in the same fixed step.
  function advancePlatforms(dt) {
    time += dt;
    const rise = Math.sin(time * style.motion.riseSpeed) * style.motion.riseAndFall;
    const driftTime = time * style.motion.driftSpeed;
    for (const rock of rocks) {
      const { group, platform, x, z, baseY, halfX, halfZ, bob, swell, drift, driftX, driftZ, driftPhase, speed, phase } = rock;
      const sway = Math.sin(driftTime + driftPhase) * drift;
      const height = baseY + Math.sin(time * speed + phase) * bob + rise * swell;
      group.position.set(x + sway * driftX, height, z + sway * driftZ);
      platform.previousY = platform.y;
      platform.y = group.position.y;
      platform.minX = group.position.x - halfX;
      platform.maxX = group.position.x + halfX;
      platform.minZ = group.position.z - halfZ;
      platform.maxZ = group.position.z + halfZ;
    }
  }

  advancePlatforms(0);
  const summit = rocks.at(-1);
  return {
    platforms: rocks.map(({ platform }) => platform),
    advancePlatforms,
    firstRock: rocks[0].group,
    lastStep: rocks.at(-2).group,
    summit: summit.platform,
    summitRock: summit.group,
  };
}
