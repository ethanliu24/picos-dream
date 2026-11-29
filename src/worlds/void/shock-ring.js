import { Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { floorHeight } from './surface.js';

export function createShockRing(scene, color, intensity = 1) {
  const geometry = new RingGeometry(0.5, 1, 96).rotateX(-Math.PI / 2);
  const material = new MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false });
  material.color.multiplyScalar(intensity);
  const mesh = new Mesh(geometry, material);
  const vertices = geometry.attributes.position;
  const unit = vertices.clone();
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  return {
    show(center, radius, width, opacity) {
      mesh.position.copy(center);
      const inner = Math.max(radius - width, 0);
      for (let i = 0; i < vertices.count; i++) {
        const scale = i < vertices.count / 2 ? inner * 2 : radius;
        const x = unit.getX(i) * scale;
        const z = unit.getZ(i) * scale;
        vertices.setXYZ(i, x, floorHeight(center.x + x, center.z + z) - center.y + 0.035, z);
      }
      vertices.needsUpdate = true;
      material.opacity = opacity;
      mesh.visible = true;
    },
    hide() { mesh.visible = false; },
  };
}
