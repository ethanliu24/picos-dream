import * as THREE from 'three';
import { addHalo } from '../../shared/helpers/assets.js';
import { valueNoise } from '../../shared/helpers/random.js';
import { FIRE } from './settings.js';
import { LAVA_GLSL } from './shaders.js';

const { eclipse, moon } = FIRE.lighting;
const { palette: SKY, radius: SKY_RADIUS, volcano: VOLCANO } = FIRE.sky;

const skyVertexShader = /* glsl */ `
    varying vec3 vDirection;

    void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

const skyFragmentShader = /* glsl */ `
    ${LAVA_GLSL}

    uniform float uTime;
    uniform float uFlash;
    uniform vec2 uEclipseBrightness;
    uniform vec2 uMoonBrightness;
    uniform vec3 uEclipse;
    uniform vec3 uMoon;
    uniform vec3 uStorm;
    uniform vec3 uZenith;
    uniform vec3 uMiddle;
    uniform vec3 uHorizon;

    varying vec3 vDirection;

    const float DISC = 0.062; // The eclipse's radius, in radians.

    void main() {
        vec3 direction = normalize(vDirection);
        float height = direction.y;

        vec3 color = mix(uHorizon, uMiddle, smoothstep(-0.04, 0.24, height));
        color = mix(color, uZenith, smoothstep(0.2, 0.8, height));

        // The lava sea lights the haze along the horizon, most of all under the volcano.
        float towardStorm = max(dot(normalize(direction.xz), normalize(uStorm.xz)), 0.0);
        float low = 1.0 - smoothstep(0.0, 0.3, abs(height));

        color += vec3(1.0, 0.24, 0.04) * low * (0.08 + 0.3 * pow(towardStorm, 6.0));

        // A few stars through the gaps.
        vec2 starCell = direction.xz / (abs(height) + 0.25) * 130.0;

        float star = step(0.99, hash21(floor(starCell)))
            * (1.0 - smoothstep(0.05, 0.3, length(fract(starCell) - 0.5)));

        float twinkle = 0.6 + 0.4 * sin(
            uTime * 2.0 + hash21(floor(starCell) + 3.0) * 50.0
        );

        color += vec3(0.8, 0.85, 1.0) * star * twinkle * smoothstep(0.25, 0.7, height) * 0.9;

        // A pale moon behind the traveler.
        float towardMoon = dot(direction, uMoon);

        color += vec3(0.75, 0.82, 1.0) * (
            smoothstep(0.9993, 0.9996, towardMoon) * uMoonBrightness.x
            + pow(max(towardMoon, 0.0), 300.0) * uMoonBrightness.y
        );

        // Ash clouds, lit red from underneath.
        float cover = 0.0;
        float storm = pow(towardStorm, 3.0);

        if (height > 0.0) {
            vec2 plane = direction.xz / (height + 0.12) * 0.9
                + vec2(uTime * 0.008, uTime * 0.003);

            float density = fbm(plane);

            cover = smoothstep(0.4, 0.7, density + storm * 0.12)
                * smoothstep(0.0, 0.1, height) * 0.92;

            float belly = (1.0 - smoothstep(0.35, 0.8, density))
                * (0.25 + 0.75 * low + storm * 0.5);

            vec3 cloud = mix(
                vec3(0.028, 0.016, 0.03),
                vec3(0.5, 0.09, 0.02),
                belly * 0.6
            );

            // Lightning inside the ash above the volcano.
            cloud += vec3(0.65, 0.6, 1.0)
                * uFlash * storm * fbm(plane * 2.3 + uFlash * 3.0) * 3.0;

            color = mix(color, cloud, cover);
        }

        // The eclipse: a black disc, a burning rim, and a ragged corona.
        float away = acos(clamp(dot(direction, uEclipse), -1.0, 1.0)) / DISC;

        vec3 side = normalize(cross(uEclipse, vec3(0.0, 1.0, 0.0)));
        float around = atan(
            dot(direction, side),
            dot(direction, cross(side, uEclipse))
        );

        float rays = fbm(vec2(around * 2.5, uTime * 0.06)) * 0.8
            + fbm(vec2(around * 9.0, 4.0)) * 0.4;

        float corona = exp(-max(away - 1.0, 0.0) * (2.2 - rays * 1.2))
            * step(1.0, away);

        float rim = exp(-abs(away - 1.03) * 28.0);

        vec3 eclipse = vec3(1.0, 0.42, 0.12) * corona * uEclipseBrightness.x
            + vec3(1.0, 0.8, 0.5) * rim * uEclipseBrightness.y;

        color = mix(
            color,
            vec3(0.004, 0.002, 0.004),
            (1.0 - smoothstep(0.96, 1.0, away)) * (1.0 - cover * 0.6)
        );

        color += eclipse * (1.0 - cover * 0.7);

        gl_FragColor = vec4(color, 1.0);
    }
