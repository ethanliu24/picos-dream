import * as THREE from 'three';
import { addHalo, addMesh } from '../../shared/helpers/assets.js';
import { createRandom } from '../../shared/helpers/random.js';
import { NOISE_GLSL } from '../../shared/helpers/shader.js';
import { addBrazier, block, createRuneTexture, glowMaterial, obsidianMaterial, pylon, runeMaterial, stoneMaterial, taperedTube } from './form.js';
import { FIRE } from './settings.js';
import { LAVA_GLSL } from './shaders.js';
import { causewayDeckAt, groundAt } from './terrain.js';

const { causeway, places: PLACES, temple: TEMPLE } = FIRE;
const { emberColor: EMBER, seeds: RANDOM_SEEDS } = FIRE.effects;
const { level: LAVA_LEVEL } = FIRE.lava;
const TEMPLE_TOP = TEMPLE.tiers.at(-1).top;

const scratch = new THREE.Object3D();
const vec = (x, y, z) => new THREE.Vector3(x, y, z);

const WALL = '#4b4247';
const TRIM = '#5d5257';
const DARK = '#2c2626';

const HEART_HEIGHT = TEMPLE_TOP + TEMPLE.heart.heightAboveSummit;
const HEART_RADIUS = TEMPLE.heart.radius;

function createTiers(temple, { time, runes }) {
  const wall = stoneMaterial(time, WALL);
  const trim = stoneMaterial(time, TRIM);
  let floor = -1;

  for (const { half, top } of TEMPLE.tiers) {
    const side = half * 2;

    block(temple, [side, top - floor, side], [0, (top + floor) / 2, 0], wall);
    block(temple, [side + 1.4, 0.7, side + 1.4], [0, top - 0.35, 0], trim);

    // A frieze of burning runes runs round each tier under its cornice.
    const frieze = runeMaterial(runes, Math.round(half / 6));

    for (let face = 0; face < 4; face++) {
      const band = block(temple, [side + 0.3, 1.5, 0.3], [0, top - 1.9, half], frieze);
      band.position.applyAxisAngle(THREE.Object3D.DEFAULT_UP, (face * Math.PI) / 2);
      band.rotation.y = (face * Math.PI) / 2;
      band.castShadow = false;
    }

    floor = top;
  }
}

/** Build a staircase on a face's local +Z axis. */
function createStair(stair, { time, fires }) {
  const stairTop = TEMPLE.tiers.at(-1).half;
  const rise = TEMPLE_TOP - TEMPLE.ground;
  const stairBottom = stairTop + rise * TEMPLE.stairRun;
  const width = TEMPLE.stairHalfWidth * 2;

  /** A wedge under the stair's slope, 'lift' above it, extruded 'thickness' wide. */
  const wedge = (lift, thickness, x) => {
    const shape = new THREE.Shape([
      new THREE.Vector2(stairTop, TEMPLE_TOP + lift),
      new THREE.Vector2(stairBottom, TEMPLE.ground + lift),
      new THREE.Vector2(stairBottom + lift, TEMPLE.ground + lift),
      new THREE.Vector2(stairBottom + lift, TEMPLE.ground - 2),
      new THREE.Vector2(stairTop, TEMPLE.ground - 2),
    ]);

    // Extrusion runs along Z; turn it so the profile lies along Z and the thickness along X.
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: false,
    }).rotateY(-Math.PI / 2).translate(x + thickness / 2, 0, 0);

    return addMesh(stair, geometry, stoneMaterial(time, WALL));
  };

  wedge(-0.9, width, 0);
  for (const side of [-1, 1]) wedge(1.3, 1.6, side * (TEMPLE.stairHalfWidth + 0.8));

  const length = stairBottom - stairTop;
  const count = Math.ceil(length / TEMPLE.stairStepDepth);
  const stepDepth = length / count;

  const steps = new THREE.InstancedMesh(
    new THREE.BoxGeometry(width, 0.6, stepDepth),
    stoneMaterial(time, TRIM),
    count
  );

  steps.castShadow = steps.receiveShadow = true;

  for (let i = 0; i < count; i++) {
    const z = stairTop + (i + 0.5) * stepDepth;

    scratch.position.set(
      0,
      TEMPLE_TOP - (z - stairTop) / TEMPLE.stairRun - 0.3,
      z
    );
    scratch.rotation.set(0, 0, 0);
    scratch.scale.setScalar(1);
    scratch.updateMatrix();
    steps.setMatrixAt(i, scratch.matrix);
  }

  steps.instanceMatrix.needsUpdate = true;
  stair.add(steps);

  for (const side of [-1, 1]) {
    addBrazier(
      stair,
      [side * 10, TEMPLE.ground - 0.2, stairBottom + 1],
      1.7,
      { time, fires }
    );
  }
}

