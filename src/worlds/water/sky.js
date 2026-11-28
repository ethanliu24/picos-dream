import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { NOISE_GLSL } from './shaders.js';
import { WATER } from './settings.js';

export const SKY_COLORS = {
  zenith: new Color(WATER.sky.zenith),
  middle: new Color(WATER.sky.middle),
  horizon: new Color(WATER.sky.horizon),
};

const vertexShader = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  ${NOISE_GLSL}

  uniform float uTime;
  uniform vec3 uSun;
  uniform vec3 uZenith;
  uniform vec3 uMiddle;
  uniform vec3 uHorizon;
  uniform float uBrightness;
  varying vec3 vDirection;

  void main() {
    vec3 direction = normalize(vDirection);
    float height = max(direction.y, 0.0);

    // Sky gradient
    vec3 color = mix(uHorizon, uMiddle, smoothstep(0.0, 0.22, height));
    color = mix(color, uZenith, smoothstep(0.18, 0.85, height));

    // Sun glow, halo and disc
    float toSun = max(dot(direction, uSun), 0.0);
    color += vec3(1.0, 0.9, 0.7) * pow(toSun, 10.0) * 0.22;
    color += vec3(1.0, 0.95, 0.8) * pow(toSun, 200.0) * 0.9;
    color += vec3(1.0, 0.96, 0.86) * smoothstep(0.9992, 0.9997, toSun) * 14.0;

    // Drifting cumulus clouds
    if (direction.y > 0.0) {
      vec2 plane = direction.xz / (direction.y + 0.14) * 1.25 + vec2(uTime * 0.006, uTime * 0.002);
      float density = fbm(plane);
      float cover = smoothstep(0.5, 0.74, density);
      float lit = smoothstep(0.35, 0.8, fbm(plane + uSun.xz * 0.12) + 0.25 - density * 0.4);

      vec3 cloud = mix(vec3(0.66, 0.78, 0.94), vec3(1.0, 0.99, 0.96), lit);
      cloud += vec3(1.0, 0.9, 0.75) * pow(toSun, 6.0) * 0.25;

      color = mix(color, cloud, cover * smoothstep(0.0, 0.12, direction.y) * 0.95);
    }

    gl_FragColor = vec4(color * uBrightness, 1.0);
  }
`;

export function createSky(scene, { time, sunDirection }) {
  const material = new ShaderMaterial({
    uniforms: {
      uTime: time,
      uSun: { value: sunDirection },
      uBrightness: { value: WATER.lighting.skyBrightness },
      uZenith: { value: SKY_COLORS.zenith },
      uMiddle: { value: SKY_COLORS.middle },
      uHorizon: { value: SKY_COLORS.horizon },
    },
    vertexShader,
    fragmentShader,
    side: BackSide,
    depthWrite: false,
    fog: false,
  });

  const dome = new Mesh(new SphereGeometry(100, 48, 24), material);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);

  return {
    update(cameraPosition, submerged) {
      dome.position.copy(cameraPosition);
      dome.visible = submerged < 0.5;
    }
  }
}
