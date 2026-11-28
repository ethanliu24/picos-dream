import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MathUtils, Mesh,
  MeshStandardMaterial, PlaneGeometry,
} from 'three';
import { valueNoise } from '../../shared/helpers/random.js';
import { exposeWorldPosition, NOISE_GLSL } from '../../shared/helpers/shader.js';
import { basinFloor } from './ponds.js';
import { CAVE } from './settings.js';

export function wallRadius(angle) {
  return CAVE.radius * (1 + 0.095 * Math.sin(angle * 3 + 1) + 0.065 * Math.cos(angle * 5));
}

export function floorHeight(x, z) {
  const rise = MathUtils.smoothstep(Math.hypot(x, z), 15, 27);
  const naturalHeight = rise * CAVE.relief * (valueNoise(x * 0.068, z * 0.068) - 0.42
    + 0.28 * Math.sin(x * 0.17 + z * 0.09));
  return basinFloor(x, z, naturalHeight);
}

// Leave clearance for the orbit camera along the irregular wall.
export function constrainToCave(position) {
  const distance = Math.hypot(position.x, position.z);
  const limit = wallRadius(Math.atan2(position.z, position.x)) - 9;
  if (distance > limit) {
    position.x *= limit / distance;
    position.z *= limit / distance;
  }
}

function bedrockMaterial(time) {
  const material = new MeshStandardMaterial({
    color: CAVE.slate, roughness: 0.76, metalness: 0.24, side: DoubleSide,
  });
  material.onBeforeCompile = shader => {
    exposeWorldPosition(shader, time);
    shader.uniforms.seamColor = { value: new Color(CAVE.seam) };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 seamColor;\n' + NOISE_GLSL)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef USE_COLOR
          totalEmissiveRadiance += vColor.rgb;
        #endif`)
      .replace('#include <color_fragment>', `
        vec2 section = vec2(vWorld.x + 0.32 * vWorld.z, vWorld.y + 0.43 * vWorld.z);
        float fold = fbm(section * 0.14);
        float bedding = section.y * 1.8 + section.x * 0.35 + 9.0 * fold;
        float vein = 1.0 - smoothstep(0.02, 0.14 + fwidth(bedding), abs(sin(bedding)));
        diffuseColor.rgb *= 0.52 + 0.7 * fold + 0.14 * sin(bedding);
        diffuseColor.rgb = mix(diffuseColor.rgb, seamColor, vein * fold * 0.65);
      `);
    if (material.vertexColors) {
      const water = CAVE.groundWater;
      shader.uniforms.streamWidth = { value: water.streamWidth };
      shader.uniforms.wetSheen = { value: water.wetSheen };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float streamWidth, wetSheen;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          // Two winding channels cross the galleries. The western branch feeds the spring basin.
          vec2 p = vWorld.xz;
          float west = p.x + 14.0 - 4.1 * sin((p.y - 4.85) * 0.11)
                                  - 1.2 * sin((p.y - 4.85) * 0.29);
          float east = p.x - 15.5 - 4.8 * sin(p.y * 0.105 + 0.7) - 1.4 * cos(p.y * 0.23);
          float south = p.y - 22.0 - 5.0 * sin(p.x * 0.115) - 1.4 * sin(p.x * 0.29);
          float channel = min(min(abs(west), abs(east)), abs(south));
          float width = streamWidth * (0.85 + 0.4 * sin(p.y * 0.32 + p.x * 0.27));
          float stream = 1.0 - smoothstep(width * 0.7, width + 0.045, channel);
          float bank = 1.0 - smoothstep(width, width + 0.65, channel);
          float damp = smoothstep(0.55, 0.76, fold) * 0.55;
          float wet = clamp(wetSheen * max(bank, damp), 0.0, 1.0);
          float along = abs(south) < min(abs(west), abs(east)) ? p.x : p.y;
          float ripple = sin(along * 9.0 - uTime * 3.0 + channel * 6.0 + fold * 8.0);
          roughnessFactor = mix(roughnessFactor, 0.09 + 0.045 * ripple * stream, wet);
          diffuseColor.rgb *= 1.0 - wet * 0.28;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.14, 0.17), stream * 0.76);
        `)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          metalnessFactor = mix(metalnessFactor, 0.58, wet);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec3 waveNormal = normalize(normal + mat3(viewMatrix) * vec3(0.052 * ripple, 0.0,
            0.035 * cos(along * 6.0 - uTime * 2.0 + channel * 3.0)));
          normal = normalize(mix(normal, waveNormal, stream));`);
    }
  };
  return material;
}

