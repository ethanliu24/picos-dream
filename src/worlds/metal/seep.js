import { DoubleSide, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { pondSurface } from './ponds.js';
import { CAVE } from './settings.js';
import { NOISE_GLSL } from '../../shared/helpers/shader.js';
import { floorHeight } from './terrain.js';

// A spring spills over a shale ledge into a shallow mineral basin.
export function buildSeep(scene, x, z, lipHeight) {
  const time = { value: 0 };
  const base = floorHeight(x, z);
  const mirrorShader = Reflector.ReflectorShader;
  const pool = new Reflector(pondSurface(), {
    textureWidth: 384, textureHeight: 384, multisample: 0, clipBias: 0.002,
    color: 0x43727b,
    shader: {
      ...mirrorShader,
      uniforms: { ...mirrorShader.uniforms, elapsed: time, reflection: { value: CAVE.groundWater.basinReflection } },
      fragmentShader: mirrorShader.fragmentShader
        .replace('uniform vec3 color;', 'uniform vec3 color; uniform float elapsed, reflection;')
        .replace('vec4 base = texture2DProj( tDiffuse, vUv );', `vec2 coord = vUv.xy / vUv.w;
          coord += 0.0016 * vec2(sin(coord.y * 110. + elapsed * 1.7), cos(coord.x * 79. - elapsed));
          vec4 base = texture2D(tDiffuse, clamp(coord, 0.0, 1.0));`)
        .replace('blendOverlay( base.rgb, color )', 'mix(color, base.rgb, reflection)'),
    },
  });
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = CAVE.ponds.waterLevel;
  pool.material.addEventListener('dispose', () => pool.getRenderTarget().dispose());
  scene.add(pool);
  const water = new MeshStandardMaterial({
    color: 0x49899b, metalness: 0.45, roughness: 0.22, side: DoubleSide,
  });


  const sheet = new PlaneGeometry(1, 1, 12, 18);
  const points = sheet.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const u = points.getX(i), v = points.getY(i) + 0.5;
    points.setXYZ(i, x + u * (1.3 - v * 0.45), CAVE.ponds.waterLevel + v * (base + lipHeight - CAVE.ponds.waterLevel),
      z + 0.75 * (1 - v ** 3) + 0.06 * Math.cos(u * 24));
  }
  sheet.computeVertexNormals();
  const film = water;
  film.transparent = true;
  film.depthWrite = false;
  film.onBeforeCompile = shader => {
    shader.uniforms.uTime = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSheet;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvSheet = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSheet; uniform float uTime;\n' + NOISE_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float streak = valueNoise(vec2(vSheet.x * 28., vSheet.y * 2.8 + uTime * 2.));
        float fringe = smoothstep(0., 0.1, min(vSheet.x, 1. - vSheet.x));
        diffuseColor.rgb += vec3(0.32, 0.46, 0.5) * streak * streak;
        diffuseColor.a = fringe * (0.32 + 0.56 * streak);`);
  };
  scene.add(new Mesh(sheet, film));
  return elapsed => {
    time.value = elapsed;
    pool.material.uniforms.elapsed.value = elapsed * CAVE.groundWater.flowSpeed;
  };
}