/**
 * Lava wells up in the middle of the top tier, runs out along three channels,
 * and drops from tier to tier before crossing the island into the lake.
 */
function createOverflow(temple, { time, lava, fires }) {
  const top = TEMPLE_TOP;

  const { radiusOffset, thickness, heightOffset } = TEMPLE.wellRim;
  const wellRim = new THREE.TorusGeometry(
    TEMPLE.wellRadius + radiusOffset,
    thickness,
    6,
    28
  ).rotateX(Math.PI / 2);

  addMesh(temple, wellRim, stoneMaterial(time, DARK), [0, top + heightOffset, 0]);
  lava.pool(vec(0, top + 0.55, 0), TEMPLE.wellRadius, { parent: temple });

  const lip = stoneMaterial(time, DARK);

  for (const [dirX, dirZ] of TEMPLE.overflow.directions) {
    const at = (reach, y) => vec(dirX * reach, y, dirZ * reach);
    const right = vec(-dirZ, 0, dirX).normalize();
    const points = [at((TEMPLE.wellRadius - 0.4) * Math.SQRT1_2, top + 0.25)];

    // From the innermost tier outward, each one spills onto the next.
    for (let i = TEMPLE.tiers.length - 1; i >= 0; i--) {
      const { half, top: level } = TEMPLE.tiers[i];
      const landingReach = half + 1.8;
      const landing = i > 0 ? TEMPLE.tiers[i - 1].top : Math.max(LAVA_LEVEL,
        groundAt(TEMPLE.x + dirX * landingReach, TEMPLE.z + dirZ * landingReach));

      points.push(
        at(half, level + 0.25),
        at(half + 0.9, level - 0.4),
        at(half + 1.1, landing + 1),
        at(landingReach, landing + 0.25)
      );

      // A pair of stone jaws where the fall leaves its tier, and sparks where it lands.
      for (const side of [-1, 1]) {
        const jaw = block(
          temple,
          [2.6, 1.3, 1.2],
          [0, level + 0.35, 0],
          lip
        );

        jaw.position.add(at(half - 0.6, 0)).addScaledVector(right, side * 2.2);
        jaw.rotation.y = Math.atan2(-dirZ, dirX);
      }

      const foot = temple.localToWorld(at(half + 1.4, landing + 0.3));
      fires.sparks(foot, { count: 14, speed: 5, spread: 1.6, seconds: 1.6, size: 0.16 });
      fires.smoke(foot, { size: 5, rise: 14, count: 5 });
    }

    // Across the island, following the groove in the ground, until it meets the lake.
    for (let reach = TEMPLE.tiers[0].half + 3; reach < (TEMPLE.islandRadius + 20) * Math.SQRT1_2; reach += 2) {
      const ground = groundAt(
        TEMPLE.x + dirX * reach,
        TEMPLE.z + dirZ * reach
      );

      if (ground < LAVA_LEVEL - 0.6) {
        points.push(at(reach, LAVA_LEVEL - 0.3));
        break;
      } else {
        points.push(at(reach, ground + 0.4));
      }
    }

    lava.ribbon(points, {
      width: TEMPLE.overflow.width,
      right,
      parent: temple,
    });
  }
}

