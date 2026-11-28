import { MathUtils, Vector2, Vector3 } from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Final pass: sun shafts, underwater refraction, color grading and vignette.
const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uSubmerged: { value: 0 },
    uSunUv: { value: new Vector2(0.5, 0.5) },
    uSunStrength: { value: 0 },
    uSaturation: { value: 1.14 },
    uVignette: { value: 1 },
    uRefraction: { value: 1 },
    uColorFringe: { value: 1 },
  },

  vertexShader: /* glsl */ `
    varying vec2 vUv;

    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,

  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSubmerged;
    uniform vec2 uSunUv;
    uniform float uSunStrength;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uRefraction;
    uniform float uColorFringe;
    varying vec2 vUv;

    const int SHAFT_SAMPLES = 36;

    void main() {
      // Underwater refraction.
      vec2 uv = vUv + uSubmerged * uRefraction * 0.0035 * vec2(
        sin(vUv.y * 34.0 + uTime * 2.1),
        cos(vUv.x * 29.0 + uTime * 1.7)
      );

      // Chromatic aberration.
      vec2 fromCenter = uv - 0.5;
      float edge = dot(fromCenter, fromCenter);
      vec2 fringe = fromCenter * edge * uColorFringe * (0.004 + 0.003 * uSubmerged);

      vec3 color = vec3(
        texture2D(tDiffuse, uv + fringe).r,
        texture2D(tDiffuse, uv).g,
        texture2D(tDiffuse, uv - fringe).b
      );

      // Radial sun shafts.
      if (uSunStrength > 0.0) {
        vec2 stride = (uSunUv - uv) / float(SHAFT_SAMPLES) * 0.85;
        vec2 point = uv;
        float weight = 1.0;
        vec3 shafts = vec3(0.0);

        for (int i = 0; i < SHAFT_SAMPLES; i++) {
          point += stride;
          shafts += min(max(texture2D(tDiffuse, point).rgb - 1.0, 0.0), vec3(5.0)) * weight;
          weight *= 0.965;
        }

        color += shafts / float(SHAFT_SAMPLES) * uSunStrength;
      }

      // Color grade.
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, uSaturation);
      color *= mix(vec3(1.0), vec3(0.8, 0.97, 1.08), uSubmerged);

      // Vignette.
      color *= max(1.0 - edge * uVignette * (0.5 + 0.5 * uSubmerged), 0.0);

      gl_FragColor = vec4(max(color, 0.0), 1.0);
    }
  `
};

export function createFinishPass({
  saturation = 1.14, vignette = 1, refraction = 1, colorFringe = 1, sunShafts = 0.9,
} = {}) {
  const pass = new ShaderPass(FinishShader);
  pass.material.depthTest = false;
  pass.material.depthWrite = false;

  const { uniforms } = pass;
  uniforms.uSaturation.value = saturation;
  uniforms.uVignette.value = vignette;
  uniforms.uRefraction.value = refraction;
  uniforms.uColorFringe.value = colorFringe;
  const sunPoint = new Vector3();

  return {
    pass,
    update(camera, elapsed, submerged, sunDirection) {
      uniforms.uTime.value = elapsed;
      uniforms.uSubmerged.value = submerged;
      uniforms.uSunStrength.value = 0;
      if (!sunDirection || sunShafts <= 0 || submerged >= 1) return;

      camera.updateMatrixWorld();
      sunPoint.copy(sunDirection).transformDirection(camera.matrixWorldInverse);
      if (sunPoint.z >= 0) return;

      sunPoint.applyMatrix4(camera.projectionMatrix);
      const offScreen = Math.max(Math.abs(sunPoint.x), Math.abs(sunPoint.y));
      const visibility = 1 - MathUtils.smoothstep(offScreen, 0.9, 1.5);
      uniforms.uSunUv.value.set(sunPoint.x * 0.5 + 0.5, sunPoint.y * 0.5 + 0.5);
      uniforms.uSunStrength.value = visibility * (1 - submerged) * sunShafts;
    },
  };
}