`;

const volcanoVertexShader = /* glsl */ `
    #include <fog_pars_vertex>

    varying vec2 vUv;
    varying vec3 vNormalWorld;

    void main() {
        vUv = uv;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);

        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        #include <fog_vertex>
    }
`;

const volcanoFragmentShader = /* glsl */ `
    #include <fog_pars_fragment>

    ${LAVA_GLSL}

    uniform float uTime;
    uniform vec3 uMoon;

    varying vec2 vUv;
    varying vec3 vNormalWorld;

    void main() {
        vec3 normal = normalize(vNormalWorld);
        float moonlight = max(dot(normal, uMoon), 0.0);

        vec3 rock = vec3(0.05, 0.04, 0.05) * (0.5 + 1.6 * moonlight)
            + vec3(0.12, 0.03, 0.01) * (1.0 - vUv.y);

        // Rivers of lava run down from the crater, branching as they go.
        float run = vUv.y * 4.0 + uTime * 0.03;
        float wander = fbm(vec2(vUv.x * 14.0, run * 0.6)) - 0.5;

        float veins = 1.0 - abs(
            2.0 * fbm(vec2(vUv.x * 46.0 + wander * 5.0, run)) - 1.0
        );

        float river = smoothstep(0.86, 0.985, veins)
            * smoothstep(0.12, 0.75, vUv.y);

        float crater = smoothstep(0.9, 1.0, vUv.y);

        float flicker = 0.75 + 0.25 * fbm(
            vec2(vUv.x * 60.0, run * 3.0 - uTime * 0.4)
        );

        gl_FragColor = vec4(
            rock + blackbody(max(river * 0.8 * flicker, crater * 0.9)),
            1.0
        );

        #include <fog_fragment>
    }
