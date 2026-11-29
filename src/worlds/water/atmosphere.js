import * as THREE from 'three';
import { getGlowTexture } from '../../shared/helpers/assets.js';
import { SEA_LEVEL } from './terrain.js';
import { SKY_COLORS } from './sky.js';
import { WATER } from './settings.js';

const { lerp, smoothstep, clamp } = THREE.MathUtils;

const AIR = { ...WATER.lighting.daylight, fog: SKY_COLORS.horizon };
const SHALLOWS = { ...WATER.lighting.shallows, fog: new THREE.Color(WATER.lighting.shallows.fog) };
const DEEP = { ...WATER.lighting.deep, fog: new THREE.Color(WATER.lighting.deep.fog) };
const SHADOW_RANGE = 70;

function createLights(scene, sunDirection) {
  const ambient = new THREE.HemisphereLight(WATER.lighting.ambientSky, WATER.lighting.ambientGround, AIR.ambient);
  const sun = new THREE.DirectionalLight(WATER.lighting.sunColor, AIR.sun);

  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;

  Object.assign(sun.shadow.camera, {
    left: -SHADOW_RANGE, right: SHADOW_RANGE,
    top: SHADOW_RANGE, bottom: -SHADOW_RANGE,
    near: 10, far: 400
  });

  sun.shadow.camera.updateProjectionMatrix();
  scene.add(ambient, sun, sun.target);

  return {
    ambient,
    sun,
    follow(position) {
      sun.target.position.copy(position);
      sun.position.copy(position).addScaledVector(sunDirection, 200);
    }
  };
}

function createMotes(scene, time) {
  const { count, box } = WATER.lighting.motes;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions.set([Math.random() * box, Math.random() * box, Math.random() * box], i * 3);
    seeds[i] = Math.random();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: time,
      uBox: { value: box },
      uMap: { value: getGlowTexture() },
      uCoastGlow: { value: WATER.coast.glow },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uBox;
      uniform float uCoastGlow;
      attribute float seed;
      varying vec3 vColor;

      void main() {
        vec3 drift = vec3(sin(uTime * 0.3 + seed * 40.0), uTime * (0.25 + seed * 0.5), cos(uTime * 0.23 + seed * 70.0));
        vec3 world = mod(position + drift - cameraPosition, uBox) - uBox * 0.5 + cameraPosition;
        bool underwater = world.y < ${SEA_LEVEL.toFixed(1)};
        float twinkle = 0.55 + 0.45 * sin(uTime * (1.5 + seed * 3.0) + seed * 90.0);
        vec3 plankton = mix(vec3(0.3, 1.0, 0.9), vec3(0.7, 0.6, 1.0), fract(seed * 7.0));
        vColor = (underwater ? plankton * 2.2 : vec3(1.0, 0.9, 0.6) * 1.3 * uCoastGlow) * twinkle;

        vec4 mvPosition = viewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float size = underwater ? 0.5 : 0.22;
        gl_PointSize = size * (0.5 + seed) * 420.0 / -mvPosition.z;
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
    blending: THREE.AdditiveBlending
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
}

function createLightShafts(scene, time, sunDirection) {
  const { spacing, cellsPerSide, length, width, strength: intensity } = WATER.lighting.lightShafts;

  const geometry = new THREE.PlaneGeometry(width, length);
  geometry.translate(0, -length / 2, 0);

  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: time, uStrength: { value: 0 }, uPhase: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;

      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStrength;
      uniform float uPhase;
      varying vec2 vUv;

      void main() {
        float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
        float flicker = 0.55 + 0.45 * sin(uTime * 0.8 + uPhase);
        float beam = across * across * vUv.y * vUv.y * flicker * uStrength;
        gl_FragColor = vec4(vec3(0.55, 0.95, 1.0) * beam, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending
  });

  // Tilt beams along the sun's direction.
  const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sunDirection);
  const group = new THREE.Group();
  const shafts = [];

  for (let i = 0; i < cellsPerSide * cellsPerSide; i++) {
    const shaft = new THREE.Group();
    shaft.quaternion.copy(tilt);

    for (const turn of [0, Math.PI / 2]) {
      const blade = new THREE.Mesh(geometry, material.clone());
      blade.material.uniforms.uTime = time;
      blade.rotation.y = turn;
      shaft.add(blade);
    }

    group.add(shaft);
    shafts.push(shaft);
  }

  scene.add(group);

  const hash = (x, z) => {
    const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };

  return {
    update(cameraPosition, strength) {
      group.visible = strength > 0.01;
      if (!group.visible) return;

      const originX = Math.round(cameraPosition.x / spacing);
      const originZ = Math.round(cameraPosition.z / spacing);

      shafts.forEach((shaft, i) => {
        const cellX = originX + (i % cellsPerSide) - (cellsPerSide - 1) / 2;
        const cellZ = originZ + Math.floor(i / cellsPerSide) - (cellsPerSide - 1) / 2;

        shaft.position.set(
          (cellX + hash(cellX, cellZ) * 0.8) * spacing,
          SEA_LEVEL + 0.5,
          (cellZ + hash(cellZ, cellX) * 0.8) * spacing
        );

        const reach = Math.hypot(shaft.position.x - cameraPosition.x, shaft.position.z - cameraPosition.z);
        const fade = 1.0 - smoothstep(reach, spacing * 1.5, spacing * 2.4);

        for (const blade of shaft.children) {
          blade.material.uniforms.uStrength.value = strength * fade * intensity;
          blade.material.uniforms.uPhase.value = hash(cellX + 3, cellZ + 7) * 20.0;
        }
      });
    }
  };
}

export function createAtmosphere(scene, { time, sunDirection }) {
  const fog = new THREE.FogExp2(AIR.fog.clone(), AIR.density);
  scene.fog = fog;
  scene.background = fog.color;

  const lights = createLights(scene, sunDirection);
  const shafts = createLightShafts(scene, time, sunDirection);
  createMotes(scene, time);

  const waterFog = new THREE.Color();

  return {
    /** 0 in air, 1 underwater */
    update(cameraPosition, playerPosition) {
      const below = SEA_LEVEL - cameraPosition.y;
      const submerged = clamp(below / 0.25, 0, 1);
      const deepness = smoothstep(below, 3, 30);

      waterFog.copy(SHALLOWS.fog).lerp(DEEP.fog, deepness);
      fog.color.copy(AIR.fog).lerp(waterFog, submerged);
      fog.density = lerp(AIR.density, lerp(SHALLOWS.density, DEEP.density, deepness), submerged);

      lights.sun.intensity = lerp(AIR.sun, lerp(SHALLOWS.sun, DEEP.sun, deepness), submerged);
      lights.ambient.intensity = lerp(AIR.ambient, lerp(SHALLOWS.ambient, DEEP.ambient, deepness), submerged);

      lights.follow(playerPosition);
      shafts.update(cameraPosition, submerged * (1.0 - deepness * 0.8));

      return submerged;
    }
  };
}
