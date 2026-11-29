import {
  AdditiveBlending, BackSide, Color, DoubleSide, FrontSide, NormalBlending, ShaderMaterial,
} from 'three';
import { NOISE_GLSL } from '../../shared/helpers/shader.js';

// The sun, shell and beam use Zodiac's view-space shading with the Void palette.
const vertexShader = `
  varying vec2 vUv;
  varying vec3 vNormal, vView;
  void main() {
    vUv = uv;
    vec4 viewPoint = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = -viewPoint.xyz;
    gl_Position = projectionMatrix * viewPoint;
  }
`;

function solarMaterial(body, { color, core, clock, side, solid }) {
  return new ShaderMaterial({
    vertexShader,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormal, vView;
      uniform vec3 uColor, uCore;
      uniform float uTime, uOpacity;
      ${NOISE_GLSL}
      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vView)));
        ${body}
        gl_FragColor = vec4(light, clamp(alpha * uOpacity, 0.0, 1.0));
      }
    `,
    uniforms: {
      uColor: { value: new Color(color) }, uCore: { value: new Color(core) },
      uTime: clock, uOpacity: { value: 1 },
    },
    side,
    toneMapped: false,
    transparent: !solid,
    depthWrite: solid,
    blending: solid ? NormalBlending : AdditiveBlending,
  });
}

export function createSolarSurface(clock) {
  return solarMaterial(`
    vec2 p = vUv * vec2(14.0, 8.0);
    vec2 drift = vec2(uTime * 0.55, -uTime * 0.32);
    float warp = fbm(p * 0.55 - drift);
    float cells = fbm(p + drift + warp * 2.8);
    float flare = smoothstep(0.13, 0.82, cells);
    vec3 light = mix(uColor, uCore, flare) * (0.9 + 2.6 * facing * facing);
    float alpha = 1.0;
  `, { color: 0xff540e, core: 0xffedaa, clock, side: FrontSide, solid: true });
}

export function createSolarShell(clock, color, core) {
  return solarMaterial(`
    float rim = 1.0 - facing;
    float turbulence = fbm(vUv * vec2(17.0, 7.0) - vec2(uTime * 0.65, 0.0));
    float alpha = pow(rim, 2.8) * (0.8 + turbulence * 0.9);
    vec3 light = mix(uColor, uCore, pow(rim, 6.0)) * 2.8;
  `, { color, core, clock, side: BackSide, solid: false });
}

export function createSolarBeam(clock, color, core) {
  return solarMaterial(`
    float edge = pow(facing, 1.5);
    vec2 p = vUv * vec2(9.0, 4.0) - vec2(0.0, uTime * 8.0);
    float flow = fbm(p);
    float ends = smoothstep(0.0, 0.07, vUv.y) * (1.0 - smoothstep(0.76, 1.0, vUv.y));
    float alpha = edge * (0.35 + flow * 0.95) * ends;
    vec3 light = mix(uColor, uCore, edge * edge * 0.76) * 3.1;
  `, { color, core, clock, side: DoubleSide, solid: false });
}