/** Four pillars on the top tier, each ending in a claw of volcanic glass that reaches for the Heart. */
function createSanctum(temple, { time, runes }) {
  const stone = stoneMaterial(time, TRIM);
  const glass = obsidianMaterial(time);
  const band = runeMaterial(runes, 1);
  const shaftHeight = 16;
  const reach = 11.5;

  for (const cornerX of [-1, 1]) {
    for (const cornerZ of [-1, 1]) {
      const x = cornerX * reach;
      const z = cornerZ * reach;

      block(temple, [3.8, 1.6, 3.8], [x, TEMPLE_TOP + 0.8, z], stone);

      const shaft = new THREE.CylinderGeometry(1.25, 1.55, shaftHeight, 8);
      addMesh(temple, shaft, stone, [x, TEMPLE_TOP + 1.6 + shaftHeight / 2, z]);

      const collar = new THREE.CylinderGeometry(1.5, 1.6, 1.6, 16, 1, true);
      addMesh(temple, collar, band, [x, TEMPLE_TOP + 9, z], { shadows: false });

      const capitalY = TEMPLE_TOP + 1.6 + shaftHeight + 0.7;
      block(temple, [3.6, 1.4, 3.6], [x, capitalY, z], stone);

      const claw = new THREE.QuadraticBezierCurve3(
        vec(x, capitalY + 0.5, z),
        vec(x * 1.25, capitalY + 15, z * 1.25),
        vec(x * 0.42, capitalY + 8.5, z * 0.42)
      );

      addMesh(temple, taperedTube(claw, 1.25, 0.08), glass);
    }
  }
}

const heartFragmentShader = /* glsl */ `
    ${LAVA_GLSL}

    uniform float uTime;

    varying vec3 vLocal;
    varying vec3 vNormalLocal;
    varying vec3 vViewNormal;
    varying vec3 vViewDirection;

    void main() {
        // Project the lava pattern along each axis and blend, so the sphere has no seam.
        vec3 weight = pow(abs(normalize(vNormalLocal)), vec3(4.0));
        weight /= weight.x + weight.y + weight.z;

        float heat =
            lavaHeat(vLocal.yz * 0.55, uTime * 2.0, 0.75) * weight.x +
            lavaHeat(vLocal.zx * 0.55 + 4.0, uTime * 2.0, 0.75) * weight.y +
            lavaHeat(vLocal.xy * 0.55 + 9.0, uTime * 2.0, 0.75) * weight.z;

        float beat = 0.82 + 0.18 * sin(uTime * 1.4) + 0.06 * sin(uTime * 7.0);
        float rim = pow(
            1.0 - max(
                dot(normalize(vViewNormal), normalize(vViewDirection)),
                0.0
            ),
            2.0
        );

        vec3 color = blackbody(0.22 + heat * 0.75) * 0.9 * beat
            + vec3(2.2, 0.7, 0.12) * rim;

        gl_FragColor = vec4(color, 1.0);
    }
`;

function createBeam(time) {
  const { height, baseRadius, tipRadius, opacity, glow, roughness, ior, thickness } = TEMPLE.heart.beam;
  const geometry = new THREE.CylinderGeometry(tipRadius, baseRadius, height, 20, 1, true)
    .translate(0, height / 2, 0);
  const material = new THREE.MeshPhysicalMaterial({
    transmission: 1, roughness, thickness, ior, specularIntensity: 0,
    opacity, transparent: true, depthWrite: false, fog: false,
  });

  // Three.js transmission samples the scenery behind the beam, with roughness controlling the blur.
  material.onBeforeCompile = shader => {
    shader.uniforms.uBeamTime = time;
    shader.uniforms.uBeamGlow = { value: glow };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBeamUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBeamUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `
        #include <common>
        ${NOISE_GLSL}
        varying vec2 vBeamUv;
        uniform float uBeamTime;
        uniform float uBeamGlow;
      `)
      .replace('#include <opaque_fragment>', /* glsl */ `
        float angle = vBeamUv.x * 6.2831853;
        vec2 around = vec2(cos(angle), sin(angle)) * 1.4;
        float streaks = fbm(around + vec2(0.0, vBeamUv.y * 40.0 - uBeamTime * 2.4));
        float heightFade = pow(clamp(1.0 - vBeamUv.y, 0.0, 1.0), 1.6)
          * smoothstep(0.0, 0.01, vBeamUv.y);
        float edgeFade = smoothstep(0.08, 0.65, dot(normal, normalize(vViewPosition)));

        diffuseColor.a *= heightFade * edgeFade;
        outgoingLight += vec3(1.0, 0.4, 0.1) * uBeamGlow * (0.25 + 0.9 * streaks);
        #include <opaque_fragment>
      `);
  };
  return new THREE.Mesh(geometry, material);
}

