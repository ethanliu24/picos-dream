import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { CAVE } from './settings.js';

export function createSwayPass() {
  const pass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, phase: { value: 0 }, strength: { value: CAVE.sway.strength } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float phase, strength;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2. - 1.;
        float edge = smoothstep(0.1, 1.2, dot(p, p));
        vec2 wave = vec2(sin(phase + p.y * 3.), cos(phase * 0.73 + p.x * 2.));
        vec2 sampleUv = vUv + edge * strength * wave * (1. - p * p);
        gl_FragColor = texture2D(tDiffuse, sampleUv);
      }`,
  });
  pass.material.depthTest = false;
  pass.material.depthWrite = false;
  return pass;
}
