import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, Mesh,
  MeshBasicMaterial, Object3D, PlaneGeometry, ShaderMaterial,
} from 'three';
import { createRandom } from '../../shared/helpers/random.js';
import { NOISE_GLSL } from '../../shared/helpers/shader.js';
import { OVERWORLD } from './settings.js';
import { floorHeight, islandPoint } from './terrain.js';

export function addMist(scene) {
  const config = OVERWORLD.mist;
  const time = { value: 0 };
  if (!config.opacity || !config.banks.length) return () => {};
  const random = createRandom(8041);
  const geometry = new PlaneGeometry();
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      time, tint: { value: new Color(config.color) },
      opacity: { value: config.opacity }, drift: { value: config.drift },
    },
    vertexShader: `
      varying vec2 st;
      varying float depth, phase;
      void main() {
        st = uv;
        phase = dot(modelMatrix[3].xz, vec2(.73, .28));
        vec4 center = modelViewMatrix * vec4(0., 0., 0., 1.);
        vec2 size = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
        center.xy += position.xy * size;
        depth = -center.z;
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: NOISE_GLSL + `
      uniform float time, opacity, drift;
      uniform vec3 tint;
      varying vec2 st;
      varying float depth, phase;
      void main() {
        vec2 p = st * vec2(4.8, 2.1) + vec2(phase - time * drift, phase * .23);
        float cloud = .72 * valueNoise(p) + .28 * valueNoise(p * 2.65);
        float ridge = .46 + .17 * (valueNoise(vec2(p.x, phase)) - .5);
        float height = st.y - ridge;
        float shape = exp(-24. * height * height);
        float edge = sin(3.14159 * st.x) * sin(3.14159 * st.y);
        float fade = smoothstep(2.5, 6.5, depth) * (1. - smoothstep(26., 43., depth));
        gl_FragColor = vec4(tint, opacity * fade * shape * edge * smoothstep(.24, .78, cloud));
        #include <colorspace_fragment>
      }`,
  });
  for (const point of config.banks) {
    const [x, z] = islandPoint(...point);
    const bank = new Mesh(geometry, material);
    bank.name = 'Ground mist';
    bank.position.set(x, floorHeight(x, z) + 0.63, z);
    bank.scale.set(config.width * random(0.86, 1.14), config.height, 1);
    bank.frustumCulled = false;
    scene.add(bank);
  }
  return elapsed => { time.value = elapsed; };
}

export function addButterflies(scene, fountain, chimes) {
  const config = OVERWORLD.garden.butterflies;
  if (!config.countPerPatch) return () => {};
  const patches = [
    [-4.05, 2.65],
    [fountain.root.position.x - 0.45, fountain.root.position.z - 1.25],
    [chimes.root.position.x - 1.48, chimes.root.position.z + 0.75],
    islandPoint(0.28, -0.72),
  ];
  const random = createRandom(4291);
  const routes = patches.flatMap(([x, z]) => Array.from({ length: config.countPerPatch }, () => ({
    x, z, phase: random(0, Math.PI * 2), pace: random(0.83, 1.24),
    orbit: config.orbit * random(0.63, 1.15), lift: random(0, 0.42), size: random(0.75, 1.16),
  })));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([
    0, 0, 0, 0.10, 0, -0.105, 0.18, 0, -0.075, 0.15, 0, 0.004,
    0.09, 0, 0.023, 0.13, 0, 0.076, 0.065, 0, 0.102, 0.018, 0, 0.064,
  ], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
  geometry.setAttribute('color', new Float32BufferAttribute(
    [0x6f577d, 0xeedee9, 0xfaf5ff, 0xeccdd5, 0x9f759c, 0xffebe2, 0xe9d2d3, 0x916d87]
      .flatMap(color => new Color(color).toArray()), 3));
  const mesh = new InstancedMesh(geometry, new MeshBasicMaterial({ side: DoubleSide, vertexColors: true }), routes.length * 2);
  mesh.name = 'Meadow butterflies';
  mesh.frustumCulled = false;
  const tint = new Color();
  routes.forEach((_, i) => {
    tint.set(config.colors[i % config.colors.length]);
    mesh.setColorAt(i * 2, tint);
    mesh.setColorAt(i * 2 + 1, tint);
  });
  scene.add(mesh);

  const body = new Object3D();
  const wing = new Object3D();
  return elapsed => {
    routes.forEach((route, i) => {
      const angle = elapsed * config.speed * route.pace + route.phase;
      const x = route.x + Math.cos(angle) * route.orbit;
      const z = route.z + Math.sin(angle) * route.orbit * 0.73;
      const height = config.height + route.lift + 0.18 * Math.sin(angle * 2.83);
      body.position.set(x, floorHeight(x, z) + height, z);
      body.rotation.y = -angle;
      body.scale.setScalar(route.size);
      body.updateMatrix();
      const fold = 0.58 + 0.69 * Math.sin(elapsed * config.flapSpeed + route.phase);
      for (let side = 0; side < 2; side++) {
        wing.rotation.z = side === 0 ? fold : Math.PI - fold;
        wing.updateMatrix();
        mesh.setMatrixAt(i * 2 + side, wing.matrix.premultiply(body.matrix));
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}
