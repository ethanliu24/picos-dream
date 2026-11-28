import * as THREE from 'three';
import { MAP, SEA_LEVEL } from './terrain.js';
import { NOISE_GLSL } from './shaders.js';
import { WATER } from './settings.js';

const RADIUS = 2600;
const RINGS = 200;
const SPOKES = 200;

function createDiscGeometry() {
  const positions = [];
  const indices = [];

  for (let ring = 0; ring <= RINGS; ring++) {
    const radius = RADIUS * (ring / RINGS) ** 2.6;

    for (let spoke = 0; spoke < SPOKES; spoke++) {
      const angle = (spoke / SPOKES) * Math.PI * 2;
      positions.push(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    }
  }

  for (let ring = 0; ring < RINGS; ring++) {
    for (let spoke = 0; spoke < SPOKES; spoke++) {
      const a = ring * SPOKES + spoke;
      const b = ring * SPOKES + ((spoke + 1) % SPOKES);
      indices.push(a, b, a + SPOKES, b, b + SPOKES, a + SPOKES);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

const WAVES_GLSL = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uHeightMap;
  uniform vec3 uMapRect;

  float seabedAt(vec2 point) {
    return texture2D(uHeightMap, (point - uMapRect.xy) / uMapRect.z).r;
  }

  float swell(vec2 p) {
    return 0.34 * sin(dot(p, vec2(0.09, 0.05)) + uTime * 0.9)
      + 0.21 * sin(dot(p, vec2(-0.05, 0.13)) + uTime * 1.15)
      + 0.11 * sin(dot(p, vec2(0.21, -0.16)) + uTime * 1.7);
  }
`;

const vertexShader = /* glsl */ `
  #include <fog_pars_vertex>

  ${WAVES_GLSL}

  varying vec3 vWorld;

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    float calm = smoothstep(0.2, 7.0, -seabedAt(world.xz));
    world.y += swell(world.xz) * calm;
    vWorld = world.xyz;

    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;

    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  #include <fog_pars_fragment>

  ${NOISE_GLSL}
  ${WAVES_GLSL}

  uniform vec3 uSun;
  uniform vec3 uShallow;
  uniform vec3 uMid;
  uniform vec3 uDeep;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSkyZenith;
  uniform float uBrightness;
  uniform float uReflection;
  uniform float uFoam;
  uniform float uGlare;

  varying vec3 vWorld;

  // Large swell with smaller wind-driven ripples.
  float surface(vec2 p, float calm, float detail) {
    float ripples = sin(dot(p, vec2(1.3, 0.7)) + uTime * 2.1)
      + sin(dot(p, vec2(-0.9, 1.6)) + uTime * 2.6)
      + 0.6 * sin(dot(p, vec2(2.3, -1.9)) + uTime * 3.3);

    float chop = valueNoise(p * 0.8 + uTime * 0.35) - 0.5;
    return swell(p) * calm + (ripples * 0.03 + chop * 0.16) * detail;
  }

  void main() {
    vec2 p = vWorld.xz;
    float depth = -seabedAt(p);
    float calm = smoothstep(0.2, 7.0, depth);

    vec3 toCamera = cameraPosition - vWorld;
    float range = length(toCamera);
    vec3 view = toCamera / range;
    float detail = 1.0 / (1.0 + range * 0.012);

    const float e = 0.3;
    vec3 normal = normalize(vec3(
      surface(p - vec2(e, 0.0), calm, detail) - surface(p + vec2(e, 0.0), calm, detail),
      2.0 * e,
      surface(p - vec2(0.0, e), calm, detail) - surface(p + vec2(0.0, e), calm, detail)
    ));

    vec3 color;
    float alpha;

    if (gl_FrontFacing) {
      // Turquoise shallows transition into deep blue.
      vec3 body = mix(uShallow, uMid, smoothstep(0.3, 7.0, depth));
      body = mix(body, uDeep, smoothstep(6.0, 26.0, depth));

      float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(normal, view), 0.0), 5.0);
      vec3 reflected = reflect(-view, normal);
      vec3 sky = mix(uSkyHorizon, uSkyZenith, sqrt(max(reflected.y, 0.0)));
      color = mix(body, sky, fresnel * uReflection);

      float glint = max(dot(reflected, uSun), 0.0);
      color += vec3(1.0, 0.95, 0.82) * uGlare * (pow(glint, 600.0) * 7.0 + pow(glint, 60.0) * 0.1);

      // Foam gathers around shallow shorelines.
      float drift = valueNoise(p * 0.6 + uTime * 0.15);
      float shoreline = 1.0 - smoothstep(0.05, 0.5, depth + drift * 0.25);
      float bands = smoothstep(0.82, 1.0, sin(depth * 3.4 - uTime * 1.3 + drift * 3.0));
      float foam = clamp(shoreline + bands * 0.6 * (1.0 - smoothstep(0.4, 2.6, depth)), 0.0, 1.0) * uFoam;

      color = mix(color, vec3(1.0), foam);
      alpha = mix(0.4, 0.95, smoothstep(0.0, 9.0, depth));

      // The surface becomes more opaque at glancing angles.
      float glancing = 1.0 - smoothstep(0.05, 0.45, dot(normal, view));
      alpha = max(max(alpha, fresnel), max(foam, glancing));
    } else {
      // Underwater: a bright window overhead that darkens toward the edges.
      float window = pow(max(dot(-normal, view), 0.0), 2.0);
      color = mix(vec3(0.02, 0.24, 0.45), vec3(0.45, 0.88, 1.0), window);

      vec3 through = normalize(-view + (normal - vec3(0.0, 1.0, 0.0)) * 1.5);
      color += vec3(1.0, 0.97, 0.85) * uGlare * pow(max(dot(through, uSun), 0.0), 50.0) * 3.0;
      alpha = 0.96;
    }

    gl_FragColor = vec4(color * uBrightness, alpha);

    #include <fog_fragment>
  }
`;

export function createOcean(scene, { time, heightMap, sunDirection, sky }) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: time,
      uHeightMap: { value: heightMap },
      uMapRect: { value: new THREE.Vector3(MAP.minX, MAP.minZ, MAP.size) },
      uSun: { value: sunDirection },
      uBrightness: { value: WATER.lighting.ocean.brightness },
      uReflection: { value: WATER.lighting.ocean.reflection },
      uFoam: { value: WATER.lighting.ocean.foam },
      uGlare: { value: WATER.lighting.ocean.glare },
      uShallow: { value: new THREE.Color(WATER.lighting.ocean.shallow) },
      uMid: { value: new THREE.Color(WATER.lighting.ocean.mid) },
      uDeep: { value: new THREE.Color(WATER.lighting.ocean.deep) },
      uSkyHorizon: { value: sky.horizon },
      uSkyZenith: { value: sky.zenith }
    },
    vertexShader,
    fragmentShader,
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.Mesh(createDiscGeometry(), material);
  mesh.position.y = SEA_LEVEL;
  mesh.frustumCulled = false;
  scene.add(mesh);

  return {
    update(cameraPosition, submerged) {
      mesh.position.x = cameraPosition.x;
      mesh.position.z = cameraPosition.z;
      mesh.renderOrder = submerged > 0.5 ? -5 : 5;
    }
  };
}
