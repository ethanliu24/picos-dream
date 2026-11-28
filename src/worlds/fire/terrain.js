import { Color, MathUtils, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { valueNoise } from '../../shared/helpers/random.js';
import { exposeWorldPosition, NOISE_GLSL } from '../../shared/helpers/shader.js';
import { fireStyle } from './settings.js';

const { grounds } = fireStyle;
export const walkBounds = {
  minX: -grounds.halfWidth, maxX: grounds.halfWidth, minZ: grounds.farZ, maxZ: grounds.nearZ,
};

// Keep the launch, lantern course and reunion at grade. The outer gardens rise gently.
export function terrainHeight(x, z) {
  const edge = Math.max(MathUtils.smoothstep(Math.abs(x), 7, 21), MathUtils.smoothstep(Math.abs(z + 12), 22, 39));
  return edge * grounds.hillHeight * (0.22 + 0.78 * valueNoise(x * grounds.hillFrequency, z * grounds.hillFrequency));
}

export function makeTerrain() {
  const width = grounds.halfWidth * 2 + grounds.border * 2;
  const depth = grounds.nearZ - grounds.farZ + grounds.border * 2;
  const geo = new PlaneGeometry(width, depth, Math.ceil(width / grounds.gridSpacing), Math.ceil(depth / grounds.gridSpacing));
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, (grounds.nearZ + grounds.farZ) / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, terrainHeight(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  const material = new MeshStandardMaterial({ roughness: grounds.roughness });
  material.onBeforeCompile = shader => {
    exposeWorldPosition(shader, { value: 0 });
    for (const name of ['soil','clay','lichen']) shader.uniforms[name] = { value: new Color(grounds[name]) };
    shader.uniforms.grain = { value: grounds.grain };
    shader.uniforms.grainScale = { value: grounds.grainScale };
    shader.uniforms.noiseScale = { value: grounds.noiseScale };
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 soil, clay, lichen;
      uniform float grain, grainScale, noiseScale;
      ${NOISE_GLSL}`).replace('#include <color_fragment>', `#include <color_fragment>
      float patchTone = fbm(vWorld.xz * noiseScale);
      diffuseColor.rgb *= mix(mix(soil, clay, smoothstep(.2,.75,patchTone)), lichen,
        smoothstep(.48,.84,patchTone)) * (1. + grain * (valueNoise(vWorld.xz * grainScale) - .5));`);
  };
  return new Mesh(geo, material);
}
