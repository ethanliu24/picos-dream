import * as THREE from 'three';
import { NOISE_GLSL } from '../../shared/helpers/shader.js';
import { FIRE } from './settings.js';

const { fog: FOG, flameBrightness } = FIRE.lighting;
const { wind: WIND } = FIRE.effects;

/**
 * Flames, smoke, and sparks. Builders all over the world register what they
 * need; finish() then packs each kind into a single instanced draw.
 */
/** Additive effects fade with distance instead of taking on the fog's color. */
const HAZE_GLSL = /* glsl */ `
float hazeAt(float range) {
    float thickness = ${FOG.density.toFixed(5)} * range;
    return exp(-thickness * thickness);
}
`;

function instanced(base, attributes) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = base.index;
  geometry.setAttribute('position', base.attributes.position);
  geometry.setAttribute('uv', base.attributes.uv);

  let count = 0;
  for (const [name, [values, size]] of Object.entries(attributes)) {
    geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(values), size));
    count = values.length / size;
  }

  geometry.instanceCount = count;
  return geometry;
}

function createFlames(scene, time, flames) {
  const origins = flames.flatMap((flame) => flame.position.toArray());
  const shapes = flames.flatMap((flame, i) => [flame.size * 0.62, flame.size, i * 0.618]);

  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: time, uBrightness: { value: flameBrightness } },
    vertexShader: /* glsl */ `
            ${HAZE_GLSL}

            attribute vec3 aOrigin;
            attribute vec3 aShape; // width, height, seed
            varying vec2 vUv;
            varying float vSeed;
            varying float vHaze;

            void main() {
                vUv = uv;
                vSeed = aShape.z;

                // Turn to face the camera, but stay upright. The card is wider than the flame, for its glow.
                vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
                vec3 world = aOrigin
                    + right * (uv.x - 0.5) * aShape.x * 3.0
                    + vec3(0.0, (uv.y * 1.6 - 0.3) * aShape.y, 0.0);

                vec4 mvPosition = viewMatrix * vec4(world, 1.0);
                vHaze = hazeAt(-mvPosition.z);
                gl_Position = projectionMatrix * mvPosition;
            }
        `,
    fragmentShader: /* glsl */ `
            ${NOISE_GLSL}

            uniform float uTime;
            uniform float uBrightness;
            varying vec2 vUv;
            varying float vSeed;
            varying float vHaze;

            void main() {
                // Flame coordinates: x in -1..1 across the flame, y from 0 at the base to 1 at the tip.
                float x = (vUv.x - 0.5) * 6.0;
                float y = vUv.y * 1.6 - 0.3;

                float rise = uTime * 2.2 + vSeed * 17.0;
                float lick = fbm(vec2(x * 1.6 + vSeed * 9.0, y * 2.6 - rise));
                float flicker = fbm(vec2(x * 3.5 - vSeed * 5.0, y * 5.0 - rise * 1.7));
                float sway = (lick - 0.5) * 1.1 * max(y, 0.0);

                float width = pow(max(1.0 - y, 0.0), 0.75) * smoothstep(-0.05, 0.15, y);
                float body = width - abs(x + sway) - y * 0.25 + (flicker - 0.5) * 0.7;
                float flame = smoothstep(0.0, 0.5, body) * step(0.0, y);

                vec3 color = mix(
                    vec3(2.0, 0.32, 0.03),
                    vec3(2.6, 1.0, 0.16),
                    smoothstep(0.2, 0.75, flame)
                );

                color = mix(
                    color,
                    vec3(2.8, 1.9, 0.7),
                    smoothstep(0.8, 1.0, flame) * (1.0 - y)
                );

                color *= flame;

                // A soft glow around the fire, which also lights the smoke of its own heat.
                vec2 fromHeart = vec2(x * 0.42, (y - 0.3) * 1.25);
                float glow = exp(-dot(fromHeart, fromHeart) * 2.6);

                color += vec3(1.0, 0.32, 0.06) * glow * (0.16 + 0.06 * sin(uTime * 9.0 + vSeed * 40.0));

                gl_FragColor = vec4(color * vHaze * uBrightness, 1.0);
            }
        `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const mesh = new THREE.Mesh(
    instanced(new THREE.PlaneGeometry(1, 1), {
      aOrigin: [origins, 3],
      aShape: [shapes, 3],
    }),
    material
  );

  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  scene.add(mesh);
}