`;

/** A concave cone, roughened, with its texture seam turned away from the caldera. */
function createVolcanoGeometry() {
  const { radius, height, crater } = VOLCANO;
  const geometry = new THREE.CylinderGeometry(1, 1, 1, 96, 40, true);
  const positions = geometry.attributes.position;

  for (let i = 0; i < positions.count; i++) {
    const rise = positions.getY(i) + 0.5;
    const angle = Math.atan2(positions.getZ(i), positions.getX(i));

    const lumps = valueNoise(
      Math.cos(angle) * 4 + 9,
      Math.sin(angle) * 4 + rise * 6
    ) - 0.5;

    const reach = crater
      + (radius - crater) * (1 - rise) ** 1.9
      + lumps * 46 * (1 - rise * 0.7);

    const lip = (valueNoise(
      Math.cos(angle) * 3,
      Math.sin(angle) * 3
    ) - 0.5) * 30 * rise ** 6;

    positions.setXYZ(
      i,
      Math.cos(angle) * reach,
      rise * height + lip,
      Math.sin(angle) * reach
    );
  }

  positions.needsUpdate = true;
  geometry.computeVertexNormals();

  return geometry.rotateY(-Math.PI / 2);
}

/** Jagged forks of lightning that hang in the plume, shown one at a time. */
function createBolts(scene, random) {
  const material = new THREE.LineBasicMaterial({
    color: new THREE.Color(5, 4.6, 8),
    fog: false,
    transparent: true,
  });

  const bolts = [];

  for (let i = 0; i < 5; i++) {
    const points = [];

    const point = new THREE.Vector3(
      VOLCANO.x + random(-90, 90),
      VOLCANO.height + random(150, 240),
      VOLCANO.z + random(-40, 40)
    );

    const fall = random(110, 190);

    for (let step = 0; step < 16; step++) {
      points.push(point.clone());

      point.x += random(-17, 17);
      point.y -= (fall / 16) * random(0.5, 1.5);
      point.z += random(-9, 9);

      // An occasional fork.
      if (step > 3 && random() < 0.25) {
        const fork = point.clone().add(
          new THREE.Vector3(random(-36, 36), -random(14, 34), 0)
        );

        points.push(point.clone(), fork, point.clone());
      }
    }

    const bolt = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(points),
      material
    );

    bolt.visible = false;
    bolt.frustumCulled = false;

    scene.add(bolt);
    bolts.push(bolt);
  }

  return bolts;
}

export function createSky(scene, { time, fires, random }) {
  const flash = { value: 0 };

  const stormDirection = new THREE.Vector3(
    VOLCANO.x,
    VOLCANO.height * 1.4,
    VOLCANO.z + 60
  );

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(SKY_RADIUS, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: time,
        uFlash: flash,
        uEclipse: { value: eclipse.direction },
        uEclipseBrightness: { value: new THREE.Vector2(eclipse.coronaBrightness, eclipse.rimBrightness) },
        uMoonBrightness: { value: new THREE.Vector2(moon.discBrightness, moon.haloBrightness) },
        uMoon: { value: moon.direction },
        uStorm: { value: stormDirection.normalize() },
        uZenith: { value: SKY.zenith },
        uMiddle: { value: SKY.middle },
        uHorizon: { value: SKY.horizon },
      },
      vertexShader: skyVertexShader,
      fragmentShader: skyFragmentShader,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
  );

  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);

  const volcano = new THREE.Mesh(
    createVolcanoGeometry(),
    new THREE.ShaderMaterial({
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        uTime: time,
        uMoon: { value: moon.direction },
      },
      vertexShader: volcanoVertexShader,
      fragmentShader: volcanoFragmentShader,
      fog: true,
      side: THREE.DoubleSide,
    })
  );

  volcano.position.set(VOLCANO.x, -6, VOLCANO.z);
  scene.add(volcano);

  // The crater: a glow, a column of ash, and rock thrown high into the air.
  const crater = new THREE.Vector3(
    VOLCANO.x,
    VOLCANO.height - 10,
    VOLCANO.z
  );

  const glow = addHalo(scene, crater.toArray(), 360, '#ff5a14', 0.4);

  fires.smoke(crater, {
    size: 150,
    rise: 520,
    count: 46,
    spread: 110,
    seconds: 46,
    opacity: 0.85,
    heat: 1.2,
  });

  fires.sparks(crater, {
    count: 70,
    speed: 105,
    spread: 34,
    seconds: 9,
    size: 5.5,
    gravity: 22,
  });

  const bolts = createBolts(scene, random);
  let strikeAt = 3;
  let strikeUntil = 0;
  let struck = bolts[0];

  return {
    update(elapsed, cameraPosition) {
      dome.position.copy(cameraPosition);
      glow.material.opacity = 0.34 + 0.08 * Math.sin(elapsed * 0.9);

      if (elapsed > strikeAt) {
        struck = bolts[Math.floor(random(0, bolts.length))];
        strikeUntil = elapsed + random(0.25, 0.5);
        strikeAt = elapsed + random(2.5, 8);
      }

      // A strike stutters rather than shining steadily.
      const striking = elapsed < strikeUntil;
      const stutter = striking && Math.sin(elapsed * 70) > -0.3 ? 1 : 0;

      for (const bolt of bolts) {
        bolt.visible = bolt === struck && stutter === 1;
      }

      flash.value = striking
        ? 0.45 + 0.55 * stutter
        : flash.value * 0.85;
    },
  };
}