const passThroughVertexShader = /* glsl */ `
    varying vec2 vUv;
    varying vec3 vLocal;
    varying vec3 vNormalLocal;
    varying vec3 vViewNormal;
    varying vec3 vViewDirection;

    void main() {
        vUv = uv;
        vLocal = position;
        vNormalLocal = normal;
        vViewNormal = normalMatrix * normal;

        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewDirection = -mvPosition.xyz;

        gl_Position = projectionMatrix * mvPosition;
    }
`;

/**
 * The Heart: a ball of living lava hung above the well. Streams climb into it
 * from below, rings and broken shell turn around it, and a column of light
 * stands on it up into the ash.
 */
function createHeart(temple, { time, lava, runes, random }) {
  const heart = new THREE.Group();
  heart.position.y = HEART_HEIGHT;
  temple.add(heart);

  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(HEART_RADIUS, 5),
    new THREE.ShaderMaterial({
      uniforms: { uTime: time },
      vertexShader: passThroughVertexShader,
      fragmentShader: heartFragmentShader,
    })
  );

  heart.add(core);
  addHalo(heart, [0, 0, 0], 30, '#ff6a1c', 0.28);
  addHalo(heart, [0, 0, 0], 80, '#f3a08a', 0.1);

  const { color, intensity, distance, decay } = TEMPLE.heart.light;
  const light = new THREE.PointLight(color, intensity, distance, decay);
  heart.add(light);

  // Rings on three axes, and a band of runes turning the other way.
  const rings = [6.4, 7.6, 8.9].map((radius, i) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.17, 6, 72),
      glowMaterial('#ff8a2e', 1.0)
    );

    ring.rotation.set(1.1 + i * 0.9, i * 1.3, 0);
    heart.add(ring);
    return ring;
  });

  const runeMap = runes.clone();
  runeMap.repeat.set(4, 1);
  runeMap.needsUpdate = true;

  const runeBand = new THREE.Mesh(
    new THREE.CylinderGeometry(10.6, 10.6, 1.5, 64, 1, true),
    new THREE.MeshBasicMaterial({
      map: runeMap,
      color: new THREE.Color(EMBER).multiplyScalar(1.6),
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  heart.add(runeBand);

  // The broken shell it hatched from, and rubble caught in its pull.
  const shardGeometry = new THREE.TetrahedronGeometry(1, 0);

  const swarm = (count, near, far, size) => {
    const mesh = new THREE.InstancedMesh(
      shardGeometry,
      obsidianMaterial(time),
      count
    );

    for (let i = 0; i < count; i++) {
      scratch.position.setFromSphericalCoords(
        random(near, far),
        random(0.5, Math.PI - 0.5),
        random(0, Math.PI * 2)
      );

      scratch.rotation.set(random(0, 6), random(0, 6), random(0, 6));
      scratch.scale.set(
        random(0.4, 1) * size,
        random(0.4, 1) * size,
        random(0.2, 0.5) * size
      );
      scratch.updateMatrix();
      mesh.setMatrixAt(i, scratch.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
    heart.add(mesh);
    return mesh;
  };

  const shell = swarm(34, HEART_RADIUS + 0.9, HEART_RADIUS + 2.2, 1.5);
  const rubble = swarm(46, 12, 19, 1.1);

  // Three streams spiral up out of the well into the Heart.
  const wellTop = TEMPLE_TOP + 0.5;
  const climb = HEART_HEIGHT - HEART_RADIUS * 0.7 - wellTop;

  for (let strand = 0; strand < 3; strand++) {
    const points = [];

    for (let step = 0; step <= 14; step++) {
      const along = step / 14;
      const angle = (strand / 3) * Math.PI * 2 + along * 3.6;
      const radius = THREE.MathUtils.lerp(3.6, 0.9, along ** 0.8);

      points.push(vec(
        Math.cos(angle) * radius,
        wellTop + along * climb,
        Math.sin(angle) * radius
      ));
    }

    lava.stream(
      new THREE.CatmullRomCurve3(points),
      0.34,
      { speed: 4, parent: temple }
    );
  }

  heart.add(createBeam(time));

  return {
    heart,
    animate(elapsed) {
      heart.position.y = HEART_HEIGHT + Math.sin(elapsed * 0.7) * 0.6;
      core.rotation.y = elapsed * 0.15;

      rings.forEach((ring, i) => {
        ring.rotation.x += 0.004 * (i + 1);
        ring.rotation.y = elapsed * (0.3 + i * 0.17) * (i % 2 ? -1 : 1);
      });

      runeBand.rotation.y = -elapsed * 0.22;
      shell.rotation.y = elapsed * 0.2;
      shell.rotation.x = Math.sin(elapsed * 0.3) * 0.2;
      rubble.rotation.y = -elapsed * 0.07;
      light.intensity = intensity * (0.85 + 0.15 * Math.sin(elapsed * 1.4));
    },
  };
}

function createOrnaments(temple, { time, fires, runes }) {
  const stone = stoneMaterial(time, DARK);
  const [lower, middle] = TEMPLE.tiers;
  const carved = runeMaterial(runes, 0.25);

  for (const cornerX of [-1, 1]) {
    for (const cornerZ of [-1, 1]) {
      // Obelisks on the lowest tier, tipped with fire-glass.
      const x = cornerX * (lower.half - 3.5);
      const z = cornerZ * (lower.half - 3.5);

      pylon(
        temple,
        { bottom: 2.1, top: 1.2, height: 10 },
        [x, lower.top, z],
        stone
      );

      const tip = new THREE.ConeGeometry(1.2, 2.4, 4).rotateY(Math.PI / 4);
      addMesh(
        temple,
        tip,
        glowMaterial('#ff8a2a', 1.7),
        [x, lower.top + 11.2, z],
        { shadows: false }
      );

      for (let face = 0; face < 4; face++) {
        // Turned on end, so the runes read down the obelisk.
        const angle = (face * Math.PI) / 2;
        const strip = block(temple, [6, 0.9, 0.1], [0, 0, 0], carved);

        strip.position.set(
          x + Math.sin(angle) * 1.22,
          lower.top + 5,
          z + Math.cos(angle) * 1.22
        );
        strip.rotation.set(0, angle, Math.PI / 2);
        strip.castShadow = false;
      }

      addBrazier(
        temple,
        [
          cornerX * (middle.half - 3),
          middle.top,
          cornerZ * (middle.half - 3),
        ],
        1.5,
        { time, fires }
      );
    }
  }
}

/** Two pylons and a lintel where the causeway reaches the island. */
function createGate(temple, { time, fires, runes }) {
  const stone = stoneMaterial(time, WALL);
  const z = TEMPLE.islandRadius;
  const height = 22;

  for (const side of [-1, 1]) {
    pylon(
      temple,
      { bottom: 5, top: 3.6, height },
      [side * 9.5, 1, z],
      stone
    );

    addBrazier(
      temple,
      [side * 9.5, height + 1, z],
      2.2,
      { time, fires }
    );

    const banner = block(
      temple,
      [2.1, 2.2, 0.12],
      [side * 9.5, 12, z + 3.3],
      runeMaterial(runes, 0.3)
    );

    banner.rotation.z = Math.PI / 2;
    banner.castShadow = false;
  }

  block(temple, [24, 3, 4.4], [0, height - 2.5, z], stone);
  block(temple, [27, 1, 5.4], [0, height - 0.5, z], stoneMaterial(time, TRIM));

  // The temple's sign burns in the middle of the lintel, on both faces.
  const sigil = new THREE.Group();
  sigil.position.set(0, height - 2.5, z);
  temple.add(sigil);

  for (const face of [-1, 1]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.14, 6, 28),
      glowMaterial(EMBER, 2.2)
    );

    ring.position.z = face * 2.25;

    const eye = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.5, 0),
      glowMaterial('#ffd27a', 2.8)
    );

    eye.position.z = face * 2.25;
    sigil.add(ring, eye);
  }
}