function createSmoke(scene, time, plumes, random) {
  const origins = [];
  const motions = [];
  const looks = [];

  for (const plume of plumes) {
    for (let i = 0; i < plume.count; i++) {
      origins.push(...plume.position.toArray());
      motions.push(
        random(),
        plume.size * random(0.7, 1.3),
        plume.rise,
        plume.spread
      );
      looks.push(
        1 / (plume.seconds * random(0.8, 1.25)),
        plume.opacity,
        plume.heat
      );
    }
  }

  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: time,
      uWind: { value: WIND },
    },
    vertexShader: /* glsl */ `
            #include <fog_pars_vertex>

            uniform float uTime;
            uniform vec3 uWind;

            attribute vec3 aOrigin;
            attribute vec4 aMotion; // seed, size, rise, spread
            attribute vec3 aLook; // cycles per second, opacity, heat

            varying vec2 vUv;
            varying vec4 vPuff; // age, seed, opacity, heat

            void main() {
                float seed = aMotion.x;
                float age = fract(uTime * aLook.x + seed);

                vec3 center = aOrigin
                    + vec3(0.0, aMotion.z * age, 0.0)
                    + uWind * aMotion.z * age * age
                    + vec3(
                        sin(seed * 43.0 + age * 4.0),
                        0.0,
                        cos(seed * 71.0 + age * 3.0)
                    ) * aMotion.w * age;

                vec4 mvPosition = viewMatrix * vec4(center, 1.0);
                mvPosition.xy += (uv - 0.5) * aMotion.y * (0.35 + 1.5 * age);

                vUv = uv;
                vPuff = vec4(
                    age,
                    seed,
                    aLook.y * smoothstep(0.0, 0.1, age) * (1.0 - age),
                    aLook.z
                );

                gl_Position = projectionMatrix * mvPosition;

                #include <fog_vertex>
            }
        `,
    fragmentShader: /* glsl */ `
            #include <fog_pars_fragment>

            ${NOISE_GLSL}

            uniform float uTime;
            varying vec2 vUv;
            varying vec4 vPuff;

            void main() {
                vec2 fromCenter = (vUv - 0.5) * 2.0;
                float billow = fbm(vUv * 2.6 + vPuff.y * 31.0 + vec2(0.0, -uTime * 0.07));

                float alpha = smoothstep(
                    1.0,
                    0.25,
                    length(fromCenter) + (billow - 0.5) * 1.1
                ) * vPuff.z;

                if (alpha < 0.004) discard;

                // Young smoke is lit from within by the fire below it; it cools to ash-grey as it rises.
                vec3 ash = vec3(0.085, 0.065, 0.07) * (0.7 + 0.6 * billow)
                    + vec3(0.05, 0.02, 0.01) * fromCenter.y;

                vec3 lit = vec3(1.5, 0.42, 0.08) * (0.5 + billow) * (0.6 - 0.4 * fromCenter.y);
                float cooling = smoothstep(0.0, 0.45, vPuff.x);

                gl_FragColor = vec4(mix(lit * vPuff.w + ash, ash, cooling), alpha);

                #include <fog_fragment>
            }
        `,
    fog: true,
    transparent: true,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(
    instanced(new THREE.PlaneGeometry(1, 1), {
      aOrigin: [origins, 3],
      aMotion: [motions, 4],
      aLook: [looks, 3],
    }),
    material
  );

  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  scene.add(mesh);
}

function createSparks(scene, time, fountains, random, glowTexture) {
  const origins = [];
  const velocities = [];
  const lives = [];

  for (const fountain of fountains) {
    for (let i = 0; i < fountain.count; i++) {
      const angle = random(0, Math.PI * 2);
      const outward = fountain.spread * Math.sqrt(random());

      origins.push(...fountain.position.toArray());
      velocities.push(
        Math.cos(angle) * outward,
        fountain.speed * random(0.45, 1),
        Math.sin(angle) * outward
      );
      lives.push(
        fountain.seconds * random(0.6, 1),
        random(),
        fountain.size,
        fountain.gravity
      );
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(origins, 3));
  geometry.setAttribute('aVelocity', new THREE.Float32BufferAttribute(velocities, 3));
  geometry.setAttribute('aLife', new THREE.Float32BufferAttribute(lives, 4));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: time,
      uMap: { value: glowTexture },
    },
    vertexShader: /* glsl */ `
            ${HAZE_GLSL}

            uniform float uTime;
            attribute vec3 aVelocity;
            attribute vec4 aLife; // seconds, phase, size, gravity
            varying vec3 vColor;

            void main() {
                float age = fract(uTime / aLife.x + aLife.y);
                float t = age * aLife.x;

                vec3 world = position + aVelocity * t
                    - vec3(0.0, 0.5 * aLife.w * t * t, 0.0);

                vec4 mvPosition = viewMatrix * vec4(world, 1.0);
                gl_Position = projectionMatrix * mvPosition;

                gl_PointSize = aLife.z * (1.0 - age * 0.6) * 900.0 / -mvPosition.z;

                // White-hot when thrown, cooling to red.
                float heat = 1.0 - age;

                vColor = vec3(
                    3.2,
                    0.5 + 1.9 * heat * heat,
                    0.1 + 0.9 * pow(heat, 5.0)
                ) * smoothstep(0.0, 0.05, age) * heat * hazeAt(-mvPosition.z);
            }
        `,
    fragmentShader: /* glsl */ `
            uniform sampler2D uMap;
            varying vec3 vColor;

            void main() {
                gl_FragColor = vec4(vColor * texture2D(uMap, gl_PointCoord).a, 1.0);
            }
        `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 4;
  scene.add(points);
}

export function createFires(scene, { time, random, glowTexture }) {
  const flames = [];
  const plumes = [];
  const fountains = [];

  return {
    /** A flame 'size' tall, standing at a world position. */
    flame(position, size) {
      flames.push({ position: position.clone(), size });
    },

    /** Smoke puffs that rise 'rise' metres over 'seconds', widening as they go. */
    smoke(
      position,
      { size, rise, count = 10, spread = size * 0.4, seconds = 9, opacity = 0.5, heat = 0.6 }
    ) {
      plumes.push({
        position: position.clone(),
        size,
        rise,
        count,
        spread,
        seconds,
        opacity,
        heat,
      });
    },

    /** Sparks thrown upward at 'speed', falling back under 'gravity'. */
    sparks(position, { count, speed, spread, seconds = 2.5, size = 0.22, gravity = 9 }) {
      fountains.push({
        position: position.clone(),
        count,
        speed,
        spread,
        seconds,
        size,
        gravity,
      });
    },

    /** Builds everything registered so far. Call once, after the world is laid out. */
    finish() {
      createSmoke(scene, time, plumes, random);
      createFlames(scene, time, flames);
      createSparks(scene, time, fountains, random, glowTexture);
    },

    startAudio(audio) {
      for (const { position } of flames) {
        audio.play('fire.campfire', { position, loop: true });
      }
    },
  };
}
