import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import { valueNoise } from '../../shared/helpers/random.js';
import { fireStyle } from './settings.js';
import { terrainHeight } from './terrain.js';

// A swept, weathered limestone rib. Both feet extend into the hillside.
export function addGrottos(scene) {
  const style = fireStyle.grotto;
  const material = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: style.roughness });
  const shadow = new Color(style.shade), stratum = new Color(style.strata), color = new Color();
  for (const [x,z,yaw,span,height] of style.arches) {
    const positions = [], colors = [], indices = [];
    for (let i = 0; i <= style.segments; i++) {
      const a = Math.PI * i / style.segments;
      for (let j = 0; j < style.facets; j++) {
        const b = 2 * Math.PI * j / style.facets;
        const wear = 1 + style.erosion * (2 * valueNoise(i * 0.4 + x, Math.cos(b) + Math.sin(b) * 2) - 1);
        const radius = style.thickness * wear * (style.footBulge - style.crownTaper * Math.sin(a));
        const y = (height + radius * Math.cos(b)) * Math.sin(a) - style.buriedDepth;
        positions.push((span / 2 + radius * Math.cos(b)) * Math.cos(a), y, style.depth * Math.sin(b) * wear);
        color.copy(shadow).lerp(stratum, 0.45 + 0.27 * Math.sin(y * style.bandScale + wear * 4) + 0.2 * Math.cos(b));
        colors.push(color.r, color.g, color.b);
        if (i === style.segments) continue;
        const k = i * style.facets + j, next = i * style.facets + (j + 1) % style.facets;
        indices.push(k, k + style.facets, next, next, k + style.facets, next + style.facets);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const arch = new Mesh(geometry, material);
    arch.rotation.y = yaw;
    arch.position.set(x, terrainHeight(x,z), z);
    scene.add(arch);
  }
}