function createCauseway(scene, { time, fires, random }) {
  const { x, halfWidth, startZ, endZ } = causeway;
  const length = startZ - endZ;
  const stone = stoneMaterial(time, WALL);
  const dark = stoneMaterial(time, DARK);

  // Paving slabs, each a little out of true.
  const slabCount = Math.ceil(length / 2.4);
  const slabLength = length / slabCount;
  const slope = Math.atan2(causewayDeckAt(startZ) - causewayDeckAt(endZ), length);

  const slabs = new THREE.InstancedMesh(
    new THREE.BoxGeometry(halfWidth * 2 + 1, 1.2, slabLength - 0.06),
    stoneMaterial(time, TRIM),
    slabCount
  );

  slabs.castShadow = slabs.receiveShadow = true;

  for (let i = 0; i < slabCount; i++) {
    const z = startZ - (i + 0.5) * slabLength;
    scratch.position.set(x, causewayDeckAt(z) - 0.6 + random(-0.05, 0), z);

    scratch.rotation.set(
      -slope + random(-0.006, 0.006),
      random(-0.01, 0.01),
      random(-0.006, 0.006)
    );

    scratch.scale.setScalar(1);
    scratch.updateMatrix();
    slabs.setMatrixAt(i, scratch.matrix);
  }

  slabs.instanceMatrix.needsUpdate = true;
  scene.add(slabs);

  // Piers down into the lava, with a fire-post on each side above every pier.
  const spacing = 12;

  for (let z = startZ - 5; z > endZ + 2; z -= spacing) {
    const deck = causewayDeckAt(z);
    const bed = Math.min(groundAt(x, z), LAVA_LEVEL) - 2;

    block(
      scene,
      [halfWidth * 2 + 3, deck - 1 - bed, 3.4],
      [x, (deck - 1 + bed) / 2, z],
      stone
    );

    for (const side of [-1, 1]) {
      const postX = x + side * (halfWidth + 0.9);

      pylon(
        scene,
        { bottom: 0.95, top: 0.7, height: 2.6 },
        [postX, deck - 0.4, z],
        dark
      );

      addBrazier(scene, [postX, deck + 2.1, z], 0.62, { time, fires });
    }
  }

  // A low kerb between the posts.
  for (const side of [-1, 1]) {
    const midZ = (startZ + endZ) / 2;
    block(
      scene,
      [0.7, 0.7, length / Math.cos(slope)],
      [x + side * (halfWidth + 0.5), causewayDeckAt(midZ) + 0.2, midZ],
      dark
    ).rotation.x = -slope;
  }
}

