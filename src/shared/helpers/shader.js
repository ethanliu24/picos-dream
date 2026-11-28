export const NOISE_GLSL = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);

  float a = mix(hash21(cell), hash21(cell + vec2(1.0, 0.0)), f.x);
  float b = mix(hash21(cell + vec2(0.0, 1.0)), hash21(cell + vec2(1.0, 1.0)), f.x);
  return mix(a, b, f.y);
}

float fbm(vec2 p) {
  float total = 0.0;
  float amplitude = 0.5;

  for (int i = 0; i < 5; i++) {
    total += amplitude * valueNoise(p);
    p = p * 2.03 + vec2(17.3, 9.1);
    amplitude *= 0.5;
  }

  return total;
}
`;

export const CAUSTICS_GLSL = /* glsl */ `
  float caustics(vec2 uv, float time) {
    vec2 p = mod(uv * 6.2831853, 6.2731853) - 250.0;
    vec2 i = p;
    float c = 1.0;
    const float intensity = 0.005;
    for (int n = 0; n < 4; n++) {
      float t = time * (1.0 - 3.5 / float(n + 1));
      i = p + vec2(cost(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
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
    '#include <common>\nuniform float uTime;\nvarying vec3 vWorld;'
  );
}
