import {
  Color, DirectionalLight, FogExp2, HemisphereLight, InstancedBufferAttribute,
  InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial,
} from 'three';
import { createRandom } from '../../shared/helpers/random.js';
import { NOISE_GLSL } from '../../shared/helpers/shader.js';
import { CAVE } from './settings.js';
import { floorHeight, wallRadius } from './terrain.js';

export function buildAtmosphere(scene) {
  const { fog, mist, lighting } = CAVE;
  scene.fog = new FogExp2(fog.color, fog.density);
  scene.background = scene.fog.color;
  scene.environmentIntensity = lighting.reflections;
  scene.add(new HemisphereLight(lighting.sky, lighting.ground, lighting.ambient));
  const key = new DirectionalLight(lighting.keyColor, lighting.key);
  key.position.set(-6, 9, 5);
  scene.add(key);

  const random = createRandom(CAVE.seed + 1);
  const centers = [], sizes = [];
  for (let i = 0; i < mist.banks; i++) {
    const angle = random(0, Math.PI * 2);
    const radius = random(0.22, 0.9) * wallRadius(angle);
    const x = radius * Math.cos(angle), z = radius * Math.sin(angle);
    centers.push(x, floorHeight(x, z) + random(0.65, 1.6), z);
    sizes.push(random(8, 16), random(1.7, 4.2));
  }
  const plane = new PlaneGeometry();
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(plane.index);
  geometry.setAttribute('position', plane.attributes.position);
  geometry.setAttribute('uv', plane.attributes.uv);
  geometry.setAttribute('center', new InstancedBufferAttribute(new Float32Array(centers), 3));
  geometry.setAttribute('bankSize', new InstancedBufferAttribute(new Float32Array(sizes), 2));
  geometry.instanceCount = mist.banks;
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      drift: { value: 0 }, tint: { value: new Color(mist.color) },
      opacity: { value: mist.opacity }, density: { value: fog.density },
    },
    vertexShader: `
      attribute vec3 center;
      attribute vec2 bankSize;
      varying vec2 vUv, sampleAt;
      varying float depth;
      void main() {
        vUv = uv;
        sampleAt = center.xz + uv * vec2(3., 1.);
        vec4 mv = viewMatrix * vec4(center, 1.);
        mv.xy += position.xy * bankSize;
        depth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      ${NOISE_GLSL}
      uniform vec3 tint;
      uniform float drift, opacity, density;
      varying vec2 vUv, sampleAt;
      varying float depth;
      void main() {
        float edge = 1. - smoothstep(0.12, 1., length(vUv * 2. - 1.));
        float vapor = smoothstep(0.22, 0.76, fbm(sampleAt + vec2(drift, 0.)));
        float fade = smoothstep(1., 6., depth) * exp(-density * density * depth * depth);
        gl_FragColor = vec4(tint, edge * vapor * fade * opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const banks = new Mesh(geometry, material);
  banks.frustumCulled = false;
  scene.add(banks);
  return time => { material.uniforms.drift.value = time * mist.speed; };
}
