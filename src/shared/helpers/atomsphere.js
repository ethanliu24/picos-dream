import * as THREE from 'three';
import { FOG, MOON_DIRECTION } from './palette.js';
import { LAVA_LEVEL } from './terrain.js';

const { clamp } = THREE.MathUtils;
const SHADOW_RANGE = 80;

function createLights(scene) {
  // The sky is dark; the ground is on fire. Everything is lit warm from below.
  const ambient = new THREE.HemisphereLight('#3b3263', '#e8481a', 1.1);
  const moon = new THREE.DirectionalLight('#9fb4ff', 1.5);
  moon.castShadow = true;

  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.08;

  Object.assign(moon.shadow.camera, {
    left: -SHADOW_RANGE,
    right: SHADOW_RANGE,
    top: SHADOW_RANGE,
    bottom: -SHADOW_RANGE,
    near: 10,
    far: 420,
  });

  scene.add(ambient, moon, moon.target);

  return {
    /** Keeps the shadowed area centred on the player. */
    follow(position) {
      moon.target.position.copy(position);
      moon.position.copy(position).addScaledVector(MOON_DIRECTION, 200);
    },
  };
}

/**
 * Embers climbing and ash sifting down, in a box that wraps around the camera
 * so it never runs out.
 */
function createEmbers(scene, time, glowTexture) {
  const count = 2600;
  const box = 130;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions.set([
      Math.random() * box,
      Math.random() * box,
      Math.random() * box,
    ], i * 3);

    seeds[i] = Math.random();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: time,
      uBox: { value: box },
      uMap: { value: glowTexture },
    },

    vertexShader: /* glsl */ `
            uniform float uTime;
            uniform float uBox;
            attribute float seed;
            varying vec3 vColor;

            void main() {
                // Two in three are embers, rising on the heat; the rest is ash, falling.
                bool ember = fract(seed * 3.0) > 0.34;
                float climb = ember ? 2.2 + seed * 5.0 : -(0.5 + seed * 0.8);

                vec3 drift = vec3(
                    sin(uTime * (0.5 + seed) + seed * 40.0) * 2.4 + uTime * 0.9,
                    uTime * climb,
                    cos(uTime * (0.4 + seed * 0.8) + seed * 70.0) * 2.4 + uTime * 0.4
                );

                vec3 world = mod(position + drift - cameraPosition, uBox) - uBox * 0.5 + cameraPosition;

                // Embers burn brightest low over the lava and gutter out as they climb.
                float altitude = world.y - ${LAVA_LEVEL.toFixed(1)};
                float alive = 1.0 - smoothstep(20.0, 85.0, altitude);
                float flicker = 0.5 + 0.5 * sin(uTime * (3.0 + seed * 6.0) + seed * 90.0);

                vColor = ember
                    ? mix(vec3(3.0, 0.5, 0.05), vec3(3.4, 1.7, 0.4), fract(seed * 11.0)) * flicker * alive
                    : vec3(0.22, 0.19, 0.2);

                vec4 mvPosition = viewMatrix * vec4(world, 1.0);
                gl_Position = projectionMatrix * mvPosition;

                float size = ember ? 0.16 + 0.2 * fract(seed * 17.0) : 0.24;
                gl_PointSize = size * 620.0 / -mvPosition.z;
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

export function createAtmosphere(scene, { time, glowTexture }) {
  scene.fog = new THREE.FogExp2(FOG.color.clone(), FOG.density);
  scene.background = FOG.color;

  const lights = createLights(scene);
  createEmbers(scene, time, glowTexture);

  return {
    /** Returns how strongly the air shimmers with heat at the camera, 0..1. */
    update(cameraPosition, playerPosition) {
      lights.follow(playerPosition);
      return clamp(1 - (cameraPosition.y - LAVA_LEVEL) / 70, 0.25, 1);
    },
  };
}
