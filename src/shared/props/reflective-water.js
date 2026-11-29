import { Reflector } from 'three/addons/objects/Reflector.js';

export function createReflectiveWater(geometry, { color, reflection, resolution = 384 }) {
  const mirrorShader = Reflector.ReflectorShader;
  const water = new Reflector(geometry, {
    textureWidth: resolution, textureHeight: resolution, multisample: 0, clipBias: 0.002,
    color,
    shader: {
      ...mirrorShader,
      uniforms: { ...mirrorShader.uniforms, elapsed: { value: 0 }, reflection: { value: reflection }, surfaceOpacity: { value: 1 } },
      fragmentShader: mirrorShader.fragmentShader
        .replace('uniform vec3 color;', 'uniform vec3 color; uniform float elapsed, reflection, surfaceOpacity;')
        .replace('vec4 base = texture2DProj( tDiffuse, vUv );', `vec2 coord = vUv.xy / vUv.w;
          coord += 0.0016 * vec2(sin(coord.y * 110. + elapsed * 1.7), cos(coord.x * 79. - elapsed));
          vec4 base = texture2D(tDiffuse, clamp(coord, 0.0, 1.0));`)
        .replace('blendOverlay( base.rgb, color ), 1.0', 'mix(color, base.rgb, reflection), surfaceOpacity'),
    },
  });
  water.rotation.x = -Math.PI / 2;
  water.material.addEventListener('dispose', () => water.getRenderTarget().dispose());
  return water;
}