export function buildTerrain(scene, floorLights) {
  const time = { value: 0 };
  const extent = CAVE.radius * 2.45;
  const floor = new PlaneGeometry(extent, extent, 144, 144).rotateX(-Math.PI / 2);
  const vertices = floor.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    vertices.setY(i, floorHeight(vertices.getX(i), vertices.getZ(i)));
  }
  // Bake the local spill once. Vertex colors carry incident light in linear RGB.
  const spill = new Float32Array(vertices.count * 3);
  const segments = floor.parameters.widthSegments;
  const cell = extent / segments;
  for (const { x, z, radius, tint, intensity } of floorLights) {
    if (radius <= 0 || intensity <= 0) continue;
    const col = (x + extent / 2) / cell, row = (z + extent / 2) / cell;
    const cells = Math.ceil(radius / cell);
    for (let j = Math.max(0, Math.floor(row) - cells); j <= Math.min(segments, row + cells); j++) {
      for (let i = Math.max(0, Math.floor(col) - cells); i <= Math.min(segments, col + cells); i++) {
        const index = j * (segments + 1) + i;
        const d = Math.hypot(x - vertices.getX(index), z - vertices.getZ(index));
        const light = Math.max(0, 1 - d / radius) ** 2 * intensity;
        spill[index * 3] += tint.r * light;
        spill[index * 3 + 1] += tint.g * light;
        spill[index * 3 + 2] += tint.b * light;
      }
    }
  }
  floor.setAttribute('color', new Float32BufferAttribute(spill, 3));
  floor.computeVertexNormals();
  const rock = bedrockMaterial(time);
  const floorRock = bedrockMaterial(time);
  floorRock.vertexColors = true;
  scene.add(new Mesh(floor, floorRock));

  // Stacked contours curl inward from a buried skirt to a closed, fluted crown.
  const sections = [[1.02,-0.4],[1,0.1],[1.04,0.38],[0.98,0.62],[0.85,0.83],[0.56,0.98],[0.27,1.05]];
  const sides = 128;
  const positions = [], indices = [];
  for (const [width, height] of sections) {
    for (let i = 0; i < sides; i++) {
      const a = 2 * Math.PI * i / sides;
      const rib = Math.sin(19 * a + height * 2) + 0.5 * Math.sin(32 * a - height);
      const radius = (wallRadius(a) + rib * 1.3) * width;
      positions.push(radius * Math.cos(a), height * CAVE.vaultHeight + rib * width, radius * Math.sin(a));
    }
  }
  const crown = positions.length / 3;
  positions.push(0, CAVE.vaultHeight * 1.08, 0);
  for (let row = 0; row < sections.length; row++) {
    for (let i = 0; i < sides; i++) {
      const a = row * sides + i, b = row * sides + (i + 1) % sides;
      if (row === sections.length - 1) indices.push(a, b, crown);
      else indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const vault = new BufferGeometry();
  vault.setAttribute('position', new Float32BufferAttribute(positions, 3));
  vault.setIndex(indices);
  vault.computeVertexNormals();
  scene.add(new Mesh(vault, rock));
  return elapsed => { time.value = elapsed * CAVE.groundWater.flowSpeed; };
}