/**
 * A stone giant standing in the lake, pouring lava from a bowl in its hands.
 * Built facing +Z, then turned toward the causeway.
 */
function createColossus(scene, [x, z], heading, { time, lava, fires }) {
  const colossus = new THREE.Group();
  colossus.position.set(x, 0, z);
  colossus.rotation.y = heading;
  scene.add(colossus);
  colossus.updateWorldMatrix(true, false);

  const stone = stoneMaterial(time, '#453c42');
  const dark = stoneMaterial(time, DARK);
  const eye = glowMaterial('#ffb04a', 3.3);

  block(colossus, [13, 12, 12], [0, -3, 0], dark);
  block(colossus, [14.5, 1, 13.5], [0, 3, 0], stone);

  // Robe, torso, shoulders.
  const robe = new THREE.CylinderGeometry(3.3, 4.9, 14, 8).scale(1, 1, 0.8);
  addMesh(colossus, robe, stone, [0, 10.5, 0]);

  const chest = new THREE.CylinderGeometry(4.4, 3.4, 7, 6).scale(1, 1, 0.62);
  addMesh(colossus, chest, stone, [0, 20.8, 0]);

  block(colossus, [12, 2.2, 4.6], [0, 24.2, 0], stone);

  for (const side of [-1, 1]) {
    pylon(
      colossus,
      { bottom: 1.9, top: 0.4, height: 3.2 },
      [side * 5.4, 25.2, 0],
      dark
    );
  }

  // Head, with a tall crown and burning eyes.
  block(colossus, [2.6, 1.6, 2.6], [0, 25.8, 0], stone);
  block(colossus, [3.6, 4.4, 3.8], [0, 28.6, 0.2], stone);
  block(colossus, [4.2, 0.9, 4.3], [0, 30.6, 0.2], dark);

  pylon(
    colossus,
    { bottom: 2.5, top: 1.5, height: 3.6 },
    [0, 31, 0.2],
    dark
  );

  for (const side of [-1, 1]) {
    block(
      colossus,
      [0.9, 0.34, 0.2],
      [side * 0.85, 29.2, 2.12],
      eye
    ).castShadow = false;

    const horn = new THREE.ConeGeometry(0.5, 4.2, 5);
    addMesh(colossus, horn, dark, [side * 2.4, 32.4, 0.2]).rotation.z = -side * 0.5;
  }

  block(
    colossus,
    [1.5, 0.22, 0.2],
    [0, 27.4, 2.12],
    glowMaterial(EMBER, 1.7)
  ).castShadow = false;

  addHalo(colossus, [0, 29.2, 2.6], 7, '#ff8a2a', 0.35);

  // A burning sign on the chest.
  const sign = new THREE.Mesh(
    new THREE.TorusGeometry(1.2, 0.16, 6, 6),
    glowMaterial(EMBER, 2.2)
  );

  sign.position.set(0, 21.4, 2.75);
  colossus.add(sign);

  // Arms reach forward and down to hold the bowl.
  for (const side of [-1, 1]) {
    const upper = block(
      colossus,
      [2, 7, 2.2],
      [side * 5.1, 21, 1.6],
      stone
    );

    upper.rotation.x = -0.5;

    const fore = block(
      colossus,
      [1.8, 1.9, 7],
      [side * 3.9, 18.3, 5.6],
      stone
    );

    fore.rotation.y = -side * 0.34;
  }

  const bowl = new THREE.Group();
  bowl.position.set(0, 16.2, 8.4);
  bowl.scale.setScalar(3.1);
  colossus.add(bowl);

  addMesh(
    bowl,
    new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    dark,
    [0, 1, 0]
  );

  addMesh(
    bowl,
    new THREE.TorusGeometry(1, 0.09, 5, 12).rotateX(Math.PI / 2),
    stone,
    [0, 1, 0]
  );

  lava.pool(vec(0, 19.05, 8.4), 2.9, { parent: colossus });

  // The pour: over the lip, then a long fall to the lake.
  const lip = 11.3;

  lava.ribbon(
    [
      vec(0, 19.1, lip - 1.2),
      vec(0, 19.15, lip),
      vec(0, 18.6, lip + 0.7),
      vec(0, 15, lip + 1.5),
      vec(0, 8, lip + 2.1),
      vec(0, LAVA_LEVEL - 0.4, lip + 2.4),
    ],
    { width: 2.4, right: vec(1, 0, 0), parent: colossus }
  );

  const splash = colossus.localToWorld(vec(0, LAVA_LEVEL + 0.3, lip + 2.4));

  fires.sparks(splash, { count: 40, speed: 9, spread: 3, seconds: 2.2 });
  fires.smoke(splash, { size: 9, rise: 26, count: 8 });
  addHalo(scene, splash.toArray(), 16, '#ff5a14', 0.25);
  fires.flame(colossus.localToWorld(vec(0, 19.1, 8.4)), 3.4);
}

export function createTemple(scene, { time, lava, fires }) {
  const random = createRandom(RANDOM_SEEDS.temple);
  const runes = createRuneTexture(random);
  const temple = new THREE.Group();

  temple.position.set(TEMPLE.x, 0, TEMPLE.z);
  scene.add(temple);
  temple.updateWorldMatrix(true, false);

  const kit = { time, lava, fires, runes, random };

  createTiers(temple, kit);
  for (let face = 0; face < 4; face++) {
    const stair = new THREE.Group();
    stair.rotation.y = face * Math.PI / 2;
    temple.add(stair);
    createStair(stair, kit);
  }
  createOverflow(temple, kit);
  createSanctum(temple, kit);
  createOrnaments(temple, kit);
  createGate(temple, kit);

  const heart = createHeart(temple, kit);

  createCauseway(scene, kit);

  // Each giant is turned to face the middle of the causeway.
  for (const place of [PLACES.colossusEast, PLACES.colossusWest]) {
    createColossus(
      scene,
      place,
      Math.atan2(-place[0], 40 - place[1]),
      kit
    );
  }

  return { runes, ...heart };
}
