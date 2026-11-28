export { NOISE_GLSL } from '../../shared/helpers/shader.js';

export const CAUSTICS_GLSL = /* glsl */ `
float caustics(vec2 uv, float time) {
  vec2 p = mod(uv * 6.2831853, 6.2831853) - 250.0;
  vec2 i = p;
  float c = 1.0;
  const float intensity = 0.005;

  for (int n = 0; n < 4; n++) {
    float t = time * (1.0 - 3.5 / float(n + 1));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / intensity), p.y / (cos(i.y + t) / intensity)));
  }

  c = 1.17 - pow(c / 4.0, 1.4);
  return pow(abs(c), 8.0);
}
`;

export function exposeWorldPosition(shader, time) {
  shader.uniforms.uTime = time;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vWorld;')
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 worldPoint = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
          worldPoint = instanceMatrix * worldPoint;
      #endif
      vWorld = (modelMatrix * worldPoint).xyz;
      `
    );
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <common>',
    '#include <common>\nuniform float uTime;\nvarying vec3 vWorld;',
  )
}
